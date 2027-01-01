using System.Drawing.Imaging;
using System.Text.RegularExpressions;
using WzComparerR2.WzLib;

// 직업·스킬 CSV 6개 내보내기. 이미지 추출과 같은 WZ 로딩을 쓰므로 같은 실행 파일에 둔다.
if (args.Length > 0 && args[0] == "export-skill-tables") return SkillTableExporter.Run(args[1..]);
// 스킬 액션 · 기본 딜레이(skill-actions.json). CSV 6개와 따로 둔다.
if (args.Length > 0 && args[0] == "export-skill-actions") return SkillActionExporter.Run(args[1..]);
// 장비 · 펫 · 세트 효과(equipment.json · pets.json · set-items.json). 툴팁 조립용 데이터.
if (args.Length > 0 && args[0] == "export-equipment") return EquipmentExporter.Run(args[1..]);
// 조사용: WZ 안의 문자열 찾기
if (args.Length > 0 && args[0] == "search-text") return TextSearch.Run(args[1..]);

var extractAll = args.Length == 5 && args[4] == "--all";
if ((args.Length != 6 && !extractAll) || args[0] != "--wz" || args[2] != "--output" ||
    (!extractAll && args[4] != "--job-id" && args[4] != "--job-ids"))
{
    Console.Error.WriteLine("Usage: maple-skill-extractor --wz <Base.wz|Skill.wz> --output <skills directory> --job-id <jobID>");
    Console.Error.WriteLine("   or: maple-skill-extractor --wz <Base.wz|Skill.wz> --output <skills directory> --job-ids <jobID,jobID,...>");
    Console.Error.WriteLine("   or: maple-skill-extractor --wz <Base.wz|Skill.wz> --output <skills directory> --all");
    Console.Error.WriteLine("   or: maple-skill-extractor export-skill-tables --wz <Base.wz> --output <directory>");
    Console.Error.WriteLine("   or: maple-skill-extractor export-skill-actions --wz <Base.wz> --output <skill-actions.json>");
    Console.Error.WriteLine("   or: maple-skill-extractor export-equipment --wz <Base.wz> --output <directory> [--include-cosmetic]");
    return 2;
}

var wzPath = Path.GetFullPath(args[1]);
var outputRoot = Path.GetFullPath(args[3]);
if (!File.Exists(wzPath))
{
    Console.Error.WriteLine($"WZ file not found: {wzPath}");
    return 2;
}

var rawJobIds = extractAll
    ? Array.Empty<string>()
    : args[5].Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
if (!extractAll && (rawJobIds.Length == 0 || (args[4] == "--job-id" && rawJobIds.Length != 1) ||
    rawJobIds.Any(id => !Regex.IsMatch(id, @"^\d{1,5}$"))))
{
    Console.Error.WriteLine("jobIDs must be numeric strings of 1–5 digits.");
    return 2;
}

var structure = new Wz_Structure();

try
{
    if (structure.IsKMST1125WzFormat(wzPath)) structure.LoadKMST1125DataWz(wzPath);
    else structure.Load(wzPath, Path.GetFileName(wzPath).Equals("Base.wz", StringComparison.OrdinalIgnoreCase));
    LoadMsPacks(structure, wzPath);

    // --all이면 Skill 바로 아래의 숫자 이름 IMG 전부를 대상으로 한다. 0차 공용 풀(000.img)과
    // 아이템·이벤트 스킬 IMG(8000.img 등)도 포함된다.
    var jobIds = (extractAll ? ListJobImageIds(structure.WzNode) : rawJobIds)
        .Select(id => id.TrimStart('0').PadLeft(3, '0'))
        .Distinct(StringComparer.Ordinal)
        .OrderBy(id => long.Parse(id))
        .ToArray();
    if (jobIds.Length == 0)
    {
        Console.Error.WriteLine("No skill IMG found.");
        return 1;
    }
    Console.WriteLine($"TOTAL jobs={jobIds.Length}");

    var created = 0;
    var reused = 0;
    var missing = 0;
    var failed = 0;
    var missingJobs = 0;
    foreach (var jobId in jobIds)
    {
        var imageNode = FindJobImage(structure.WzNode, jobId);
        if (imageNode is null)
        {
            missingJobs++;
            Console.Error.WriteLine($"MISSING_JOB jobID={jobId}: no skill IMG");
            continue;
        }

        var result = ExtractJob(structure.WzNode, imageNode, jobId, outputRoot);
        created += result.Created;
        reused += result.Reused;
        missing += result.Missing;
        failed += result.Failed;
        Console.WriteLine($"JOB jobID={jobId} skills={result.Skills} created={result.Created} reused={result.Reused} missing={result.Missing} failed={result.Failed}");
    }
    Console.WriteLine($"SUMMARY jobs={jobIds.Length} created={created} reused={reused} missing={missing} failed={failed} missingJobs={missingJobs}");
    return failed == 0 && missingJobs == 0 && created + reused > 0 ? 0 : 1;
}
catch (Exception error)
{
    Console.Error.WriteLine(error);
    return 1;
}
finally
{
    structure.Clear();
}

