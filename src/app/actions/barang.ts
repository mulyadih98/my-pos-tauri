import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export interface ImportBarangItem {
  kode: string;
  nama: string;
  stok?: number;
  hargaBeli?: number;
  kategori?: string;
  supplier?: string;
  unit?: string;
  hargaRetail?: number;
  hargaMember?: number;
  konversi?: number;
}

export interface ImportBarangOptions {
  skipDuplicates?: boolean;
}

export interface ImportBarangResult {
  success: boolean;
  created: number;
  skipped: number;
  errors: string[];
}

export async function getBarangForPOS() {
  return apiFetch('/api/v1/barang');
}

export async function createBarangWithVarian(payload: Record<string, unknown>) {
  const res = await apiFetch('/api/v1/barang', { method: 'POST', body: JSON.stringify(payload) });
  notifyRefresh();
  return res;
}

export async function updateBarang(id: string, payload: Record<string, unknown>) {
  const res = await apiFetch(`/api/v1/barang/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  notifyRefresh();
  return res;
}

export async function updateBarangWithVarian(id: string, payload: Record<string, unknown>) {
  const res = await apiFetch(`/api/v1/barang/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  notifyRefresh();
  return res;
}

export async function deleteBarang(id: string) {
  await apiFetch(`/api/v1/barang/${id}`, { method: 'DELETE' });
  notifyRefresh();
}

export async function revalidateBarangPages() {
  notifyRefresh();
}

export async function importBarangBatch(
  items: ImportBarangItem[],
  _options?: ImportBarangOptions
): Promise<ImportBarangResult> {
  let created = 0;
  let skipped = 0;
  const errors: string[] = [];
  for (const item of items) {
    try {
      await apiFetch('/api/v1/barang', {
        method: 'POST',
        body: JSON.stringify({
          kode: item.kode,
          nama: item.nama,
          stok: item.stok ?? 0,
          hargaBeli: item.hargaBeli ?? 0,
        }),
      });
      created++;
    } catch (err) {
      skipped++;
      errors.push(`${item.kode}: ${err instanceof Error ? err.message : 'error'}`);
    }
  }
  notifyRefresh();
  return { success: true, created, skipped, errors };
}
