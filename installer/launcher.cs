// Free Games Album.exe: starts the bundled Node.js without a console window.
// "--run" makes one claim run for the daily task, anything else goes to the app.
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Windows.Forms;

[assembly: AssemblyTitle("Free Games Album")]
[assembly: AssemblyProduct("Free Games Album")]
[assembly: AssemblyCompany("Luis-0508")]
[assembly: AssemblyVersion("0.0.0.0")]

static class Launcher
{
    static int Main(string[] args)
    {
        string root = AppDomain.CurrentDomain.BaseDirectory;
        bool run = args.Contains("--run");
        string script = Path.Combine(root, "src", run ? "run.js" : "app-server.js");
        string rest = string.Join(" ", args.Where(a => a != "--run").Select(a => "\"" + a.Replace("\"", "") + "\""));
        var info = new ProcessStartInfo(Path.Combine(root, "node", "node.exe"), "\"" + script + "\" " + rest)
        {
            WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true, RedirectStandardError = true, StandardErrorEncoding = Encoding.UTF8
        };
        var errors = new StringBuilder();
        try
        {
            using (var node = new Process { StartInfo = info })
            {
                node.ErrorDataReceived += (sender, e) => { if (e.Data != null && errors.Length < 1500) errors.AppendLine(e.Data); };
                node.Start();
                node.BeginErrorReadLine();
                node.WaitForExit(int.MaxValue); // without a limit it would also wait for the browser window
                if (node.ExitCode == 0 || run) return node.ExitCode;
            }
        }
        catch (Exception e) { errors.AppendLine(e.Message); }
        if (!run) MessageBox.Show(errors.ToString(), "Free Games Album", MessageBoxButtons.OK, MessageBoxIcon.Error);
        return 1;
    }
}
