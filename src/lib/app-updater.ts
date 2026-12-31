declare const __APP_VERSION__: string | undefined;

const GITHUB_REPO = 'mulyadih98/my-pos-releases.';
const RELEASES_LATEST_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

interface AndroidUpdaterBridge {
  isAvailable(): boolean;
  getAppVersion(): string;
  canInstallPackages(): boolean;
  openInstallPermissionSettings(): boolean;
  downloadAndInstall(apkUrl: string, versionTag: string): string;
}

export interface UpdateProgressEvent {
  status: 'downloading' | 'installing' | 'error';
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  error?: string;
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  changelog: string;
  publishedAt: string | null;
  apkUrl: string | null;
  apkSize: number | null;
  desktopUrl: string | null;
  desktopFileName: string | null;
  desktopSize: number | null;
  releaseUrl: string;
}

type TauriInvokeFn = <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

function getTauriInvoke(): TauriInvokeFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  if (typeof w.__TAURI__?.core?.invoke === 'function') {
    return w.__TAURI__.core.invoke.bind(w.__TAURI__.core);
  }
  if (typeof w.__TAURI_INTERNALS__?.invoke === 'function') {
    return w.__TAURI_INTERNALS__.invoke.bind(w.__TAURI_INTERNALS__);
  }
  return null;
}

export function isDesktopTauriAvailable(): boolean {
  return !isAndroidUpdaterAvailable() && Boolean(getTauriInvoke());
}

async function detectDesktopPlatform(): Promise<'windows' | 'linux' | 'macos' | 'unknown'> {
  const invoke = getTauriInvoke();
  if (invoke && !isAndroidUpdaterAvailable()) {
    try {
      const os = await invoke<string>('get_desktop_platform');
      if (os === 'windows' || os === 'linux' || os === 'macos') return os;
    } catch {
      // fallback to navigator
    }
  }
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('win')) return 'windows';
    if (ua.includes('mac')) return 'macos';
    if (ua.includes('linux')) return 'linux';
  }
  return 'unknown';
}

export async function openExternalUrl(url: string): Promise<boolean> {
  const invoke = getTauriInvoke();
  if (invoke && !isAndroidUpdaterAvailable()) {
    try {
      await invoke('open_external_url', { url });
      return true;
    } catch {
      // fallback
    }
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }
  return false;
}

export async function startDesktopUpdate(
  downloadUrl: string,
  fileName: string
): Promise<{ success: boolean; error?: string }> {
  const invoke = getTauriInvoke();
  if (!invoke || isAndroidUpdaterAvailable()) {
    return { success: false, error: 'Fitur update desktop hanya tersedia di aplikasi Desktop.' };
  }
  try {
    await invoke('download_and_run_desktop_update', {
      url: downloadUrl,
      fileName,
    });
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err || 'Gagal memulai update desktop.'),
    };
  }
}

function getAndroidUpdater(): AndroidUpdaterBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as any).AndroidUpdater as AndroidUpdaterBridge | undefined;
  if (bridge && typeof bridge.isAvailable === 'function' && bridge.isAvailable()) {
    return bridge;
  }
  return null;
}

export function isAndroidUpdaterAvailable(): boolean {
  return Boolean(getAndroidUpdater());
}

export function getCurrentAppVersion(): string {
  const android = getAndroidUpdater();
  if (android && typeof android.getAppVersion === 'function') {
    try {
      const v = android.getAppVersion();
      if (v) return v;
    } catch {
      // fallback
    }
  }
  return typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : '0.1.0';
}

export function canInstallAndroidPackages(): boolean {
  const android = getAndroidUpdater();
  if (!android || typeof android.canInstallPackages !== 'function') return true;
  try {
    return android.canInstallPackages();
  } catch {
    return true;
  }
}

export function openAndroidInstallSettings(): boolean {
  const android = getAndroidUpdater();
  if (!android || typeof android.openInstallPermissionSettings !== 'function') return false;
  try {
    return android.openInstallPermissionSettings();
  } catch {
    return false;
  }
}

