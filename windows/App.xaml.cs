using System.Threading;
using System.Windows;

namespace MineTrack;

public partial class App : Application
{
    // Une seule fenetre MineTrack a la fois : la session et la file hors ligne sont partagees.
    private static Mutex? _single;

    protected override void OnStartup(StartupEventArgs e)
    {
        _single = new Mutex(true, @"Local\MineTrack.Windows", out var first);
        if (!first)
        {
            MessageBox.Show("MineTrack est déjà ouvert.", "MineTrack", MessageBoxButton.OK, MessageBoxImage.Information);
            Shutdown();
            return;
        }
        base.OnStartup(e);
    }

    protected override void OnExit(ExitEventArgs e)
    {
        _single?.Dispose();
        base.OnExit(e);
    }
}
