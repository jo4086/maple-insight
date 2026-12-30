using System.Diagnostics;
using System.Reflection;
using System.Text.Json;
using WzComparerR2;
using WzComparerR2.Comparer;
using WzComparerR2.Common;
using WzComparerR2.CharaSim;
using WzComparerR2.CharaSimControl;
using WzComparerR2.Config;
using WzComparerR2.PluginBase;
using WzComparerR2.WzLib;

/// 위컴알 EasyComparer 호출. 이 파일은 AssemblyResolve 등록 뒤에 처음 불린다(위컴알 형식이 여기서만 나온다).
static class TooltipCompare
{
    static readonly List<Wz_Structure> opened = new();
    const string TooltipDir = "스킬 툴팁";

    public static int Run(Options o)
    {
        foreach (var path in o.Skills == null ? new[] { o.Old, o.New } : new[] { o.New })
            if (!File.Exists(path)) throw new FileNotFoundException("Base.wz가 없습니다", path);
        Directory.CreateDirectory(o.Output);
        var watch = Stopwatch.StartNew();
        var newer = Load(o.New);
        var older = o.Skills == null ? Load(o.Old) : null;
        opened.Add(newer);
        if (older != null)
        {
            opened.Add(older);
            Console.WriteLine($"LOADED old={older.wz_files.Count} new={newer.wz_files.Count}");
        }

        // 위컴알 메인 창이 하던 WZ 찾기(PluginManager.WzFileFinding, internal static event)를 대신 등록한다.
        // 툴팁이 다른 IMG(String, 아이콘 등)를 찾을 때 쓴다.
        var ev = typeof(PluginManager).GetEvent("WzFileFinding", BindingFlags.NonPublic | BindingFlags.Static)
            ?? throw new InvalidOperationException("이 위컴알 버전에 PluginManager.WzFileFinding이 없습니다");
        var handler = Delegate.CreateDelegate(ev.EventHandlerType!, typeof(TooltipCompare).GetMethod(nameof(OnFind), BindingFlags.NonPublic | BindingFlags.Static)!);
        ev.GetAddMethod(true)!.Invoke(null, new object[] { handler });
        try
        {
            if (o.Render) return Render(o, newer.wz_files[0], watch);
            var comparer = new EasyComparer();
            // 비교 대상: 스킬과 이름 · 설명(String)만
            comparer.SelectedNodes = new Dictionary<string, bool>();
            foreach (var t in Enum.GetNames(typeof(Wz_Type))) comparer.SelectedNodes[t] = t is "Skill" or "String";
            // 위컴알 GUI가 늘 넣는 비교 HTML 색(배경, 글자, 변경 · 추가 · 제거 배경, 변경 · 추가 · 제거 글자, 링크)
            comparer.ColorTable = new List<System.Drawing.Color> {
                System.Drawing.Color.White, System.Drawing.Color.Black,
                System.Drawing.Color.FromArgb(255, 255, 220), System.Drawing.Color.FromArgb(220, 255, 220), System.Drawing.Color.FromArgb(255, 220, 220),
                System.Drawing.Color.Black, System.Drawing.Color.Black, System.Drawing.Color.Black, System.Drawing.Color.Blue };
            comparer.OutputPng = false;
            comparer.OutputSkillTooltip = true;
            string last = null;
            comparer.StateInfoChanged += (s, _) =>
            {
                var state = ((EasyComparer)s).StateInfo;
                if (state != last) Console.WriteLine("STATE " + state);
                last = state;
            };
            comparer.EasyCompareWzFiles(newer.wz_files[0], older.wz_files[0], o.Output);
        }
        finally
        {
            ev.GetRemoveMethod(true)!.Invoke(null, new object[] { handler });
            foreach (var s in opened) s.Clear();
        }

        var counts = Count(Path.Combine(o.Output, TooltipDir));
        var seconds = Math.Round(watch.Elapsed.TotalSeconds, 1);
        File.WriteAllText(Path.Combine(o.Output, "compare.json"), JsonSerializer.Serialize(new
        {
            old = o.Old,
            @new = o.New,
            createdAt = DateTimeOffset.Now.ToString("o"),
            changed = counts.changed,
            added = counts.added,
            removed = counts.removed,
            seconds,
        }, new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }));
        Console.WriteLine($"SUMMARY changed={counts.changed} added={counts.added} removed={counts.removed} seconds={seconds}");
        return 0;
    }

    static int Render(Options options, Wz_File file, Stopwatch watch)
    {
        static string[] Ids(string path) => path == null ? Array.Empty<string>()
            : File.ReadLines(path).Select(line => line.Trim()).Where(line => line.Length > 0).Distinct().ToArray();
        var skillIds = Ids(options.Skills);
        var gearIds = Ids(options.Gears);
        var itemIds = Ids(options.Items);
        var linker = new StringLinker();
        // 설치된 위컴알의 Load는 Quest · Reactor까지 받는다(E:\repository 소스 2025-07은 3개). 이름으로 넘긴다.
        linker.Load(stringWz: file.Node.FindNodeByPath("String")?.GetNodeWzFile(),
            itemWz: file.Node.FindNodeByPath("Item")?.GetNodeWzFile(),
            etcWz: file.Node.FindNodeByPath("Etc")?.GetNodeWzFile(),
            questWz: file.Node.FindNodeByPath("Quest")?.GetNodeWzFile(),
            reactorWz: file.Node.FindNodeByPath("Reactor")?.GetNodeWzFile());
        var ani22 = CharaSimConfig.Default.Misc.Enable22AniStyle;
        var skillRenderer = new SkillTooltipRender2
        {
            StringLinker = linker, SourceWzNode = file.Node, SourceWzFile = file,
            ShowObjectID = true, ShowDelay = true, ShowArea = true, IgnoreEvalError = true,
            Enable22AniStyle = ani22
        };
        // 장비 · 아이템 설정은 위컴알 EasyComparer.SaveGearTooltip · SaveItemTooltip과 같다(세트는 CompareMode로 원본 WZ에서 읽는다).
        TooltipRender gearRenderer = ani22
            ? new GearTooltipRender22 { ShowLevelOrSealed = true, CompareMode = true, MaxStar25 = CharaSimConfig.Default.Gear.MaxStar25, ShowCosmetic = CharaSimConfig.Default.Gear.ShowCosmetic }
            : new GearTooltipRender2 { ShowLevelOrSealed = true, CompareMode = true, MaxStar25 = CharaSimConfig.Default.Gear.MaxStar25, ShowCosmetic = CharaSimConfig.Default.Gear.ShowCosmetic };
        TooltipRender itemRenderer = ani22
            ? new ItemTooltipRender22 { LinkRecipeInfo = true, LinkRecipeItem = true, ShowLevelOrSealed = true, CompareMode = true, CosmeticHairColor = CharaSimConfig.Default.Item.CosmeticHairColor, CosmeticFaceColor = CharaSimConfig.Default.Item.CosmeticFaceColor }
            : new ItemTooltipRender2 { LinkRecipeInfo = true, LinkRecipeItem = true, ShowLevelOrSealed = true, CompareMode = true, CosmeticHairColor = CharaSimConfig.Default.Item.CosmeticHairColor, CosmeticFaceColor = CharaSimConfig.Default.Item.CosmeticFaceColor };
        foreach (var r in new[] { gearRenderer, itemRenderer })
        {
            r.StringLinker = linker; r.ShowObjectID = true; r.SourceWzFile = file;
        }
        var character = PluginManager.FindWz(Wz_Type.Character, file);

        int rendered = 0, count = 0, total = skillIds.Length + gearIds.Length + itemIds.Length;
        void Each(string[] ids, string label, Func<int, string, (TooltipRender renderer, string name)> prepare)
        {
            foreach (var id in ids)
            {
                Console.WriteLine($"STATE {++count}/{total} {label}: {id}");
                try
                {
                    if (!int.TryParse(id, System.Globalization.NumberStyles.None, null, out int value))
                        throw new FormatException("Invalid ID");
                    var (renderer, name) = prepare(value, id);
                    using var bitmap = renderer.Render() ?? throw new InvalidDataException("Render returned null");
                    bitmap.Save(Path.Combine(options.Output, name + ".png"), System.Drawing.Imaging.ImageFormat.Png);
                    rendered++;
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine($"ERROR {id} {ex.Message}");
                }
            }
        }

        Directory.CreateDirectory(options.Output);
        Each(skillIds, "스킬", (skillId, raw) =>
        {
            int group = skillId / 10000000 == 8 ? skillId / 100 : skillId / 10000;
            Skill skill = null;
            foreach (var root in new[] { "Skill", "Skill001", "Skill002", "Skill003" })
            {
                var node = PluginManager.FindWz($@"{root}\{group:D3}.img\skill\{skillId:D7}", file);
                if (node == null) continue;
                skill = Skill.CreateFromNode(node, PluginManager.FindWz, file);
                if (skill != null) break;
            }
            if (skill == null) throw new InvalidDataException("Skill not found");
            skill.Level = skill.MaxLevel;
            skillRenderer.Skill = skill;
            // 스킬은 앞자리 0을 유지한 원래 목록 문자열로 저장한다(기존 형식).
            return (skillRenderer, raw);
        });
        Each(gearIds, "장비", (gearId, _) =>
        {
            // 위컴알 EasyComparer.SaveGearTooltip처럼 Character 아래 부위 폴더에서 <ID:D8>.img를 찾는다.
            var imageName = $"{gearId:D8}.img";
            Gear gear = null;
            foreach (var category in character?.Nodes ?? Enumerable.Empty<Wz_Node>())
            {
                if (category.Text.Contains("canvas", StringComparison.OrdinalIgnoreCase) || category.Text.Contains('.')) continue;
                var node = category.Nodes[imageName];
                if (node == null) continue;
                var image = node.GetValueEx<Wz_Image>(null);
                if (image != null && image.TryExtract()) node = image.Node;
                gear = Gear.CreateFromNode(node, PluginManager.FindWz, file);
                if (gear != null) break;
            }
            if (gear == null) throw new InvalidDataException("Gear not found");
            gearRenderer.TargetItem = gear;
            return (gearRenderer, "gear_" + gearId);
        });
        Each(itemIds, "아이템", (itemId, _) =>
        {
            // 경로 규칙은 위컴알 EasyComparer.SaveItemTooltip과 같다(펫 500xxxx는 IMG 하나).
            string itemType = Item.GetItemType(itemId).ToString();
            string nodePath = (itemId / 10000 == 500) ? $@"{itemId:D7}.img"
                : (itemId / 1000 == 3015) ? $@"{(itemId / 100):D6}.img\{itemId:D8}"
                : (itemId / 10000 == 301) ? $@"{(itemId / 1000):D5}.img\{itemId:D8}"
                : $@"{(itemId / 10000):D4}.img\{itemId:D8}";
            var item = Item.CreateFromNode(PluginManager.FindWz($@"Item\{itemType}\{nodePath}", file), PluginManager.FindWz, file)
                ?? throw new InvalidDataException("Item not found");
            itemRenderer.TargetItem = item;
            return (itemRenderer, "item_" + itemId);
        });
        Console.WriteLine($"SUMMARY rendered={rendered} failed={total - rendered} seconds={Math.Round(watch.Elapsed.TotalSeconds, 1)}");
        return 0;
    }

    static (int changed, int added, int removed) Count(string dir)
    {
        if (!Directory.Exists(dir)) return (0, 0, 0);
        var names = Directory.GetFiles(dir, "*.png").Select(Path.GetFileNameWithoutExtension).ToList();
        return (names.Count(n => n.EndsWith("_변경")), names.Count(n => n.EndsWith("_추가")), names.Count(n => n.EndsWith("_삭제")));
    }

    /// Base.wz(테섭 KMST1125 형식 포함)와 같은 클라이언트의 Data/Packs/*.ms를 함께 읽는다.
    static Wz_Structure Load(string wzPath)
    {
        var s = new Wz_Structure();
        if (s.IsKMST1125WzFormat(wzPath)) s.LoadKMST1125DataWz(wzPath);
        else s.Load(wzPath, Path.GetFileName(wzPath).Equals("Base.wz", StringComparison.OrdinalIgnoreCase));
        var packs = Path.Combine(Path.GetDirectoryName(Path.GetDirectoryName(wzPath))!, "Packs");
        if (Directory.Exists(packs))
            foreach (var p in Directory.GetFiles(packs, "*.ms").OrderBy(x => x, StringComparer.Ordinal)) s.LoadMsFile(p);
        return s;
    }

    /// seotbeo WzComparerR2 MainForm.CharaSimLoader_WzFileFinding을 옮긴 것(Unity 부분 제외, MIT).
    static void OnFind(object sender, FindWzEventArgs e)
    {
        string[] fullPath = null;
        if (!string.IsNullOrEmpty(e.FullPath))
        {
            fullPath = e.FullPath.Split('/', '\\');
            e.WzType = Enum.TryParse<Wz_Type>(fullPath[0], true, out var t) ? t : Wz_Type.Unknown;
        }
        var preSearch = new List<Wz_Node>();
        if (e.WzType != Wz_Type.Unknown)
        {
            IEnumerable<Wz_Structure> pre = e.WzFile?.WzStructure != null ? new[] { e.WzFile.WzStructure } : opened;
            foreach (var wzs in pre)
            {
                Wz_File baseWz = null;
                bool find = false;
                foreach (Wz_File f in wzs.wz_files)
                {
                    if (f.Type == e.WzType)
                    {
                        if (f.Node.Nodes.Count <= 0) continue;
                        preSearch.Add(f.Node);
                        find = true;
                    }
                    if (f.Type == Wz_Type.Base) baseWz = f;
                }
                if (baseWz != null && !find)
                    foreach (Wz_Node n in baseWz.Node.Nodes)
                        if (n.Text == e.WzType.ToString() && n.Nodes.Count > 0) preSearch.Add(n);
            }
        }
        if (fullPath == null || fullPath.Length <= 1)
        {
            if (e.WzType != Wz_Type.Unknown && preSearch.Count > 0)
            {
                e.WzNode = preSearch[0];
                e.WzFile = preSearch[0].Value as Wz_File;
            }
            return;
        }
        foreach (var root in preSearch)
        {
            var node = root;
            for (int i = 1; i < fullPath.Length && node != null; i++)
            {
                node = node.Nodes[fullPath[i]];
                var img = node.GetValueEx<Wz_Image>(null);
                if (img != null) node = img.TryExtract() ? img.Node : null;
            }
            if (node != null)
            {
                e.WzNode = node;
                e.WzFile = root.Value as Wz_File;
                return;
            }
        }
        e.WzNode = null;
        e.WzFile = null;
    }
}