static (int Skills, int Created, int Reused, int Missing, int Failed) ExtractJob(
    Wz_Node root, Wz_Node imageNode, string jobId, string outputRoot)
{
    var image = imageNode.GetValue<Wz_Image>();
    if (image is null)
    {
        Console.Error.WriteLine($"FAILED_JOB jobID={jobId}: no image value");
        return (0, 0, 0, 0, 1);
    }
    if (!image.TryExtract(out var extractError))
    {
        Console.Error.WriteLine($"FAILED_JOB jobID={jobId}: {extractError?.Message}");
        return (0, 0, 0, 0, 1);
    }

    var skillNode = image.Node.Nodes["skill"];
    if (skillNode is null)
    {
        Console.Error.WriteLine($"FAILED_JOB jobID={jobId}: no skill node");
        return (0, 0, 0, 0, 1);
    }

    var iconNames = new[] { "icon", "iconMouseOver", "iconDisabled" };
    var skills = 0;
    var created = 0;
    var reused = 0;
    var missing = 0;
    var failed = 0;
    foreach (var skill in skillNode.Nodes)
    {
        if (!Regex.IsMatch(skill.Text, @"^\d+$")) continue;
        skills++;
        foreach (var iconName in iconNames)
        {
            var target = Path.Combine(outputRoot, jobId, skill.Text, $"{iconName}.png");
            if (IsPng(target))
            {
                reused++;
                continue;
            }

            var icon = ResolveLink(root, image.Node, skill.Nodes[iconName]);
            var png = icon?.GetValue<Wz_Png>();
            if (png is null)
            {
                missing++;
                Console.WriteLine($"MISSING {jobId}/{skill.Text}/{iconName}");
                continue;
            }

            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                var temporary = target + ".tmp";
                using (var bitmap = png.ExtractPng()) bitmap.Save(temporary, ImageFormat.Png);
                File.Move(temporary, target, true);
                created++;
            }
            catch (Exception error)
            {
                failed++;
                Console.Error.WriteLine($"FAILED {jobId}/{skill.Text}/{iconName}: {error.Message}");
            }
        }
    }
    return (skills, created, reused, missing, failed);
}

// 직업 스킬 IMG는 Data/Packs/Skill_*.ms 팩에 있고, 실제 아이콘은 Data/Skill/_Canvas WZ에 있다.
// LoadKMST1125DataWz는 .wz 폴더만 읽으므로 Data/Packs의 .ms 팩을 따로 불러와 같은 트리에 합친다.
// 다른 카테고리도 팩으로 옮겨질 수 있어 스킬 팩만이 아니라 모든 .ms를 불러온다.
static void LoadMsPacks(Wz_Structure structure, string wzPath)
{
    var dataRoot = Path.GetDirectoryName(Path.GetDirectoryName(wzPath));
    var packsDir = dataRoot is null ? null : Path.Combine(dataRoot, "Packs");
    if (packsDir is null || !Directory.Exists(packsDir)) return;

    var packs = Directory.GetFiles(packsDir, "*.ms").OrderBy(path => path, StringComparer.OrdinalIgnoreCase).ToArray();
    foreach (var pack in packs) structure.LoadMsFile(pack);
    Console.WriteLine($"PACKS loaded={packs.Length} dir={packsDir}");
}

// 직업 스킬 IMG는 Skill 바로 아래에만 있다. 트리 전체를 찾으면 Skill/MobSkill/100.img 같은
// 같은 이름의 몬스터 스킬 IMG를 고를 수 있어 Skill 노드의 자식만 본다.
// Skill.wz를 직접 열면 루트가 Skill 폴더이므로 루트의 자식을 본다.
static IEnumerable<string> ListJobImageIds(Wz_Node root)
{
    var skillRoot = root.Nodes["Skill"] ?? root;
    foreach (var child in skillRoot.Nodes)
    {
        if (!child.Text.EndsWith(".img", StringComparison.OrdinalIgnoreCase)) continue;
        var id = child.Text[..^4];
        if (Regex.IsMatch(id, @"^\d{1,9}$")) yield return id;
    }
}

static Wz_Node? FindJobImage(Wz_Node root, string jobId)
{
    var skillRoot = root.Nodes["Skill"] ?? root;
    foreach (var child in skillRoot.Nodes)
    {
        if (child.Text.EndsWith(".img", StringComparison.OrdinalIgnoreCase) &&
            child.Text[..^4].TrimStart('0') == jobId.TrimStart('0') &&
            child.GetValue<Wz_Image>() is not null)
            return child;
    }
    return null;
}

// 아이콘 노드는 UOL이거나, _outlink(루트 기준 경로)·_inlink(IMG 기준 경로)로 실제 Canvas를 가리킬 수 있다.
// .ms 팩의 스킬 IMG는 1×1 자리 표시 PNG에 _outlink = "Skill/_Canvas/<job>.img/..."를 달아 둔다.
static Wz_Node? ResolveLink(Wz_Node root, Wz_Node imageRoot, Wz_Node? node)
{
    for (var depth = 0; node is not null && depth < 16; depth++)
    {
        if (node.Value is Wz_Uol uol)
        {
            node = uol.HandleUol(node);
            continue;
        }
        if (node.Nodes["_outlink"]?.Value is string outlink)
        {
            node = root.FindNodeByPath(outlink.Replace('/', '\\'), true);
            continue;
        }
        if (node.Nodes["_inlink"]?.Value is string inlink)
        {
            node = imageRoot.FindNodeByPath(inlink.Replace('/', '\\'), true);
            continue;
        }
        return node;
    }
    return null;
}

static bool IsPng(string path)
{
    if (!File.Exists(path)) return false;
    using var file = File.OpenRead(path);
    Span<byte> header = stackalloc byte[8];
    return file.Read(header) == header.Length &&
           header.SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });
}
