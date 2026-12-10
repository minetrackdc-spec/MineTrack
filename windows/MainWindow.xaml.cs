using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace MineTrack;

// Fenetre native Windows qui affiche l'application web de production dans WebView2
// (moteur Edge integre a Windows), comme l'app iOS le fait avec WKWebView.
public partial class MainWindow : Window
{
    private const string Host = "project-encua.vercel.app";
    private static readonly Uri Home = new($"https://{Host}/");
    // La connexion Google doit rester dans la fenetre pour que le cookie revienne a MineTrack.
    private static readonly HashSet<string> SignInHosts = new(StringComparer.OrdinalIgnoreCase) { "accounts.google.com" };

    public MainWindow()
    {
        InitializeComponent();
        // Taille de depart adaptee a l'ecran (unites WPF = pixels CSS de la page, meme a 125-150 %).
        var area = SystemParameters.WorkArea;
        Width = Math.Max(MinWidth, Math.Min(1280, area.Width * 0.92));
        Height = Math.Max(MinHeight, Math.Min(820, area.Height * 0.92));
        Loaded += async (_, _) => await StartAsync();
    }

    private static bool IsAppUrl(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) && u.Scheme == Uri.UriSchemeHttps
        && (u.Host.Equals(Host, StringComparison.OrdinalIgnoreCase) || SignInHosts.Contains(u.Host));

    private static bool IsHome(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) && u.Scheme == Uri.UriSchemeHttps
        && u.Host.Equals(Host, StringComparison.OrdinalIgnoreCase);

    private static void OpenOutside(string url)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var u) && (u.Scheme == Uri.UriSchemeHttps || u.Scheme == Uri.UriSchemeMailto))
            Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true });
    }

    private async Task StartAsync()
    {
        try
        {
            CoreWebView2Environment.GetAvailableBrowserVersionString();
        }
        catch (WebView2RuntimeNotFoundException)
        {
            var install = MessageBox.Show(
                "MineTrack a besoin du composant Microsoft Edge WebView2, absent de ce PC.\nL'installer maintenant ?",
                "MineTrack", MessageBoxButton.YesNo, MessageBoxImage.Warning);
            if (install == MessageBoxResult.Yes) OpenOutside("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
            Close();
            return;
        }

        // Donnees du navigateur (session, cache, file hors ligne) dans le profil de l'utilisateur,
        // jamais a cote de l'exe (Program Files n'est pas modifiable).
        var dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MineTrack", "WebView2");
        var env = await CoreWebView2Environment.CreateAsync(null, dataDir);
        await Web.EnsureCoreWebView2Async(env);
        var core = Web.CoreWebView2;

        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        // Signature lue par la page web : barre laterale a gauche au lieu de la barre du bas.
        core.Settings.UserAgent = $"{core.Settings.UserAgent} MineTrackWindows/2.0";

        core.NavigationStarting += (_, e) =>
        {
            if (e.Uri.StartsWith("data:", StringComparison.Ordinal) || IsAppUrl(e.Uri)) return;
            e.Cancel = true;
            OpenOutside(e.Uri);
        };
        core.NewWindowRequested += (_, e) =>
        {
            e.Handled = true;
            if (IsAppUrl(e.Uri)) core.Navigate(e.Uri);
            else OpenOutside(e.Uri);
        };
        // Camera (photos de pannes, d'examens de front, de profil) pour MineTrack seulement.
        core.PermissionRequested += (_, e) =>
        {
            var allowed = IsHome(e.Uri) && e.PermissionKind is CoreWebView2PermissionKind.Camera
                or CoreWebView2PermissionKind.ClipboardRead;
            e.State = allowed ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
        };
        core.NavigationCompleted += (_, e) =>
        {
            Status.Visibility = Visibility.Collapsed;
            if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled && IsHome(core.Source))
                core.NavigateToString(OfflinePage());
        };
        core.DocumentTitleChanged += (_, _) => Title = string.IsNullOrWhiteSpace(core.DocumentTitle) ? "MineTrack" : core.DocumentTitle;

        core.Navigate(Home.AbsoluteUri);
    }

    private static string OfflinePage()
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("offline.html");
        using var reader = new StreamReader(stream!);
        return reader.ReadToEnd();
    }
}
