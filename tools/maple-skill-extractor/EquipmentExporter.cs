using System.Diagnostics;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using WzComparerR2.Common;
using WzComparerR2.CharaSim;
using WzComparerR2.WzLib;

/// <summary>
/// 장비(일반 · 캐시 · 펫 장비 · 안드로이드 · 심볼 …), 펫, 세트 효과를 툴팁 조립용 JSON으로 내보낸다.
///
/// 수치 해석은 WzComparerR2 <c>Gear.CreateFromNode</c> · <c>Item.CreateFromNode</c> · <c>SetItem.CreateFromNode</c>
/// (MIT License, Copyright (c) 2015 Kagamia Studio)를 그대로 쓴다. 툴팁 그리기와 같은 해석이라 위컴알 툴팁과 수치가 맞는다.
/// 위컴알이 해석하지 않는 info 값도 남기려고 info의 스칼라 값(<c>info</c>)을 함께 둔다.
/// </summary>
static class EquipmentExporter
{
    // 장비가 아닌 Character 폴더(외형 · 잔상 · 이미지 묶음). --include-cosmetic이면 Face · Hair도 넣는다.
    static readonly HashSet<string> Skip = new(StringComparer.OrdinalIgnoreCase) { "Afterimage", "_Canvas", "Face", "Hair" };
    static readonly HashSet<string> Cosmetic = new(StringComparer.OrdinalIgnoreCase) { "Face", "Hair" };

    public static int Run(string[] args)
    {
        string? wz = null, output = null, icons = null;
        var cosmetic = false;
        for (var i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--wz" when i + 1 < args.Length: wz = args[++i]; break;
                case "--output" when i + 1 < args.Length: output = args[++i]; break;
                case "--include-cosmetic": cosmetic = true; break;
                case "--icons" when i + 1 < args.Length: icons = args[++i]; break;
                default: wz = null; i = args.Length; break;
            }
        }
        if (wz == null || output == null)
        {
            Console.Error.WriteLine("Usage: maple-skill-extractor export-equipment --wz <Base.wz> --output <directory> [--include-cosmetic] [--icons <directory>]");
            return 2;
        }
        var wzPath = Path.GetFullPath(wz);
        var outputDir = Path.GetFullPath(output);
        if (!File.Exists(wzPath))
        {
            Console.Error.WriteLine($"WZ file not found: {wzPath}");
            return 2;
        }