function parseSemver(version: string): number[] {
  const clean = version.trim().replace(/^v/i, '').split('-')[0];
  return clean.split('.').map((part) => {
    const n = parseInt(part, 10);
    return Number.isNaN(n) ? 0 : n;
  });
}

/**
 * Mengembalikan 1 jika latest > current, 0 jika sama, -1 jika latest < current.
 */
export function compareSemver(current: string, latest: string): number {
  const a = parseSemver(current);
  const b = parseSemver(latest);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    if (bv > av) return 1;
    if (bv < av) return -1;
  }
  return 0;
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const currentVersion = getCurrentAppVersion();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  let res: Response;
  try {
    res = await fetch(RELEASES_LATEST_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === 'AbortError';
    throw new Error(
      isTimeout
        ? 'Koneksi ke GitHub timeout. Pastikan perangkat terhubung ke internet.'
        : 'Tidak dapat menghubungi GitHub. Pastikan perangkat terhubung ke internet.'
    );
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 404) {
    throw new Error('Belum ada rilis (GitHub Release) yang dipublikasikan.');
  }
  if (!res.ok) {
    throw new Error(`Gagal memeriksa update (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    tag_name?: string;
    name?: string;
    body?: string;
    published_at?: string;
    html_url?: string;
    assets?: Array<{
      name?: string;
      browser_download_url?: string;
      size?: number;
    }>;
  };

  const latestVersion = (data.tag_name || '').replace(/^v/i, '') || currentVersion;
  const assets = Array.isArray(data.assets) ? data.assets : [];
  const apkAsset =
    assets.find((a) => a.name?.toLowerCase() === 'my-pos-android-universal.apk') ||
    assets.find((a) => a.name?.toLowerCase().endsWith('.apk'));

  const desktopOs = await detectDesktopPlatform();
  let desktopAsset: (typeof assets)[number] | undefined;
  if (desktopOs === 'windows') {
    desktopAsset =
      assets.find((a) => a.name?.toLowerCase().endsWith('-setup.exe')) ||
      assets.find((a) => a.name?.toLowerCase().endsWith('.exe')) ||
      assets.find((a) => a.name?.toLowerCase().endsWith('.msi'));
  } else if (desktopOs === 'linux') {
    desktopAsset =
      assets.find((a) => a.name?.toLowerCase().endsWith('.deb')) ||
      assets.find((a) => a.name?.toLowerCase().endsWith('.appimage'));
  } else if (desktopOs === 'macos') {
    desktopAsset = assets.find((a) => a.name?.toLowerCase().endsWith('.dmg'));
  }

  return {
    hasUpdate: compareSemver(currentVersion, latestVersion) > 0,
    currentVersion,
    latestVersion,
    releaseName: data.name || `v${latestVersion}`,
    changelog: data.body || '',
    publishedAt: data.published_at || null,
    apkUrl: apkAsset?.browser_download_url || null,
    apkSize: typeof apkAsset?.size === 'number' ? apkAsset.size : null,
    desktopUrl: desktopAsset?.browser_download_url || null,
    desktopFileName: desktopAsset?.name || null,
    desktopSize: typeof desktopAsset?.size === 'number' ? desktopAsset.size : null,
    releaseUrl: data.html_url || `https://github.com/${GITHUB_REPO}/releases`,
  };
}

export function startAndroidApkUpdate(
  apkUrl: string,
  versionTag: string
): { success: boolean; needsPermission?: boolean; error?: string } {
  const android = getAndroidUpdater();
  if (!android) {
    return { success: false, error: 'Fitur install langsung hanya tersedia di aplikasi Android.' };
  }
  try {
    const raw = android.downloadAndInstall(apkUrl, versionTag);
    return JSON.parse(raw);
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Gagal memulai update Android.',
    };
  }
}

export function subscribeUpdateProgress(
  listener: (event: UpdateProgressEvent) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<UpdateProgressEvent>).detail;
    if (detail) listener(detail);
  };
  window.addEventListener('mypos:update-progress', handler);
  return () => window.removeEventListener('mypos:update-progress', handler);
}
