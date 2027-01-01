using System.Text;
using WzComparerR2.WzLib;

/// <summary>
/// 클라이언트 WZ에서 노드 이름 · 문자열 값에 키워드가 들어간 곳을 찾는다(조사용).
/// 예: search-text --wz D:\Game\Maple\Data\Base\Base.wz --dirs String,Etc,Quest --keywords 하이마운틴,앵글러 --output hits.txt
/// 찾은 노드마다 「경로 = 값」과, 그 부모 노드의 형제 값 몇 개(구조 파악용)를 적는다.
/// </summary>
static class TextSearch
{
    public static int Run(string[] args)
    {
        string? wz = null, output = null;
        string[] dirs = [], keywords = [];
        for (var i = 0; i + 1 < args.Length; i += 2)
        {
            switch (args[i])
            {
                case "--wz": wz = args[i + 1]; break;
                case "--output": output = args[i + 1]; break;
                case "--dirs": dirs = args[i + 1].Split(',', StringSplitOptions.RemoveEmptyEntries); break;
                case "--keywords": keywords = args[i + 1].Split(',', StringSplitOptions.RemoveEmptyEntries); break;
            }
        }
        if (wz == null || output == null || dirs.Length == 0 || keywords.Length == 0)
        {
            Console.Error.WriteLine("Usage: maple-skill-extractor search-text --wz <Base.wz> --dirs <a,b> --keywords <k1,k2> --output <file>");
            return 2;
        }
        var structure = SkillTableExporter.LoadStructure(Path.GetFullPath(wz));
        var root = structure.WzNode;
        var hits = 0;
        using var writer = new StreamWriter(output, false, new UTF8Encoding(false));
        foreach (var dir in dirs)
        {
            var node = root.Nodes[dir];
            if (node == null) { writer.WriteLine($"# 없음: {dir}"); continue; }
            Walk(node, dir);
        }
        writer.WriteLine($"# 찾은 곳 {hits}");
        Console.WriteLine($"HITS {hits}");
        return 0;

        void Walk(Wz_Node node, string path)
        {
            var image = node.GetValueEx<Wz_Image>(null!);
            if (image != null)
            {
                if (!image.TryExtract()) return;
                foreach (var child in image.Node.Nodes) Walk(child, path + "/" + child.Text);
                image.Unextract();
                return;
            }
            var value = node.Value as string;
            if (keywords.Any(k => node.Text.Contains(k) || (value?.Contains(k) ?? false)))
            {
                hits++;
                writer.WriteLine($"{path} = {Short(value)}");
                var parent = node.ParentNode;
                if (parent != null)
                    foreach (var sibling in parent.Nodes.Take(12))
                        if (sibling != node) writer.WriteLine($"    {sibling.Text} = {Short(sibling.Value?.ToString())}");
            }
            foreach (var child in node.Nodes) Walk(child, path + "/" + child.Text);
        }
    }

    static string Short(string? text) =>
        text == null ? "" : text.Replace("\r", " ").Replace("\n", " ") is var t && t.Length > 160 ? t[..160] + "…" : text.Replace("\r", " ").Replace("\n", " ");
}
