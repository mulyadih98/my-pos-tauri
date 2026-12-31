import { StoreSettings, DEFAULT_STORE_SETTINGS } from "@/types/pengaturan";
import { PrintableReceiptData, printReceiptViaIframe } from "./thermal-printer";

// Known Bluetooth Thermal Printer Service & Characteristic UUIDs
const PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
];

let connectedBluetoothDevice: any = null;
let writeCharacteristic: any = null;

// --- Native Android Bluetooth Classic Bridge (Tauri APK) ---
const SAVED_ANDROID_PRINTER_KEY = "mypos_android_bt_printer";

interface SavedAndroidPrinter {
  name: string;
  address: string;
}

interface AndroidPrinterNative {
  isAvailable(): boolean;
  isConnected(): boolean;
  getConnectedName(): string;
  getConnectedAddress(): string;
  pickAndConnect(callbackId: string): void;
  connectAddress(callbackId: string, address: string): void;
  disconnect(): void;
  printBase64(callbackId: string, b64: string, fallbackAddress: string): void;
}

function getAndroidBridge(): AndroidPrinterNative | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as any).AndroidPrinter as AndroidPrinterNative | undefined;
  if (bridge && typeof bridge.isAvailable === "function" && bridge.isAvailable()) {
    return bridge;
  }
  return null;
}

function getSavedAndroidPrinter(): SavedAndroidPrinter | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(SAVED_ANDROID_PRINTER_KEY);
    return raw ? (JSON.parse(raw) as SavedAndroidPrinter) : null;
  } catch {
    return null;
  }
}

function saveAndroidPrinter(printer: SavedAndroidPrinter | null) {
  if (typeof localStorage === "undefined") return;
  if (printer) {
    localStorage.setItem(SAVED_ANDROID_PRINTER_KEY, JSON.stringify(printer));
  } else {
    localStorage.removeItem(SAVED_ANDROID_PRINTER_KEY);
  }
}

const pendingAndroidCallbacks = new Map<string, (res: any) => void>();

if (typeof window !== "undefined") {
  (window as any).__resolveAndroidPrinter = (callbackId: string, jsonStr: string) => {
    const resolver = pendingAndroidCallbacks.get(callbackId);
    if (!resolver) return;
    pendingAndroidCallbacks.delete(callbackId);
    try {
      resolver(JSON.parse(jsonStr));
    } catch {
      resolver({ success: false, error: "Invalid response from Android printer bridge." });
    }
  };
}

