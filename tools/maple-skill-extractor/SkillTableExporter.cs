using System.Text;
using System.Text.RegularExpressions;
using WzComparerR2.CharaSim;
using WzComparerR2.Common;
using WzComparerR2.WzLib;

/// <summary>
/// 설치된 클라이언트에서 직업·스킬 CSV 6개(ms_job, ms_skill, ms_skillLevel, ms_skillCommon,
/// ms_skillPVPCommon, ms_skillH)를 만든다.
///
/// WzComparerR2 GUI의 "스킬 내보내기"(<c>WzComparerR2.DBConnection.GenerateSkillTable</c>와
/// <c>OutputCsv</c>, MIT License, Copyright (c) 2015 Kagamia Studio)를 옮긴 것이다. GUI 본체 DLL 없이
/// 이미 쓰는 WzLib·Common만으로 같은 결과를 내도록 했다. GUI와 같게 하려고 다음을 맞춘다.
/// - Skill 노드의 IMG를 IMG ID 순서로 정렬한다(GUI의 SortWzOnOpened + SortWzByImgID).
/// - hyper는 enum 이름이 아니라 정수로 쓴다(GUI DataTable 열 타입이 int).
/// - UTF-8 BOM, CRLF, GUI와 같은 따옴표 규칙을 쓴다.
/// 2026-12-09 1.2.421 클라이언트에서 GUI 원본 DBConnection 결과와 6개 파일이 바이트 단위로 같음을 확인했다.
/// </summary>
static class SkillTableExporter
{
    static readonly (string Name, string[] Columns)[] Tables =
    [
        ("ms_job", ["jobID", "jobName"]),
        ("ms_skill", ["jobID", "skillID", "skillName", "skillDesc", "maxLevel", "invisible", "hyper", "reqSkill", "reqSkillLevel", "reqLevel"]),
        ("ms_skillLevel", ["skillID", "level", "levelDesc"]),
        ("ms_skillCommon", ["skillID", "commonName", "commonValue"]),
        ("ms_skillPVPCommon", ["skillID", "commonName", "commonValue"]),
        ("ms_skillH", ["skillID", "desc", "pdesc", "h", "ph", "hch"]),
    ];

    public static int Run(string[] args)
    {
        if (args.Length != 4 || args[0] != "--wz" || args[2] != "--output")
        {
            Console.Error.WriteLine("Usage: maple-skill-extractor export-skill-tables --wz <Base.wz> --output <directory>");
            return 2;
        }

        var wzPath = Path.GetFullPath(args[1]);
        var outputDir = Path.GetFullPath(args[3]);
        if (!File.Exists(wzPath))
        {
            Console.Error.WriteLine($"WZ file not found: {wzPath}");
            return 2;
        }

        try
        {
            var root = LoadStructure(wzPath).WzNode;
            var skillRoot = root.Nodes["Skill"];
            if (skillRoot == null || skillRoot.Nodes.Count == 0)
            {
                Console.Error.WriteLine("Skill node not found.");
                return 1;
            }
            skillRoot.Nodes.SortByImgID();

            var strings = new StringLinker();
            if (!strings.Load(WzFile(root, "String"), WzFile(root, "Item"), WzFile(root, "Etc"), WzFile(root, "Quest"), WzFile(root, "Reactor")))
            {
                Console.Error.WriteLine("String.wz could not be loaded.");
                return 1;
            }

            var rows = Tables.ToDictionary(table => table.Name, _ => new List<string?[]>());
            Generate(root, skillRoot, strings, rows);

            Directory.CreateDirectory(outputDir);
            foreach (var (name, columns) in Tables)
            {
                WriteCsv(Path.Combine(outputDir, name + ".csv"), columns, rows[name]);
                Console.WriteLine($"TABLE name={name} rows={rows[name].Count}");
            }
            Console.WriteLine($"TABLES_SUMMARY jobs={rows["ms_job"].Count} skills={rows["ms_skill"].Count} levels={rows["ms_skillLevel"].Count}");
            return 0;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine(ex);
            return 1;
        }
    }

    internal static Wz_Structure LoadStructure(string wzPath)
    {
        var structure = new Wz_Structure();
        if (structure.IsKMST1125WzFormat(wzPath)) structure.LoadKMST1125DataWz(wzPath);
        else structure.Load(wzPath, Path.GetFileName(wzPath).Equals("Base.wz", StringComparison.OrdinalIgnoreCase));

        // GUI와 같이 Data/Packs의 .ms·.mn을 모두 불러온다. 직업 스킬 IMG는 Packs에 있다.
        var dataRoot = Path.GetDirectoryName(Path.GetDirectoryName(wzPath));
        var packsDir = dataRoot is null ? null : Path.Combine(dataRoot, "Packs");
        if (packsDir is not null && Directory.Exists(packsDir))
        {
            var packs = new[] { "*.ms", "*.mn" }
                .SelectMany(pattern => Directory.GetFiles(packsDir, pattern))
                .OrderBy(path => path, StringComparer.OrdinalIgnoreCase)
                .ToArray();
            foreach (var pack in packs) structure.LoadMsFile(pack);
            Console.WriteLine($"PACKS loaded={packs.Length}");
        }
        return structure;
    }

