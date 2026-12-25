import { apiFetch } from '@/lib/api';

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
      data: Record<string, unknown>;
    }
  | { success: false; error: string };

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
  try {
    const res = await apiFetch<any>('/api/v1/transaksi', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    notifyRefresh();
    return {
      success: true,
      invoice: res.invoice || res.data?.invoice || '',
      kasirNama: res.kasirNama || '',
      data: res.data || res,
    };
  } catch (err) {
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

export async function getTransaksi(filter?: TransaksiFilter) {
  const qs = filter?.status ? `?status=${encodeURIComponent(filter.status)}` : '';
  return apiFetch(`/api/v1/transaksi${qs}`);
}
