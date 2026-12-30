// 두 클라이언트(이전 · 이번)의 스킬 변경을 위컴알 「비교 출력 + 스킬 툴팁 저장」과 같은 방식으로 PNG로 만든다(창 없이).
// usage: maple-tooltip-compare --old <Base.wz> --new <Base.wz> --output <dir> [--wcr <위컴알 설치 폴더>]
// 출력: <dir>/스킬 툴팁/스킬_<skillID>[직업]_<변경|추가|삭제>.png(「변경」은 왼쪽 이전 · 오른쪽 이번), index.html 등 비교 HTML, compare.json
// 진행 줄: LOADED · STATE <단계> · SUMMARY changed= added= removed= seconds=
using System.Reflection;

Console.OutputEncoding = System.Text.Encoding.UTF8;
// 위컴알 내장 그림(CharaSimResource.dll)을 PNG로 꺼낸다. 잠재 등급 아이콘처럼 WZ가 아니라 위컴알 리소스에만 있는 그림용.
// usage: maple-tooltip-compare --dump-resources --prefix <이름 접두어> --output <dir> [--wcr <설치 폴더>]
if (args.FirstOrDefault() == "--dump-resources")
{
    string Arg(string name) => args.SkipWhile(a => a != name).Skip(1).FirstOrDefault();
    var prefix = Arg("--prefix");
    var outputDir = Arg("--output");
    var bin = Cli.WcrBinDir(Arg("--wcr"));
    if (prefix == null || outputDir == null || bin == null)
    {
        Console.Error.WriteLine("Usage: maple-tooltip-compare --dump-resources --prefix <name prefix> --output <dir> [--wcr <WzComparerR2 install dir>]");
        return 2;
    }
    var resource = Assembly.LoadFrom(Path.Combine(bin, "Lib", "CharaSimResource.dll")).GetType("CharaSimResource.Resource");
    Directory.CreateDirectory(outputDir);
    var saved = 0;
    foreach (var property in resource.GetProperties(BindingFlags.Public | BindingFlags.Static | BindingFlags.NonPublic))
    {
        if (!property.Name.StartsWith(prefix) || property.GetValue(null) is not System.Drawing.Image image) continue;
        image.Save(Path.Combine(outputDir, property.Name[prefix.Length..] + ".png"), System.Drawing.Imaging.ImageFormat.Png);
        Console.WriteLine("SAVED " + property.Name);
        saved++;
    }
    Console.WriteLine($"SUMMARY saved={saved}");
    return 0;
}
var options = Cli.Parse(args);
if (options == null)
{
    Console.Error.WriteLine("Usage: maple-tooltip-compare --old <Base.wz> --new <Base.wz> --output <dir> [--wcr <WzComparerR2 install dir>]");
    Console.Error.WriteLine("   or: maple-tooltip-compare --render --wz <Base.wz> --output <dir> [--skills <list>] [--gears <list>] [--items <list>] [--wcr <WzComparerR2 install dir>]");
    return 2;
}
var wcrBin = Cli.WcrBinDir(options.Wcr);
if (wcrBin == null)
{
    Console.Error.WriteLine("ERROR 위컴알 설치 폴더를 찾지 못했습니다: " + options.Wcr);
    return 1;
}
// 위컴알 DLL은 출력 폴더에 복사하지 않는다: 설치 폴더에서 읽는다(Lib 포함).
AppDomain.CurrentDomain.AssemblyResolve += (_, e) =>
{
    var name = new AssemblyName(e.Name).Name + ".dll";
    foreach (var dir in new[] { wcrBin, Path.Combine(wcrBin, "Lib") })
    {
        var path = Path.Combine(dir, name);
        if (File.Exists(path)) return Assembly.LoadFrom(path);
    }
    return null;
};
// 툴팁 그리기 설정(CharaSimConfig)은 실행 파일 옆 Setting.config에서 읽는다: 설치 폴더 것을 가져온다.
var setting = Path.Combine(wcrBin, "Setting.config");
if (File.Exists(setting)) File.Copy(setting, Path.Combine(AppContext.BaseDirectory, "Setting.config"), true);
try
{
    return TooltipCompare.Run(options);
}
catch (Exception ex)
{
    Console.Error.WriteLine("ERROR " + ex.GetType().Name + ": " + ex.Message);
    return 1;
}

sealed record Options(string Old, string New, string Output, string Wcr, string Skills = null, string Gears = null, string Items = null)
{
    public bool Render => Skills != null || Gears != null || Items != null;
}

static class Cli
{
    public static Options Parse(string[] args)
    {
        bool render = args.FirstOrDefault() == "--render";
        if (render) args = args[1..];
        var map = new Dictionary<string, string>();
        for (int i = 0; i + 1 < args.Length; i += 2)
        {
            if (!args[i].StartsWith("--")) return null;
            map[args[i][2..]] = args[i + 1];
        }
        if (args.Length % 2 != 0 || !map.TryGetValue("output", out var output)) return null;
        var wcr = map.GetValueOrDefault("wcr") ?? Environment.GetEnvironmentVariable("MAPLE_WCR2_DIR") ?? @"D:\DownloadFiles\WzComparerR2";
        if (render)
        {
            // 스킬 · 장비 · 아이템 목록 중 하나 이상
            var skills = map.GetValueOrDefault("skills");
            var gears = map.GetValueOrDefault("gears");
            var items = map.GetValueOrDefault("items");
            return map.TryGetValue("wz", out var wz) && (skills ?? gears ?? items) != null
                ? new Options(null, wz, output, wcr, skills, gears, items) : null;
        }
        if (!map.TryGetValue("old", out var oldWz) || !map.TryGetValue("new", out var newWz)) return null;
        return new Options(oldWz, newWz, output, wcr);
    }

    /// 설치 폴더 또는 그 안 net8.0-windows 중 WzComparerR2.dll이 있는 곳
    public static string WcrBinDir(string install)
    {
        foreach (var dir in new[] { Path.Combine(install, "net8.0-windows"), install })
            if (File.Exists(Path.Combine(dir, "WzComparerR2.dll"))) return dir;
        return null;
    }
}