function callAndroidBridge(invoke: (callbackId: string) => void): Promise<any> {
  return new Promise((resolve) => {
    const id = "bt_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    pendingAndroidCallbacks.set(id, resolve);
    try {
      invoke(id);
    } catch (err: any) {
      pendingAndroidCallbacks.delete(id);
      resolve({ success: false, error: err?.message || "Bridge error" });
    }
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function getTauriInvoke(): (<T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>) | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  if (typeof w.__TAURI__?.core?.invoke === "function") {
    return w.__TAURI__.core.invoke.bind(w.__TAURI__.core);
  }
  if (typeof w.__TAURI_INTERNALS__?.invoke === "function") {
    return w.__TAURI_INTERNALS__.invoke.bind(w.__TAURI_INTERNALS__);
  }
  return null;
}

export function isDesktopDirectPrintSupported(): boolean {
  return !getAndroidBridge() && Boolean(getTauriInvoke());
}

export async function listDesktopPrinters(): Promise<string[]> {
  const invoke = getTauriInvoke();
  if (!invoke || getAndroidBridge()) return [];
  try {
    const res = await invoke<string[]>("list_desktop_printers");
    return Array.isArray(res) ? res : [];
  } catch {
    return [];
  }
}

async function printRawToDesktopPrinter(printerName: string, bytes: Uint8Array): Promise<void> {
  const invoke = getTauriInvoke();
  if (!invoke || getAndroidBridge()) {
    throw new Error("Direct print desktop hanya tersedia di aplikasi Desktop.");
  }
  await invoke("print_raw_desktop", {
    printerName,
    data: Array.from(bytes),
  });
}

export function isBluetoothSupported(): boolean {
  if (getAndroidBridge()) return true;
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

export function isDirectPrinterConnected(): boolean {
  const android = getAndroidBridge();
  if (android) {
    return Boolean(android.isConnected() || getSavedAndroidPrinter()?.address);
  }
  return Boolean(connectedBluetoothDevice && connectedBluetoothDevice.gatt?.connected && writeCharacteristic);
}

export function getConnectedPrinterName(): string | null {
  const android = getAndroidBridge();
  if (android) {
    const liveName = android.getConnectedName();
    if (liveName) return liveName;
    const saved = getSavedAndroidPrinter();
    if (saved) return `${saved.name} (Auto-Reconnect)`;
    return null;
  }
  if (isDirectPrinterConnected()) {
    return connectedBluetoothDevice?.name || "Printer Bluetooth";
  }
  return null;
}

/**
 * Hubungkan aplikasi ke printer Bluetooth Direct (Native Android SPP atau Web Bluetooth)
 */
export async function connectDirectPrinter(): Promise<{ success: boolean; name?: string; error?: string }> {
  const android = getAndroidBridge();
  if (android) {
    const res = await callAndroidBridge((id) => android.pickAndConnect(id));
    if (res?.success && res.address) {
      saveAndroidPrinter({ name: res.name || "Printer Bluetooth", address: res.address });
      return { success: true, name: res.name || "Printer Bluetooth" };
    }
    return { success: false, error: res?.error || "Gagal menghubungkan printer Bluetooth Android." };
  }

  if (!isBluetoothSupported()) {
    return {
      success: false,
      error: "Browser ini tidak mendukung Web Bluetooth (disarankan Google Chrome atau Microsoft Edge).",
    };
  }

  try {
    const nav = navigator as any;
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: PRINTER_SERVICES,
    });

    if (!device) {
      return { success: false, error: "Pencarian printer dibatalkan." };
    }

    const server = await device.gatt.connect();

    // Cari service dan characteristic yang memiliki akses write
    let characteristicFound: any = null;

    for (const serviceUuid of PRINTER_SERVICES) {
      try {
        const service = await server.getPrimaryService(serviceUuid);
        const characteristics = await service.getCharacteristics();
        for (const char of characteristics) {
          if (char.properties.write || char.properties.writeWithoutResponse) {
            characteristicFound = char;
            break;
          }
        }
        if (characteristicFound) break;
      } catch (e) {
        // Lanjut cari di service berikutnya
      }
    }

    if (!characteristicFound) {
      // Coba iterasi semua service bawaan
      const services = await server.getPrimaryServices();
      for (const service of services) {
        try {
          const chars = await service.getCharacteristics();
          for (const char of chars) {
            if (char.properties.write || char.properties.writeWithoutResponse) {
              characteristicFound = char;
              break;
            }
          }
          if (characteristicFound) break;
        } catch (e) {}
      }
    }

    if (!characteristicFound) {
      device.gatt.disconnect();
      return {
        success: false,
        error: "Gagal menemukan kanal cetak data pada printer Bluetooth ini.",
      };
    }

    connectedBluetoothDevice = device;
    writeCharacteristic = characteristicFound;

    device.addEventListener("gattserverdisconnected", () => {
      connectedBluetoothDevice = null;
      writeCharacteristic = null;
    });

    return {
      success: true,
      name: device.name || "Printer Bluetooth",
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || "Gagal menghubungkan printer Bluetooth.",
    };
  }
}

export async function disconnectDirectPrinter(): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    android.disconnect();
    saveAndroidPrinter(null);
    return;
  }
  if (connectedBluetoothDevice && connectedBluetoothDevice.gatt?.connected) {
    try {
      connectedBluetoothDevice.gatt.disconnect();
    } catch (e) {}
  }
  connectedBluetoothDevice = null;
  writeCharacteristic = null;
}

/**
 * Format baris teks rata kiri-kanan untuk ESC/POS
 */
