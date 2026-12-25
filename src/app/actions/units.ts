import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export async function createUnit(formData: FormData) {
  const name = String(formData.get('name') || '').trim();
  await apiFetch('/api/v1/units', { method: 'POST', body: JSON.stringify({ name }) });
  notifyRefresh();
}

export async function updateUnit(formData: FormData) {
  const id = String(formData.get('id') || '');
  const name = String(formData.get('name') || '').trim();
  await apiFetch(`/api/v1/units/${id}`, { method: 'PUT', body: JSON.stringify({ name }) });
  notifyRefresh();
}

export async function deleteUnit(input: string | FormData) {
  const id = typeof input === 'string' ? input : String(input.get('id') || '');
  await apiFetch(`/api/v1/units/${id}`, { method: 'DELETE' });
  notifyRefresh();
}
