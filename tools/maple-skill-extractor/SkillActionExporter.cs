using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using WzComparerR2.WzLib;

/// <summary>
/// 스킬마다 액션 이름과 기본 딜레이(공속 4단계 기준, ms)를 skill-actions.json으로 내보낸다.
///
/// 딜레이 계산은 WzComparerR2 <c>CharaSimLoader.GetActionDelay</c>(MIT License, Copyright (c) 2015 Kagamia Studio)와 같다.
/// 스킬 노드의 action/0, action/1 … 이름마다 Character/00002000.img/&lt;액션&gt;의 프레임 delay 절댓값을 더한다.
/// 툴팁의 「[딜레이]」와 같은 값이다. Character가 없으면 딜레이는 0이 된다.
/// CSV 6개(export-skill-tables)와 업로드 파이프라인과는 따로 두는 선택적 데이터다.
/// </summary>
static class SkillActionExporter
{
    // 스킬이 키다운(속사기 후보)인지 보는 노드 이름.
    static readonly string[] KeyDownNodes = ["keydown", "keydown0", "keydownend", "prepare"];

    public static int Run(string[] args)
    {
        if (args.Length != 4 || args[0] != "--wz" || args[2] != "--output")
        {
            Console.Error.WriteLine("Usage: maple-skill-extractor export-skill-actions --wz <Base.wz> --output <skill-actions.json>");
            return 2;
        }
        var wzPath = Path.GetFullPath(args[1]);
        var outputPath = Path.GetFullPath(args[3]);
        if (!File.Exists(wzPath))
        {
            Console.Error.WriteLine($"WZ file not found: {wzPath}");
            return 2;
        }

        try
        {
            var root = SkillTableExporter.LoadStructure(wzPath).WzNode;
            var skillRoot = root.Nodes["Skill"];
            var body = Extract(root.Nodes["Character"]?.Nodes["00002000.img"]);
            if (skillRoot == null || skillRoot.Nodes.Count == 0)
            {
                Console.Error.WriteLine("Skill node not found.");
                return 1;
            }
            if (body == null) Console.WriteLine("WARN Character/00002000.img not found; delays will be 0");

            var delays = new Dictionary<string, int>();
            int Delay(string action)
            {
                if (delays.TryGetValue(action, out var cached)) return cached;
                var total = 0;
                foreach (Wz_Node frame in body?.Nodes[action]?.Nodes ?? Enumerable.Empty<Wz_Node>())
                {
                    var delay = frame.Nodes["delay"];
                    if (delay != null) total += Math.Abs(delay.GetValue<int>());
                }
                return delays[action] = total;
            }

            var imagePattern = new Regex(@"^(\d+)\.img$", RegexOptions.Compiled);
            var rows = new List<object>();
            foreach (var jobNode in skillRoot.Nodes.Where(node => imagePattern.IsMatch(node.Text)))
            {
                var image = Extract(jobNode);
                foreach (Wz_Node skillNode in image?.FindNodeByPath("skill")?.Nodes ?? Enumerable.Empty<Wz_Node>())
                {
                    var actions = new List<object>();
                    var actionNode = skillNode.Nodes["action"];
                    for (var i = 0; actionNode?.Nodes[i.ToString()] is { } idx; i++)
                    {
                        var name = idx.GetValue<string>();
                        if (!string.IsNullOrEmpty(name)) actions.Add(new { name, delay = Delay(name) });
                    }
                    var timing = new SortedDictionary<string, int>(StringComparer.Ordinal);
                    foreach (Wz_Node child in skillNode.Nodes)
                    {
                        if (child.Nodes.Count == 0 && child.Text.Contains("elay", StringComparison.Ordinal) &&
                            int.TryParse(child.Value?.ToString(), out var value))
                            timing[child.Text] = value;
                    }
                    var keyDown = KeyDownNodes.Any(name => skillNode.Nodes[name] != null);
                    if (actions.Count == 0 && timing.Count == 0 && !keyDown) continue;
                    rows.Add(new { skillID = skillNode.Text, actions, keyDown, timing });
                }
            }

            Directory.CreateDirectory(Path.GetDirectoryName(outputPath)!);
            File.WriteAllText(outputPath, JsonSerializer.Serialize(rows, new JsonSerializerOptions
            {
                WriteIndented = false,
                Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
            }));
            Console.WriteLine($"ACTIONS_SUMMARY skills={rows.Count} actions={delays.Count}");
            return 0;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine(ex);
            return 1;
        }
    }

    static Wz_Node? Extract(Wz_Node? node)
    {
        var image = node?.GetValueEx<Wz_Image>(null!);
        return image == null ? node : image.TryExtract() ? image.Node : null;
    }
}
