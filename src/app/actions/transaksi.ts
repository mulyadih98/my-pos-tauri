import { apiFetch, ApiError, isNetworkError } from '@/lib/api';
import { getNetworkState } from '@/lib/network';
import { decrementLocalBarangStock, enqueuePendingTransaction } from '@/lib/offline-db';
import { getStoredUser } from '@/lib/storage';
import { generateId } from '@/lib/utils';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export type TransactionItemInput = {
  barangId: string;
  varianId: string;
  qty: number;
  hargaJual: number;
  subtotal?: number;
  konversi?: number;
  isBonus?: boolean;
  promoId?: string | null;
};

export interface TransaksiFilter {
  status?: string;
  startDate?: string;
  endDate?: string;
}

export type CreateTransaksiResult =
  | {
      success: true;
      invoice: string;
      kasirNama?: string;
      offline?: boolean;
      data: Record<string, unknown>;
      kasbonInfo?: {
        namaPelanggan?: string;
        tambahHutang?: number;
        potongKembalian?: number;
        saldoAkhir?: number;
        jatuhTempo?: string | Date | null;
      };
    }
  | { success: false; error: string };

function generateOfflineInvoice(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `INV-OFF-${stamp}-${rand}`;
}

export async function createTransaksi(payload: {
  subtotal?: number;
  diskonPersen?: number;
  diskonNominal?: number;
  total: number;
  metodePembayaran?: string;
  referensiPembayaran?: string;
  bayar: number;
  kembali?: number;
  catatan?: string;
  items: TransactionItemInput[];
  memberId?: string;
  kasbonId?: string;
  kasbonNamaPelanggan?: string;
  kasbonTelepon?: string;
  kasbonJatuhTempo?: string | null;
  potongKembalian?: number;
  potongKembalianKasbonId?: string;
  potongKembalianJumlah?: number;
}): Promise<CreateTransaksiResult> {
  const clientTxId = generateId();
  const now = new Date();
  const createdAt = now.toISOString();
  const storedUser = getStoredUser();
  const fallbackKasir = storedUser?.nama || storedUser?.username || 'Kasir';

  const isKasbonTx =
    payload.metodePembayaran === 'HUTANG' ||
    payload.bayar < payload.total ||
    (payload.potongKembalianJumlah ?? 0) > 0 ||
    (payload.potongKembalian ?? 0) > 0;

  const saveOffline = async (): Promise<CreateTransaksiResult> => {
    if (isKasbonTx) {
      return {
        success: false,
        error:
          'Transaksi kasbon / potong kembalian memerlukan koneksi server. Hubungkan ke server terlebih dahulu.',
      };
    }

    const offlineInvoice = generateOfflineInvoice(now);
    const queuedPayload = {
      ...payload,
      clientTxId,
      invoice: offlineInvoice,
      createdAt,
    };

    try {
      await enqueuePendingTransaction({
        clientTxId,
        invoice: offlineInvoice,
        createdAt,
        kasirNama: fallbackKasir,
        total: payload.total,
        metodePembayaran: payload.metodePembayaran || 'TUNAI',
        itemCount: payload.items.reduce((acc, it) => acc + it.qty, 0),
        payload: queuedPayload,
        status: 'PENDING',
        retryCount: 0,
        updatedAt: createdAt,
      });

      await decrementLocalBarangStock(
        payload.items.map((it) => ({
          barangId: it.barangId,
          qty: it.qty,
          konversi: it.konversi,
        }))
      ).catch(() => {});

      return {
        success: true,
        invoice: offlineInvoice,
        kasirNama: fallbackKasir,
        offline: true,
        data: queuedPayload,
      };
    } catch (dbErr) {
      return {
        success: false,
        error:
          dbErr instanceof Error
            ? `Gagal menyimpan transaksi offline: ${dbErr.message}`
            : 'Gagal menyimpan transaksi offline',
      };
    }
  };

  // Jika sudah diketahui offline, langsung simpan lokal tanpa menunggu timeout fetch
  if (!getNetworkState().isOnline) {
    return saveOffline();
  }

  try {
    const res = await apiFetch<any>('/api/v1/transaksi', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        clientTxId,
        createdAt,
      }),
    });
    notifyRefresh();
    const tambahHutangVal = Number(res.kasbonInfo?.tambahHutang ?? res.tambahHutang ?? 0);
    const potongKembalianVal = Number(res.kasbonInfo?.potongKembalian ?? res.potongKembalian ?? 0);
    const kasbonInfo =
      res.kasbonInfo ||
      (tambahHutangVal > 0 || potongKembalianVal > 0
        ? {
            namaPelanggan: payload.kasbonNamaPelanggan,
            tambahHutang: tambahHutangVal > 0 ? tambahHutangVal : undefined,
            potongKembalian: potongKembalianVal > 0 ? potongKembalianVal : undefined,
            jatuhTempo: payload.kasbonJatuhTempo ?? null,
          }
        : undefined);

    return {
      success: true,
      invoice: res.invoice || res.data?.invoice || '',
      kasirNama: res.kasirNama || fallbackKasir,
      offline: false,
      data: res.data || res,
      kasbonInfo,
    };
  } catch (err) {
    if (isNetworkError(err)) {
      return saveOffline();
    }
    if (err instanceof ApiError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan transaksi',
    };
  }
}

export async function voidTransaksi(id: string, alasan: string) {
  try {
    const data = await apiFetch(`/api/v1/transaksi/${id}/batal`, {
      method: 'POST',
      body: JSON.stringify({ alasanBatal: alasan }),
    });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal membatalkan transaksi' };
  }
}

export async function returTransaksi(
  id: string,
  payload: {
    items: Array<{ itemTransaksiId: string; qty: number }>;
    alasan: string;
    kembalikanStok: boolean;
  }
) {
  try {
    const data = await apiFetch<{
      success: boolean;
      status: string;
      total: number;
      totalRefund: number;
      potongKasbon: number;
      noRetur: string;
      retur: any;
    }>(`/api/v1/transaksi/${id}/retur`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    notifyRefresh();
    return { success: true as const, data };
  } catch (err) {
    return {
      success: false as const,
      error: err instanceof Error ? err.message : 'Gagal memproses retur barang',
    };
  }
}

export async function getTransaksi(filter?: TransaksiFilter) {
  const qs = filter?.status ? `?status=${encodeURIComponent(filter.status)}` : '';
  return apiFetch(`/api/v1/transaksi${qs}`);
}
