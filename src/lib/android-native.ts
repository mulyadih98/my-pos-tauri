interface AndroidNativeBridge {
  isAvailable(): boolean;
  saveBase64File(filename: string, mimeType: string, b64: string): string;
  printPage(jobName: string): string;
  printHtml?(htmlContent: string, jobName: string): string;
}

function getAndroidNative(): AndroidNativeBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as any).AndroidNative as AndroidNativeBridge | undefined;
  if (bridge && typeof bridge.isAvailable === "function" && bridge.isAvailable()) {
    return bridge;
  }
  return null;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Simpan file ke folder Downloads (native Android via MediaStore) atau download browser biasa.
 */
export function saveFileBytes(
  filename: string,
  mimeType: string,
  data: Uint8Array | ArrayBuffer | string
): { success: boolean; savedAs?: string; error?: string } {
  const bytes =
    typeof data === "string"
      ? new TextEncoder().encode(data)
      : data instanceof Uint8Array
      ? data
      : new Uint8Array(data);

  const android = getAndroidNative();
  if (android) {
    try {
      const b64 = uint8ToBase64(bytes);
      const raw = android.saveBase64File(filename, mimeType, b64);
      return JSON.parse(raw);
    } catch (err: any) {
      return { success: false, error: err?.message || "Gagal menyimpan file di Android." };
    }
  }

  // Fallback browser / desktop WebView
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { success: true, savedAs: filename };
}

/**
 * Cetak halaman / Simpan PDF (Android PrintManager native di APK, atau window.print di desktop/web).
 */
export function printCurrentPage(jobName: string): { success: boolean; error?: string } {
  const android = getAndroidNative();
  if (android) {
    try {
      const raw = android.printPage(jobName);
      return JSON.parse(raw);
    } catch (err: any) {
      return { success: false, error: err?.message || "Gagal mencetak di Android." };
    }
  }

  window.print();
  return { success: true };
}

/**
 * Cetak dokumen HTML terisolasi (mis. struk thermal) lewat Android PrintManager native.
 * Mengembalikan handled: false jika bukan di APK Android (supaya lanjut fallback iframe).
 */
export function printHtmlDocument(
  htmlContent: string,
  jobName: string
): { handled: boolean; success: boolean; error?: string } {
  const android = getAndroidNative();
  if (android && typeof android.printHtml === "function") {
    try {
      const raw = android.printHtml(htmlContent, jobName);
      const parsed = JSON.parse(raw) as { success?: boolean; error?: string };
      return {
        handled: true,
        success: Boolean(parsed.success),
        error: parsed.error,
      };
    } catch (err: any) {
      return {
        handled: true,
        success: false,
        error: err?.message || "Gagal membuka dialog cetak Android.",
      };
    }
  }
  return { handled: false, success: false };
}
