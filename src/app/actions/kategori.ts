import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export async function getKategori() {
  return apiFetch<Array<{ id: string; nama: string }>>('/api/v1/kategori');
}

export async function createKategori(nama: string) {
  try {
    const data = await apiFetch('/api/v1/kategori', {
      method: 'POST',
      body: JSON.stringify({ nama }),
    });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal membuat kategori' };
  }
}

export async function updateKategori(id: string, nama: string) {
  try {
    const data = await apiFetch(`/api/v1/kategori/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ nama }),
    });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal mengubah kategori' };
  }
}

export async function deleteKategori(id: string) {
  try {
    await apiFetch(`/api/v1/kategori/${id}`, { method: 'DELETE' });
    notifyRefresh();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menghapus kategori' };
  }
}
