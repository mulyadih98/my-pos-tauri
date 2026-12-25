import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export interface OperasionalFilter {
  startDate?: string;
  endDate?: string;
  kategori?: string;
}

export async function getBiayaOperasional(_filter?: OperasionalFilter) {
  return apiFetch('/api/v1/operasional');
}

export async function createBiayaOperasional(payload: {
  tanggal?: string | Date;
  kategori: string;
  nama: string;
  jumlah: number;
  metode?: string;
  catatan?: string;
}) {
  try {
    const data = await apiFetch('/api/v1/operasional', { method: 'POST', body: JSON.stringify(payload) });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal mencatat biaya operasional' };
  }
}

export async function updateBiayaOperasional(id: string, payload: Record<string, unknown>) {
  try {
    const data = await apiFetch(`/api/v1/operasional/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal mengubah biaya operasional' };
  }
}

export async function deleteBiayaOperasional(id: string) {
  try {
    await apiFetch(`/api/v1/operasional/${id}`, { method: 'DELETE' });
    notifyRefresh();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menghapus biaya operasional' };
  }
}