        try
        {
            var watch = Stopwatch.StartNew();
            var iconDir = icons == null ? null : Path.GetFullPath(icons);
            if (iconDir != null) Directory.CreateDirectory(iconDir);
            var iconCount = 0;
            // 아이콘을 <ID>.png로 저장한다(목록 · 툴팁 표시용). 실패해도 데이터 추출은 이어 간다.
            void SaveIcon(int id, System.Drawing.Bitmap? bitmap)
            {
                if (iconDir == null || bitmap == null) return;
                var target = Path.Combine(iconDir, id + ".png");
                var temporary = target + ".tmp";
                bitmap.Save(temporary, System.Drawing.Imaging.ImageFormat.Png);
                File.Move(temporary, target, true);
                iconCount++;
            }
            var root = SkillTableExporter.LoadStructure(wzPath).WzNode;
            // 설치 위컴알 DLL의 GlobalFindNodeFunction은 (경로, 원본 WZ 파일)을 받는다.
            Wz_Node? FindNode(string fullPath, Wz_File? _ = null)
            {
                Wz_Node? node = root;
                foreach (var part in fullPath.Split('/', '\\'))
                {
                    node = Open(node?.Nodes[part]);
                    if (node == null) return null;
                }
                return node;
            }
            var strings = new StringLinker();
            if (!strings.Load(WzFile(root, "String"), WzFile(root, "Item"), WzFile(root, "Etc"), WzFile(root, "Quest"), WzFile(root, "Reactor")))
            {
                Console.Error.WriteLine("String.wz could not be loaded.");
                return 1;
            }
            var character = root.Nodes["Character"];
            if (character == null)
            {
                Console.Error.WriteLine("Character node not found.");
                return 1;
            }

            var errors = 0;
            var gears = new List<object>();
            var counts = new SortedDictionary<string, int>(StringComparer.Ordinal);
            var imagePattern = new Regex(@"^\d{8}\.img$", RegexOptions.Compiled);
            foreach (Wz_Node category in character.Nodes)
            {
                if (category.Text.Contains('.') || (Skip.Contains(category.Text) && !(cosmetic && Cosmetic.Contains(category.Text))))
                    continue;
                var images = category.Nodes.Where(n => imagePattern.IsMatch(n.Text)).ToList();
                Console.WriteLine($"STATE {category.Text} {images.Count}");
                foreach (var imageNode in images)
                {
                    try
                    {
                        var node = Open(imageNode);
                        var gear = Gear.CreateFromNode(node, FindNode);
                        if (gear == null) continue;
                        SaveIcon(gear.ItemID, gear.Icon.Bitmap);
                        strings.StringEqp.TryGetValue(gear.ItemID, out var text);
                        gears.Add(new
                        {
                            id = gear.ItemID,
                            category = category.Text,
                            gearType = gear.type.ToString(),
                            cash = gear.Cash,
                            name = text?.Name,
                            desc = text?.Desc,
                            props = Props(gear.Props),
                            variableStat = gear.VariableStat.Count == 0 ? null : gear.VariableStat.ToDictionary(kv => kv.Key.ToString(), kv => kv.Value),
                            options = gear.Options.Where(o => o != null).Select(o => o.ConvertSummary()).ToArray(),
                            setItemId = gear.Props.TryGetValue(GearPropType.setItemID, out var setId) ? setId : (int?)null,
                            icon = gear.Icon.Bitmap != null,
                            info = Scalars(node?.FindNodeByPath("info"))
                        });
                        counts[category.Text] = counts.GetValueOrDefault(category.Text) + 1;
                    }
                    catch (Exception ex)
                    {
                        errors++;
                        Console.Error.WriteLine($"ERROR {category.Text}/{imageNode.Text} {ex.Message}");
                    }
                }
            }

            var pets = new List<object>();
            foreach (Wz_Node imageNode in root.Nodes["Item"]?.Nodes["Pet"]?.Nodes ?? Enumerable.Empty<Wz_Node>())
            {
                try
                {
                    var node = Open(imageNode);
                    var item = Item.CreateFromNode(node, FindNode);
                    if (item == null) continue;
                    SaveIcon(item.ItemID, item.Icon.Bitmap);
                    strings.StringItem.TryGetValue(item.ItemID, out var text);
                    pets.Add(new
                    {
                        id = item.ItemID,
                        name = text?.Name,
                        desc = text?.Desc,
                        props = item.Props.ToDictionary(kv => kv.Key.ToString(), kv => kv.Value),
                        specs = item.Specs.ToDictionary(kv => kv.Key.ToString(), kv => kv.Value),
                        info = Scalars(node?.FindNodeByPath("info"))
                    });
                }
                catch (Exception ex)
                {
                    errors++;
                    Console.Error.WriteLine($"ERROR Pet/{imageNode.Text} {ex.Message}");
                }
            }
            Console.WriteLine($"STATE Pet {pets.Count}");

            var sets = new List<object>();
            var setRoot = FindNode("Etc/SetItemInfo.img");
            var optionRoot = FindNode("Item/ItemOption.img");
            foreach (Wz_Node setNode in setRoot?.Nodes ?? Enumerable.Empty<Wz_Node>())
            {
                try
                {
                    var set = SetItem.CreateFromNode(setNode, optionRoot);
                    if (set == null) continue;
                    sets.Add(new
                    {
                        setItemId = set.SetItemID,
                        name = set.SetItemName,
                        completeCount = set.CompleteCount,
                        itemIds = set.ItemIDs.Parts.ToDictionary(
                            kv => kv.Key.ToString(),
                            kv => new { name = kv.Value.RepresentName, typeName = kv.Value.TypeName, ids = kv.Value.ItemIDs.Keys.ToArray() }),
                        effects = set.Effects.ToDictionary(kv => kv.Key.ToString(), kv => Effect(kv.Value.Props))
                    });
                }
                catch (Exception ex)
                {
                    errors++;
                    Console.Error.WriteLine($"ERROR SetItemInfo/{setNode.Text} {ex.Message}");
                }
            }
            Console.WriteLine($"STATE SetItemInfo {sets.Count}");

            Directory.CreateDirectory(outputDir);
            Write(Path.Combine(outputDir, "equipment.json"), gears);
            Write(Path.Combine(outputDir, "pets.json"), pets);
            Write(Path.Combine(outputDir, "set-items.json"), sets);
            Write(Path.Combine(outputDir, "equipment-summary.json"), new
            {
                wz = wzPath,
                createdAt = DateTimeOffset.Now,
                gears = gears.Count,
                categories = counts,
                pets = pets.Count,
                sets = sets.Count,
                errors,
                seconds = Math.Round(watch.Elapsed.TotalSeconds, 1)
            });
            Console.WriteLine($"SUMMARY gears={gears.Count} pets={pets.Count} sets={sets.Count} icons={iconCount} errors={errors} seconds={Math.Round(watch.Elapsed.TotalSeconds, 1)}");
            return 0;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"ERROR {ex}");
            return 1;
        }
    }

    static Wz_File? WzFile(Wz_Node root, string name) => root.Nodes[name]?.GetNodeWzFile();

    static Wz_Node? Open(Wz_Node? node)
    {
        var image = node?.GetValueEx<Wz_Image>(null!);
        return image == null ? node : image.TryExtract() ? image.Node : null;
    }

    static Dictionary<string, int> Props(Dictionary<GearPropType, int> props) =>
        props.Where(kv => kv.Value != 0).ToDictionary(kv => kv.Key.ToString(), kv => kv.Value);

    // 세트 효과 값은 숫자, 잠재 옵션 목록(Option), 몬스터별 옵션(OptionToMob) 등이다. 숫자가 아니면 위컴알 요약 문자열로 둔다.
    static Dictionary<string, object?> Effect(SortedDictionary<GearPropType, object> props) =>
        props.ToDictionary(kv => kv.Key.ToString(), kv => kv.Value switch
        {
            int or long or double or float => kv.Value,
            IEnumerable<Potential> list => list.Select(p => p.ConvertSummary()).ToArray(),
            System.Collections.IEnumerable list and not string => list.Cast<object>().Select(o => o?.ToString()).ToArray(),
            _ => (object?)kv.Value?.ToString()
        });

    // info 아래 스칼라 값(숫자 · 문자열). 이미지 · 사운드 · 하위 노드는 뺀다.
    static SortedDictionary<string, object>? Scalars(Wz_Node? info)
    {
        if (info == null) return null;
        var values = new SortedDictionary<string, object>(StringComparer.Ordinal);
        foreach (Wz_Node child in info.Nodes)
        {
            if (child.Nodes.Count > 0) continue;
            switch (child.Value)
            {
                case int or long or short or float or double: values[child.Text] = child.Value; break;
                case string s: values[child.Text] = s; break;
            }
        }
        return values;
    }

    static void Write(string path, object value) =>
        File.WriteAllText(path, JsonSerializer.Serialize(value, new JsonSerializerOptions
        {
            WriteIndented = false,
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
        }));
}
