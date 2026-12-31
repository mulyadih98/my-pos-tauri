import { apiFetch, isNetworkError } from '@/lib/api';
import { getCatalogSnapshot, saveCatalogSnapshot } from '@/lib/offline-db';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export interface ImportBarangItem {
  kode: string;
  nama: string;
  stok?: number;
  hargaBeli?: number;
  kategori?: string;
  supplier?: string;
  satuan?: string;
  unit?: string;
  hargaRetail?: number;
  hargaMember?: number;
  konversi?: number;
}

export interface ImportBarangOptions {
  onDuplicate?: 'skip' | 'update';
  skipDuplicates?: boolean;
  revalidateAfter?: boolean;
}

export interface ImportBarangResult {
  success: boolean;
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
}

export async function getBarangForPOS() {
  try {
    const data = await apiFetch<any[]>('/api/v1/barang');
    if (Array.isArray(data)) {
      try {
        await saveCatalogSnapshot('catalog_barang', data);
      } catch {
        // ignore cache write failure
      }
    }
    return data;
  } catch (err) {
    if (isNetworkError(err)) {
      const cached = await getCatalogSnapshot('catalog_barang');
      if (cached.length > 0) {
        return cached;
      }
      throw new Error(
        'Sedang offline dan belum ada data katalog lokal. Hubungkan ke server minimal sekali untuk sinkronisasi.'
      );
    }
    throw err;
  }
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
  options?: ImportBarangOptions
): Promise<ImportBarangResult> {
  const onDuplicate = options?.onDuplicate || (options?.skipDuplicates === false ? 'update' : 'skip');
  const payload = items.map((it) => ({
    kode: it.kode,
    nama: it.nama,
    kategori: it.kategori || null,
    satuan: it.satuan || it.unit || 'Pcs',
    supplier: it.supplier || null,
    stok: it.stok ?? 0,
    hargaBeli: it.hargaBeli ?? 0,
    hargaRetail: it.hargaRetail ?? 0,
    hargaMember: it.hargaMember ?? it.hargaRetail ?? 0,
    konversi: it.konversi ?? 1,
  }));

  const res = await apiFetch<ImportBarangResult>('/api/v1/barang/import', {
    method: 'POST',
    body: JSON.stringify({ items: payload, onDuplicate }),
  });

  if (options?.revalidateAfter !== false) {
    notifyRefresh();
  }
  return res;
}