    static Wz_File? WzFile(Wz_Node root, string name) => root.Nodes[name]?.GetNodeWzFile();

    static void Generate(Wz_Node root, Wz_Node skillRoot, StringLinker strings, Dictionary<string, List<string?[]>> rows)
    {
        // GUI의 PluginManager.FindWz 대신 쓰는 경로 탐색. "Skill/000.img/skill/0001000" 같은 경로를 따라가며 IMG를 연다.
        Wz_Node? FindNode(string fullPath, Wz_File? _)
        {
            Wz_Node? node = root;
            foreach (var part in fullPath.Split('/', '\\'))
            {
                node = node?.Nodes[part];
                var image = node?.GetValueEx<Wz_Image>(null!);
                if (image != null) node = image.TryExtract() ? image.Node : null;
                if (node == null) return null;
            }
            return node;
        }

        var imagePattern = new Regex(@"^(\d+)\.img", RegexOptions.Compiled);
        var jobNodes = skillRoot.Nodes.Where(node => imagePattern.IsMatch(node.Text)).ToList();
        Console.WriteLine($"TABLES_TOTAL jobs={jobNodes.Count}");

        var processed = 0;
        foreach (var node in jobNodes)
        {
            processed++;
            var jobId = imagePattern.Match(node.Text).Groups[1].Value;
            var image = node.GetValue<Wz_Image>(null!);
            if (image == null || !image.TryExtract())
            {
                Console.WriteLine($"TABLES_JOB index={processed} jobID={jobId} skills=0");
                continue;
            }

            strings.StringSkill2.TryGetValue(jobId, out var jobString);
            rows["ms_job"].Add([jobId, jobString?["bookName"]]);

            var skillCount = 0;
            var skillNodes = image.Node.FindNodeByPath("skill");
            foreach (Wz_Node skillNode in skillNodes?.Nodes ?? Enumerable.Empty<Wz_Node>())
            {
                var skill = Skill.CreateFromNode(skillNode, FindNode);
                if (skill == null) continue;
                skillCount++;

                var skillId = skillNode.Text;
                strings.StringSkill2.TryGetValue(skillId, out var result);
                var text = result as StringResultSkill;
                string? reqSkill = null;
                var reqSkillLevel = 0;
                foreach (var pair in skill.ReqSkill)
                {
                    reqSkill = pair.Key.ToString();
                    reqSkillLevel = pair.Value;
                }
                rows["ms_skill"].Add([
                    jobId, skillId, text?.Name, text?.Desc, Int(skill.MaxLevel), skill.Invisible ? "True" : "False",
                    Int((int)skill.Hyper), reqSkill, Int(reqSkillLevel), Int(skill.ReqLevel),
                ]);

                if (!skill.PreBBSkill)
                {
                    foreach (var pair in skill.Common) rows["ms_skillCommon"].Add([skillId, pair.Key, pair.Value]);
                    foreach (var pair in skill.PVPcommon) rows["ms_skillPVPCommon"].Add([skillId, pair.Key, pair.Value]);
                    rows["ms_skillH"].Add([skillId, text?["desc"], text?["pdesc"], text?["h"], text?["ph"], text?["hch"]]);
                }

                var maxLevel = skill.MaxLevel + (skill.CombatOrders ? 2 : 0);
                for (var level = 1; level <= maxLevel; level++)
                {
                    skill.Level = level;
                    string levelDesc;
                    try
                    {
                        levelDesc = SummaryParser.GetSkillSummary(skill, skill.Level, text, new SkillPropertyResolver(skill, skill.Level), SummaryParams.Default);
                    }
                    catch (Exception ex)
                    {
                        // GUI와 같은 문구를 남겨 결과가 같도록 한다.
                        levelDesc = "错误：" + ex.Message;
                    }
                    rows["ms_skillLevel"].Add([skillId, Int(level), levelDesc]);
                }
            }
            image.Unextract();
            Console.WriteLine($"TABLES_JOB index={processed} jobID={jobId} skills={skillCount}");
        }
    }

    static string Int(int value) => value.ToString(System.Globalization.CultureInfo.InvariantCulture);

    static void WriteCsv(string path, string[] columns, List<string?[]> rows)
    {
        var temporary = path + ".partial";
        using (var writer = new StreamWriter(temporary, false, new UTF8Encoding(true)) { NewLine = "\r\n" })
        {
            writer.WriteLine(string.Join(",", columns.Select(Cell)));
            foreach (var row in rows) writer.WriteLine(string.Join(",", row.Select(Cell)));
        }
        File.Move(temporary, path, overwrite: true);
    }

    static string Cell(string? input)
    {
        if (input == null) return "";
        if (input.Contains('"')) input = input.Replace("\"", "\"\"");
        return input.IndexOfAny([',', '"', '\r', '\n']) > -1 ? "\"" + input + "\"" : input;
    }
}