function formatTwoColumns(left: string, right: string, maxCols: number = 32): string {
  const availableSpace = maxCols - right.length;
  if (availableSpace <= 0) return `${left} ${right}\n`;

  if (left.length > availableSpace - 1) {
    left = left.substring(0, availableSpace - 1);
  }

  const spacesCount = maxCols - (left.length + right.length);
  const spaces = " ".repeat(Math.max(1, spacesCount));
  return `${left}${spaces}${right}\n`;
}

/**
 * Kirim buffer byte ke printer Bluetooth dalam potongan kecil (chunks)
 */
async function sendBytesToPrinter(bytes: Uint8Array): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    const saved = getSavedAndroidPrinter();
    const b64 = bytesToBase64(bytes);
    const res = await callAndroidBridge((id) => android.printBase64(id, b64, saved?.address || ""));
    if (!res?.success) {
      throw new Error(res?.error || "Gagal mencetak via Bluetooth Android.");
    }
    return;
  }

  if (!writeCharacteristic) {
    throw new Error("Printer tidak terhubung.");
  }

  const chunkSize = 64; // Bluetooth LE MTU safe chunk
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    if (writeCharacteristic.writeValueWithoutResponse) {
      await writeCharacteristic.writeValueWithoutResponse(chunk);
    } else {
      await writeCharacteristic.writeValue(chunk);
    }
    // Jeda kecil agar buffer hardware printer tidak overload
    await new Promise((r) => setTimeout(r, 20));
  }
}

/**
 * Buat perintah ESC/POS biner untuk struk transaksi
 */
