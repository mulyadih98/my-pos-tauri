import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export interface ItemStokOpnameInput {
  barangId: string;
  stokFisik: number;
  alasan: string;
  catatan?: string;
}

export interface CreateStokOpnameInput {
  keterangan?: string;
  items: ItemStokOpnameInput[];
}

export async function getStokOpnameList() {
  return apiFetch('/api/v1/stok-opname');
}

export async function createStokOpname(payload: CreateStokOpnameInput) {
  try {
    const data = await apiFetch('/api/v1/stok-opname', { method: 'POST', body: JSON.stringify(payload) });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menyimpan stok opname' };
  }
}

export async function deleteStokOpname(id: string) {
  try {
    await apiFetch(`/api/v1/stok-opname/${id}`, { method: 'DELETE' });
    notifyRefresh();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menghapus stok opname' };
  }
}
