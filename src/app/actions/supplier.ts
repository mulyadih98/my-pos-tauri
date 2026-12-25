import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export async function createSupplier(formData: FormData) {
  const nama = String(formData.get('nama') || '').trim();
  const telepon = String(formData.get('telepon') || '').trim() || null;
  const alamat = String(formData.get('alamat') || '').trim() || null;
  await apiFetch('/api/v1/supplier', {
    method: 'POST',
    body: JSON.stringify({ nama, telepon, alamat }),
  });
  notifyRefresh();
}

export async function updateSupplier(formData: FormData) {
  const id = String(formData.get('id') || '');
  const nama = String(formData.get('nama') || '').trim();
  const telepon = String(formData.get('telepon') || '').trim() || null;
  const alamat = String(formData.get('alamat') || '').trim() || null;
  await apiFetch(`/api/v1/supplier/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ nama, telepon, alamat }),
  });
  notifyRefresh();
}

export async function deleteSupplier(input: string | FormData) {
  const id = typeof input === 'string' ? input : String(input.get('id') || '');
  await apiFetch(`/api/v1/supplier/${id}`, { method: 'DELETE' });
  notifyRefresh();
}
