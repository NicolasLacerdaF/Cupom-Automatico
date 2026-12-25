using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// Aplicativo de bandeja do Windows. Um único processo mantém o servidor local.
internal sealed class Launcher : ApplicationContext
{
    private const string Title = "Cupom Automático";
    private const string Address = "http://127.0.0.1:3334/";
    private const string MutexName = @"Local\CupomAutomatico3";
    private readonly string instance = Guid.NewGuid().ToString("N");
    private readonly bool silent;
    private readonly EventWaitHandle reopen;
    private readonly HttpClient http;
    private readonly NotifyIcon icon;
    private readonly Icon artwork;
    private readonly ContextMenuStrip menu;
    private readonly System.Windows.Forms.Timer timer;
    private readonly Process node;
    private readonly Stopwatch elapsed = Stopwatch.StartNew();
    private bool ready, busy, openRequested, quitRequested, stopping;
    private int result;

    [STAThread]
    private static int Main(string[] args)
    {
        bool silent = Array.IndexOf(args, "--sem-navegador") >= 0;
        try
        {
            bool owner;
            using (var signal = new EventWaitHandle(false, EventResetMode.AutoReset, MutexName + "Abrir"))
            using (var mutex = new Mutex(true, MutexName, out owner))
            {
                if (!owner)
                {
                    if (!silent) signal.Set();
                    return 0;
                }
                try
                {
                    Application.EnableVisualStyles();
                    Application.SetCompatibleTextRenderingDefault(false);
                    using (var launcher = new Launcher(signal, silent))
                    {
                        Application.Run(launcher);
                        return launcher.result;
                    }
                }
                finally { mutex.ReleaseMutex(); }
            }
        }
        catch (Exception)
        {
            if (!silent) Notify("Não foi possível abrir o aplicativo. Verifique a instalação e as permissões do seu usuário.");
            return 1;
        }
    }

    private static void Notify(string message)
    {
        MessageBox.Show(message, Title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }

    private Launcher(EventWaitHandle signal, bool quiet)
    {
        silent = quiet;
        reopen = signal;
        openRequested = !silent;
        http = new HttpClient(new HttpClientHandler { UseProxy = false, AllowAutoRedirect = false, UseCookies = false });
        http.BaseAddress = new Uri(Address);
        http.Timeout = TimeSpan.FromSeconds(2);
        http.MaxResponseContentBufferSize = 4096;

        menu = new ContextMenuStrip();
        menu.Items.Add("Abrir painel", null, delegate { openRequested = true; });
        menu.Items.Add("Encerrar aplicativo", null, delegate { quitRequested = true; });
        artwork = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        icon = new NotifyIcon { Icon = artwork, Text = Title + " · Iniciando", ContextMenuStrip = menu };
        icon.DoubleClick += delegate { openRequested = true; };
        timer = new System.Windows.Forms.Timer { Interval = 250 };
        timer.Tick += Tick;

        node = StartServer();
        icon.Visible = !silent;
        timer.Start();
    }

    private Process StartServer()
    {
        string dir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
        string runtime = Path.Combine(dir, "runtime", "node.exe");
        string local = silent ? Environment.GetEnvironmentVariable("LOCALAPPDATA")
                              : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (String.IsNullOrEmpty(local) || !Path.IsPathRooted(local) ||
            !File.Exists(runtime) || !File.Exists(Path.Combine(dir, "server.js")))
            throw new InvalidOperationException();
        var start = new ProcessStartInfo(runtime, "server.js") {
            WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true
        };
        // Não herdar NODE_OPTIONS, NODE_PATH, credenciais ou opções de outro servidor.
        var env = start.EnvironmentVariables;
        env.Clear();
        foreach (string key in new[] { "SystemRoot", "WINDIR", "TEMP", "TMP", "USERPROFILE", "USERNAME",
                                      "APPDATA", "COMSPEC", "PATHEXT", "ProgramData", "ProgramFiles" })
        {
            string value = Environment.GetEnvironmentVariable(key);
            if (!String.IsNullOrEmpty(value)) env[key] = value;
        }
        env["LOCALAPPDATA"] = local;
        env["PATH"] = Environment.SystemDirectory + ";" + Environment.GetFolderPath(Environment.SpecialFolder.Windows);
        env["CUPOM_DATA_DIR"] = Path.Combine(local, "CupomAutomatico", "data");
        env["CUPOM_INSTANCE"] = instance;
        env["PORTA"] = "3334";
        env["ABRIR_NAVEGADOR"] = "0";
        return Process.Start(start);
    }

    private async System.Threading.Tasks.Task<bool> IsOurServer()
    {
        try
        {
            string json = await http.GetStringAsync("api/health");
            var parser = new JavaScriptSerializer { MaxJsonLength = 4096, RecursionLimit = 4 };
            var health = parser.Deserialize<Dictionary<string, string>>(json);
            return health != null && health.ContainsKey("app") && health["app"] == "cupom-automatico"
                && health.ContainsKey("instance") && health["instance"] == instance && !node.HasExited;
        }
        catch (Exception) { return false; }
    }

    private void Finish(int code, string warning)
    {
        timer.Stop();
        result = code;
        icon.Visible = false;
        if (!silent && warning != null) Notify(warning);
        ExitThread();
    }

    private async void Tick(object sender, EventArgs args)
    {
        if (busy) return;
        busy = true;
        try
        {
            if (node.HasExited)
            {
                // O painel pode pedir encerramento antes da primeira consulta do ícone.
                if (node.ExitCode == 0)
                    Finish(0, null);
                else if (!ready)
                    Finish(2, "Falha ao iniciar. Verifique se a porta 3334 está livre e se a pasta de dados permite leitura e gravação.");
                else
                    Finish(3, "O servidor parou inesperadamente. Abra o aplicativo novamente.");
                return;
            }
            if (stopping)
            {
                if (elapsed.Elapsed.TotalSeconds < 10) return;
                stopping = false;
                if (!silent) Notify("O encerramento ainda não foi concluído. Tente novamente pelo painel.");
                return;
            }
            if (reopen.WaitOne(0)) openRequested = true;
            if (ready && !openRequested && !quitRequested) return;

            // A porta pode estar em uso por outro programa, até mesmo pela versão anterior.
            if (!await IsOurServer())
            {
                if (!ready && elapsed.Elapsed.TotalSeconds >= 30)
                {
                    if (!node.HasExited) node.Kill();
                    Finish(2, "O servidor não confirmou o início. Verifique a porta 3334 e a instalação.");
                }
                else if (ready)
                {
                    quitRequested = openRequested = false;
                    if (!silent && !node.HasExited) Notify("O servidor local não respondeu. Aguarde um instante e tente novamente.");
                }
                return;
            }
            ready = true;
            icon.Text = Title;
            if (quitRequested)
            {
                quitRequested = openRequested = false;
                using (var content = new StringContent("{}", Encoding.UTF8, "application/json"))
                using (var response = await http.PostAsync("api/shutdown", content))
                {
                    response.EnsureSuccessStatusCode();
                    stopping = true;
                    elapsed.Restart();
                }
            }
            else if (openRequested)
            {
                openRequested = false;
                if (!silent) Process.Start(new ProcessStartInfo(Address) { UseShellExecute = true });
            }
        }
        catch (Exception)
        {
            if (!silent && !node.HasExited) Notify("Não foi possível concluir a ação. Acesse o painel pelo endereço " + Address);
        }
        finally { busy = false; }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            timer.Dispose();
            icon.Dispose();
            artwork.Dispose();
            menu.Dispose();
            node.Dispose();
            http.Dispose();
        }
        base.Dispose(disposing);
    }
}