function buildEscPosReceipt(data: PrintableReceiptData, settings: StoreSettings): Uint8Array {
  const receiptFont = settings.receiptFontSize || "md";
  const maxCols =
    receiptFont === "sm"
      ? settings.ukuranKertas === "80mm"
        ? 64
        : settings.ukuranKertas === "75mm"
        ? 54
        : 42
      : settings.ukuranKertas === "80mm"
      ? 48
      : settings.ukuranKertas === "75mm"
      ? 42
      : 32;
  const divider = "-".repeat(maxCols) + "\n";

  const encoder = new TextEncoder();
  const buffer: number[] = [];

  const addBytes = (...bytes: number[]) => buffer.push(...bytes);
  const addText = (text: string) => {
    const encoded = encoder.encode(text);
    for (const b of encoded) buffer.push(b);
  };

  // Helper mode font body sesuai pengaturan receiptFontSize & receiptFontWeight
  const isBodyBold = settings.receiptFontWeight === "bold" || receiptFont === "lg";
  const applyBodyFont = () => {
    if (receiptFont === "sm") {
      addBytes(0x1B, 0x4D, 0x01); // Font B (kecil)
      addBytes(0x1B, 0x21, 0x01); // Font B normal
      addBytes(0x1B, 0x45, isBodyBold ? 0x01 : 0x00);
    } else if (receiptFont === "lg") {
      addBytes(0x1B, 0x4D, 0x00); // Font A
      addBytes(0x1B, 0x21, 0x00); // Normal size
      addBytes(0x1B, 0x45, 0x01); // Bold on agar lebih tebal & jelas
    } else if (receiptFont === "xl") {
      addBytes(0x1B, 0x4D, 0x00); // Font A
      addBytes(0x1B, 0x21, 0x10); // Double-height (tinggi 2x)
      addBytes(0x1B, 0x45, isBodyBold ? 0x01 : 0x00);
    } else {
      addBytes(0x1B, 0x4D, 0x00); // Font A normal
      addBytes(0x1B, 0x21, 0x00);
      addBytes(0x1B, 0x45, isBodyBold ? 0x01 : 0x00);
    }
  };

  // 1. Initialize Printer: ESC @
  addBytes(0x1B, 0x40);

  // 2. Center Align: ESC a 1
  addBytes(0x1B, 0x61, 0x01);

  // 3. Nama Toko (Double Size & Bold)
  addBytes(0x1B, 0x4D, 0x00);
  addBytes(0x1B, 0x21, receiptFont === "xl" ? 0x30 : 0x20); // Double width (+ double height on xl)
  addBytes(0x1B, 0x45, 0x01); // Bold on
  addText(settings.namaToko + "\n");

  // Reset ke font body pilihan user
  applyBodyFont();

  // Alamat & Telp
  if (settings.alamat) addText(settings.alamat + "\n");
  if (settings.telepon) addText("Telp/WA: " + settings.telepon + "\n");

  // Divider
  addText(divider);

  // Jika struk Bukti Pembayaran Kasbon (Langsung)
  if (data.receiptType === "PEMBAYARAN_KASBON") {
    addBytes(0x1B, 0x61, 0x01); // Center
    addBytes(0x1B, 0x45, 0x01); // Bold on
    addText("BUKTI PEMBAYARAN KASBON\n");
    applyBodyFont();
    addText(divider);

    addBytes(0x1B, 0x61, 0x00); // Left align
    addText(`No : ${data.invoice}\n`);
    const d = typeof data.date === "string" ? new Date(data.date) : data.date;
    addText(`Tgl: ${d.toLocaleDateString("id-ID")}, ${d.toLocaleTimeString("id-ID")}\n`);
    addText(`Ksr: ${data.kasirNama || "Kasir"}\n`);
    addText(`Plg: ${data.namaPelanggan || (data.member ? data.member.nama : "Umum")}\n`);
    addText(divider);

    addText(formatTwoColumns("Saldo Awal:", `Rp ${(data.saldoHutangSebelum ?? 0).toLocaleString("id-ID")}`, maxCols));
    addBytes(0x1B, 0x45, 0x01);
    addText(formatTwoColumns("DIBAYAR:", `Rp ${data.bayar.toLocaleString("id-ID")}`, maxCols));
    applyBodyFont();
    addText(formatTwoColumns("METODE:", data.metodePembayaran || "TUNAI", maxCols));
    if (data.referensiPembayaran) {
      addText(formatTwoColumns("No. Ref:", data.referensiPembayaran, maxCols));
    }
    addText(divider);
    addBytes(0x1B, 0x45, 0x01);
    addText(formatTwoColumns("SISA SALDO:", `Rp ${(data.saldoHutangAkhir ?? 0).toLocaleString("id-ID")}`, maxCols));
    applyBodyFont();
    addText(formatTwoColumns("STATUS:", (data.saldoHutangAkhir ?? 0) === 0 ? "LUNAS" : "BELUM LUNAS", maxCols));
  } else {
    // Void Banner jika transaksi dibatalkan
    if (data.status === "BATAL") {
      addBytes(0x1B, 0x61, 0x01); // Center
      addBytes(0x1B, 0x45, 0x01); // Bold on
      addText("*** TRANSAKSI DIBATALKAN ***\n");
      if (data.alasanBatal) {
        addText(`Alasan: ${data.alasanBatal}\n`);
      }
      applyBodyFont();
      addText(divider);
    }

    // 4. Info Invoice & Tanggal (Left Align: ESC a 0)
    addBytes(0x1B, 0x61, 0x00);
    addText(`No : ${data.invoice}\n`);
    const d = typeof data.date === "string" ? new Date(data.date) : data.date;
    addText(`Tgl: ${d.toLocaleDateString("id-ID")}, ${d.toLocaleTimeString("id-ID")}\n`);
    addText(`Ksr: ${data.kasirNama || "Kasir"}\n`);
    if (data.namaPelanggan || data.member) {
      addText(`Plg: ${data.namaPelanggan || (data.member ? `${data.member.nama} (${data.member.kode})` : "Umum")}\n`);
    }

    addText(divider);

    // 5. Items
    const spacing = settings.itemLineSpacing || "normal";
    for (let idx = 0; idx < data.items.length; idx++) {
      const item = data.items[idx];
      const subtotalStr = item.isBonus
        ? "GRATIS"
        : `Rp ${(item.harga * item.qty).toLocaleString("id-ID")}`;

      addText(formatTwoColumns(item.nama, subtotalStr, maxCols));

      const detailStr = `  ${item.qty} ${item.unitName} x Rp ${item.isBonus ? "0" : item.harga.toLocaleString("id-ID")}`;
      addText(detailStr + "\n");

      if (item.isBonus && item.bonusLabel) {
        addText(`  (${item.bonusLabel})\n`);
      }

      // Jarak antar item belanja sesuai pengaturan
      if (idx < data.items.length - 1) {
        if (spacing === "loose") {
          addText("  . . . . . . . . . . . . . . . \n");
        } else if (spacing === "normal") {
          addText("\n");
        }
      }
    }

    addText(divider);

    // 6. Totals
    if (data.diskonNominal && data.diskonNominal > 0) {
      const subtotalVal = data.subtotal || (data.total + data.diskonNominal);
      addText(formatTwoColumns("Subtotal:", `Rp ${subtotalVal.toLocaleString("id-ID")}`, maxCols));
      const diskonLabel = data.diskonPersen ? `Diskon (${data.diskonPersen}%):` : "Diskon:";
      addText(formatTwoColumns(diskonLabel, `-Rp ${data.diskonNominal.toLocaleString("id-ID")}`, maxCols));
    }

    addBytes(0x1B, 0x45, 0x01); // Bold on
    if (receiptFont === "lg" || receiptFont === "xl") {
      addBytes(0x1B, 0x21, 0x10); // Double-height untuk TOTAL
    }
    addText(formatTwoColumns("TOTAL:", `Rp ${data.total.toLocaleString("id-ID")}`, maxCols));
    applyBodyFont();

    addText(formatTwoColumns("METODE:", data.metodePembayaran || "TUNAI", maxCols));
    if (data.referensiPembayaran) {
      addText(formatTwoColumns("No. Ref:", data.referensiPembayaran, maxCols));
    }

    if (data.metodePembayaran === "HUTANG") {
      addText(formatTwoColumns("DP DIBAYAR:", `Rp ${data.bayar.toLocaleString("id-ID")}`, maxCols));
      addBytes(0x1B, 0x45, 0x01);
      addText(formatTwoColumns("TAMBAH HUTANG:", `+Rp ${(data.tambahHutang ?? (data.total - data.bayar)).toLocaleString("id-ID")}`, maxCols));
      if (data.saldoHutangAkhir !== undefined) {
        addText(formatTwoColumns("TOTAL SALDO:", `Rp ${data.saldoHutangAkhir.toLocaleString("id-ID")}`, maxCols));
      }
      applyBodyFont();
      if (data.jatuhTempo) {
        const jt = typeof data.jatuhTempo === "string" ? data.jatuhTempo : new Date(data.jatuhTempo).toLocaleDateString("id-ID");
        addText(formatTwoColumns("Jatuh Tempo:", jt, maxCols));
      }
      addText("\n");
      addBytes(0x1B, 0x61, 0x01);
      addText("Tanda Tangan Pelanggan,\n\n\n");
      addText(`( ${data.namaPelanggan || (data.member ? data.member.nama : "....................")} )\n`);
      addBytes(0x1B, 0x61, 0x00);
    } else if (data.potongKembalian && data.potongKembalian > 0) {
      addText(formatTwoColumns("TUNAI:", `Rp ${data.bayar.toLocaleString("id-ID")}`, maxCols));
      addText(formatTwoColumns("KEMBALI KOTOR:", `Rp ${(data.bayar - data.total).toLocaleString("id-ID")}`, maxCols));
      addText(formatTwoColumns("POTONG KASBON:", `-Rp ${data.potongKembalian.toLocaleString("id-ID")}`, maxCols));
      addBytes(0x1B, 0x45, 0x01);
      addText(formatTwoColumns("KEMBALI BERSIH:", `Rp ${data.kembali.toLocaleString("id-ID")}`, maxCols));
      if (data.saldoHutangAkhir !== undefined) {
        addText(formatTwoColumns("SISA SALDO:", `Rp ${data.saldoHutangAkhir.toLocaleString("id-ID")}`, maxCols));
      }
      applyBodyFont();
    } else if (data.metodePembayaran === "TUNAI" || !data.metodePembayaran) {
      addText(formatTwoColumns("TUNAI:", `Rp ${data.bayar.toLocaleString("id-ID")}`, maxCols));
      addBytes(0x1B, 0x45, 0x01); // Bold on
      addText(formatTwoColumns("KEMBALI:", `Rp ${data.kembali.toLocaleString("id-ID")}`, maxCols));
      applyBodyFont();
    } else {
      addText(formatTwoColumns("STATUS:", "LUNAS", maxCols));
    }
  }

  addText(divider);

  // 7. Footer (Center Align)
  addBytes(0x1B, 0x61, 0x01);
  if (settings.footerPesan) {
    addText(settings.footerPesan + "\n");
  } else {
    addText("Terima Kasih Atas Kunjungan Anda\n");
  }

  // 8. Feed and Paper Cut: Feed 4 lines
  addBytes(0x1B, 0x64, 0x04);
  // GS V 66 0 (Partial Cut)
  addBytes(0x1D, 0x56, 0x42, 0x00);

  return new Uint8Array(buffer);
}

