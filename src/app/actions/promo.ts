import { apiFetch, isNetworkError } from '@/lib/api';
import { getCatalogSnapshot, saveCatalogSnapshot } from '@/lib/offline-db';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export type PromoInput = {
  nama: string;
  tipe?: string;
  barangSyaratId: string;
  minBeliQty: number;
  barangHadiahId: string;
  hadiahQty: number;
  tanggalMulai: string | Date;
  tanggalSelesai: string | Date;
  isActive?: boolean;
};

export async function getPromos() {
  return apiFetch('/api/v1/promo');
}

export async function getActivePromos() {
  try {
    const list = await apiFetch<Array<{ id: string; isActive?: boolean }>>('/api/v1/promo');
    const active = Array.isArray(list) ? list.filter((p) => p.isActive !== false) : [];
    void saveCatalogSnapshot('catalog_promos', active).catch(() => {});
    return active;
  } catch (err) {
    if (isNetworkError(err)) {
      return getCatalogSnapshot('catalog_promos');
    }
    throw err;
  }
}

export async function createPromo(payload: PromoInput) {
  try {
    const data = await apiFetch('/api/v1/promo', { method: 'POST', body: JSON.stringify(payload) });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal membuat promo' };
  }
}

export async function updatePromo(id: string, payload: Partial<PromoInput>) {
  try {
    const data = await apiFetch(`/api/v1/promo/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal mengubah promo' };
  }
}

export async function togglePromoStatus(id: string, isActive: boolean) {
  return updatePromo(id, { isActive });
}

export async function deletePromo(id: string) {
  try {
    await apiFetch(`/api/v1/promo/${id}`, { method: 'DELETE' });
    notifyRefresh();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menghapus promo' };
  }
}
