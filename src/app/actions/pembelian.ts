import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export interface ItemPembelianInput {
  barangId: string;
  unitId?: string;
  qty: number;
  hargaBeli: number;
  konversi?: number;
}

export interface CreatePembelianInput {
  supplierId: string;
  catatan?: string;
  items: ItemPembelianInput[];
}

export async function getPembelianList() {
  return apiFetch('/api/v1/pembelian');
}

export async function createPembelian(payload: CreatePembelianInput) {
  try {
    const data = await apiFetch('/api/v1/pembelian', { method: 'POST', body: JSON.stringify(payload) });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menyimpan pembelian' };
  }
}

export async function deletePembelian(id: string) {
  try {
    await apiFetch(`/api/v1/pembelian/${id}`, { method: 'DELETE' });
    notifyRefresh();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menghapus pembelian' };
  }
}
