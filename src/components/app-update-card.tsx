import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  canInstallAndroidPackages,
  checkForAppUpdate,
  getCurrentAppVersion,
  isAndroidUpdaterAvailable,
  isDesktopTauriAvailable,
  openAndroidInstallSettings,
  openExternalUrl,
  startAndroidApkUpdate,
  startDesktopUpdate,
  subscribeUpdateProgress,
  type UpdateCheckResult,
  type UpdateProgressEvent,
} from '@/lib/app-updater';

function formatBytes(bytes: number | null) {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function AppUpdateCard() {
  const isAndroid = isAndroidUpdaterAvailable();
  const isDesktopTauri = isDesktopTauriAvailable();
  const [currentVersion] = useState(() => getCurrentAppVersion());
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [error, setError] = useState('');
  const [canInstall, setCanInstall] = useState(() => canInstallAndroidPackages());
  const [progress, setProgress] = useState<UpdateProgressEvent | null>(null);

  useEffect(() => {
    const unsub = subscribeUpdateProgress((ev) => {
      setProgress(ev);
      if (ev.status === 'installing') {
        toast.success(
          isAndroid
            ? 'Download selesai. Membuka dialog update Android...'
            : 'Download selesai. Menjalankan installer...'
        );
      } else if (ev.status === 'error') {
        toast.error(ev.error || 'Gagal mengunduh update.');
      }
    });

    const handleFocus = () => {
      setCanInstall(canInstallAndroidPackages());
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    return () => {
      unsub();
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, []);

  const handleCheck = async () => {
    setChecking(true);
    setError('');
    try {
      const res = await checkForAppUpdate();
      setResult(res);
      setCanInstall(canInstallAndroidPackages());
      if (res.hasUpdate) {
        toast.info(`Versi baru v${res.latestVersion} tersedia!`);
      } else {
        toast.success(`Aplikasi sudah menggunakan versi terbaru (v${res.currentVersion}).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memeriksa update.';
      setError(msg);
      toast.error(msg);
    } finally {
      setChecking(false);
    }
  };

  const handleDownloadAndInstall = () => {
    if (!result?.apkUrl) {
      toast.error('File APK tidak ditemukan pada rilis ini.');
      return;
    }

    if (!canInstallAndroidPackages()) {
      setCanInstall(false);
      openAndroidInstallSettings();
      toast.info('Aktifkan "Izinkan dari sumber ini", lalu kembali dan klik Update lagi.');
      return;
    }

    const res = startAndroidApkUpdate(result.apkUrl, result.latestVersion);
    if (!res.success) {
      if (res.needsPermission) {
        setCanInstall(false);
        openAndroidInstallSettings();
      }
      toast.error(res.error || 'Gagal memulai update.');
    }
  };

  const handleDesktopDownloadAndInstall = async () => {
    if (!result?.desktopUrl || !result?.desktopFileName) {
      toast.error('File installer desktop tidak ditemukan pada rilis ini.');
      return;
    }

    const res = await startDesktopUpdate(result.desktopUrl, result.desktopFileName);
    if (!res.success) {
      toast.error(res.error || 'Gagal memulai update desktop.');
    }
  };

  const handleOpenReleasePage = async () => {
    if (!result?.releaseUrl) return;
    await openExternalUrl(result.releaseUrl);
  };

  const isDownloading = progress?.status === 'downloading';
  const assetSize = isAndroid ? result?.apkSize ?? null : result?.desktopSize ?? null;

  return (
    <Card className="border-dashed">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Smartphone className="size-4 text-primary" />
              Pembaruan Aplikasi
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Cek & pasang versi terbaru langsung dari dalam aplikasi (GitHub Releases).
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs">
              v{currentVersion}
            </Badge>
            <Badge variant="secondary" className="text-[11px]">
              {isAndroid ? 'Android APK' : isDesktopTauri ? 'Desktop App' : 'Web'}
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleCheck()}
            disabled={checking || isDownloading}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Memeriksa...' : 'Cek Update'}
          </Button>

          {result && !result.hasUpdate && (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="size-4" />
              Sudah versi terbaru (v{result.latestVersion})
            </span>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}

        {result?.hasUpdate && (
          <div className="rounded-xl border bg-muted/30 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold">
                  Versi Baru Tersedia: v{result.latestVersion}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {result.releaseName}
                  {assetSize ? ` · ${formatBytes(assetSize)}` : ''}
                </div>
              </div>
              <Badge className="text-[11px]">Update Tersedia</Badge>
            </div>

            {result.changelog && (
              <div className="max-h-32 overflow-y-auto rounded-lg border bg-background p-2.5 text-xs whitespace-pre-wrap text-muted-foreground">
                {result.changelog}
              </div>
            )}

            {isAndroid && !canInstall && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="size-4 shrink-0" />
                  Android memerlukan izin &ldquo;Install aplikasi tidak dikenal&rdquo; untuk update langsung.
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openAndroidInstallSettings()}
                  className="shrink-0 h-8 text-xs"
                >
                  Buka Pengaturan Izin
                </Button>
              </div>
            )}

            {progress && (progress.status === 'downloading' || progress.status === 'installing') && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">
                    {progress.status === 'installing'
                      ? isAndroid
                        ? 'Membuka installer Android...'
                        : 'Menjalankan installer...'
                      : progress.percent >= 0
                        ? `Mengunduh ${isAndroid ? 'APK' : 'installer'} (${progress.percent}%)`
                        : `Mengunduh ${isAndroid ? 'APK' : 'installer'}...`}
                  </span>
                  {progress.totalBytes > 0 && (
                    <span className="text-muted-foreground font-mono text-[11px]">
                      {formatBytes(progress.downloadedBytes)} / {formatBytes(progress.totalBytes)}
                    </span>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary transition-all duration-200"
                    style={{ width: `${Math.max(5, progress.percent >= 0 ? progress.percent : 30)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {isAndroid ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleDownloadAndInstall}
                  disabled={isDownloading || !result.apkUrl}
                >
                  <Download className="mr-1.5 size-3.5" />
                  {isDownloading ? 'Mengunduh...' : 'Download & Update Sekarang'}
                </Button>
              ) : isDesktopTauri ? (
                <>
                  {result.desktopUrl && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleDesktopDownloadAndInstall()}
                      disabled={isDownloading}
                    >
                      <Download className="mr-1.5 size-3.5" />
                      {isDownloading ? 'Mengunduh...' : 'Download & Update Sekarang'}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant={result.desktopUrl ? 'outline' : 'default'}
                    onClick={() => void handleOpenReleasePage()}
                    disabled={isDownloading}
                  >
                    <ExternalLink className="mr-1.5 size-3.5" />
                    Buka Halaman Rilis
                  </Button>
                </>
              ) : (
                <Button type="button" size="sm" asChild>
                  <a href={result.releaseUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="mr-1.5 size-3.5" />
                    Buka Halaman Rilis
                  </a>
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
