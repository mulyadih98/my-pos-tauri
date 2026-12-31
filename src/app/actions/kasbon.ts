import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export interface KasbonFilter {
  search?: string;
  status?: string;
}

export async function getDaftarKasbon(_filter?: KasbonFilter) {
  return apiFetch('/api/v1/kasbon');
}

export async function getKartuKasbon(kasbonId: string) {
  const list = await apiFetch<Array<{ id: string }>>('/api/v1/kasbon');
  return list.find((k) => k.id === kasbonId) || null;
}

export async function searchKasbonForPOS(query: string) {
  const list = await apiFetch<
    Array<{ id: string; namaPelanggan: string; telepon?: string | null; saldoHutang: number; memberId?: string | null }>
  >('/api/v1/kasbon');
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (k) =>
      k.namaPelanggan.toLowerCase().includes(q) ||
      (k.telepon || '').toLowerCase().includes(q)
  );
}

export async function bayarKasbonLangsung(payload: {
  kasbonId: string;
  jumlah?: number;
  jumlahBayar?: number;
  metodePembayaran?: string;
  metode?: string;
  referensi?: string;
  catatan?: string;
}) {
  try {
    const jumlah = Number(payload.jumlah ?? payload.jumlahBayar ?? 0);
    const metodePembayaran = payload.metodePembayaran || payload.metode || 'TUNAI';
    const noteParts: string[] = [];
    if (payload.referensi?.trim()) noteParts.push(`Ref: ${payload.referensi.trim()}`);
    if (payload.catatan?.trim()) noteParts.push(payload.catatan.trim());
    const catatan = noteParts.length > 0 ? noteParts.join(' | ') : undefined;

    const data = await apiFetch<any>(`/api/v1/kasbon/${payload.kasbonId}/bayar`, {
      method: 'POST',
      body: JSON.stringify({
        jumlah,
        metodePembayaran,
        catatan,
      }),
    });
    notifyRefresh();
    return { success: true as const, data };
  } catch (err) {
    return {
      success: false as const,
      error: err instanceof Error ? err.message : 'Gagal membayar kasbon',
    };
  }
}

export async function deleteKasbon(kasbonId: string) {
  try {
    await apiFetch(`/api/v1/kasbon/${kasbonId}`, { method: 'DELETE' });
    notifyRefresh();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menghapus kasbon' };
  }
}