/**
 * Tes Cetak ke Printer Direct
 */
export async function testDirectPrinter(settings: StoreSettings): Promise<{ success: boolean; error?: string }> {
  if (!isDirectPrinterConnected()) {
    return { success: false, error: "Printer direct belum terhubung." };
  }

  try {
    const testData: PrintableReceiptData = {
      invoice: "TEST-" + Math.random().toString(36).substring(2, 6).toUpperCase(),
      total: 10000,
      bayar: 10000,
      kembali: 0,
      date: new Date(),
      items: [
        { nama: "Test Item 1", unitName: "Pcs", qty: 1, harga: 10000 },
      ],
    };

    const bytes = buildEscPosReceipt(testData, settings);
    await sendBytesToPrinter(bytes);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || "Gagal tes print ke printer." };
  }
}

/**
 * Cetak Struk menggunakan Direct ESC/POS
 */
export async function printReceiptDirect(
  data: PrintableReceiptData,
  settings: StoreSettings
): Promise<{ success: boolean; error?: string }> {
  if (!isDirectPrinterConnected()) {
    return { success: false, error: "Printer direct belum terhubung." };
  }

  try {
    const bytes = buildEscPosReceipt(data, settings);
    await sendBytesToPrinter(bytes);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || "Gagal mengirim data cetak direct." };
  }
}

/**
 * PENCETAK PINTAR (SMART PRINT):
 * 1. Prioritas 1: Cetak via Direct ESC/POS (Bluetooth) jika terhubung.
 * 2. Prioritas 2 (Fallback): Cetak via Clean Isolated Iframe (Driver Windows).
 * Otomatis berjalan mulus tanpa membuat kasir bingung!
 */
export async function smartPrintReceipt(
  data: PrintableReceiptData,
  settings: StoreSettings
): Promise<{ method: "direct" | "iframe"; success: boolean; error?: string }> {
  // 1. Coba Prioritas 1: Direct Printer Bluetooth (Android / Web Bluetooth)
  if (isDirectPrinterConnected()) {
    try {
      const res = await printReceiptDirect(data, settings);
      if (res.success) {
        return { method: "direct", success: true };
      }
    } catch (e) {
      console.warn("Direct print gagal, beralih ke fallback driver...", e);
    }
  }

  // 2. Prioritas 1B (Desktop PC): Direct Raw ESC/POS ke Printer Windows/Linux (tanpa dialog Windows Print)
  const desktopPrinter = settings.desktopPrinterName?.trim();
  if (isDesktopDirectPrintSupported() && desktopPrinter) {
    try {
      const bytes = buildEscPosReceipt(data, settings);
      await printRawToDesktopPrinter(desktopPrinter, bytes);
      return { method: "direct", success: true };
    } catch (e) {
      console.warn("Direct print desktop gagal, beralih ke dialog Windows Print...", e);
    }
  }

  // 3. Prioritas 2: Fallback ke Isolated Iframe (Dialog Driver Windows / Android PrintManager)
  try {
    await printReceiptViaIframe(data, settings);
    return { method: "iframe", success: true };
  } catch (e: any) {
    return { method: "iframe", success: false, error: e.message || "Gagal mencetak struk." };
  }
}
