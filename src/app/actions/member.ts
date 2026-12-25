import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export async function getMembers() {
  return apiFetch<Array<{ id: string; kode: string; nama: string; telepon: string | null; alamat: string | null }>>('/api/v1/member');
}

export async function getMemberByKode(kode: string) {
  const list = await getMembers();
  return list.find((m) => m.kode === kode) || null;
}

export async function createMember(data: { kode: string; nama: string; telepon?: string; alamat?: string }) {
  const res = await apiFetch('/api/v1/member', { method: 'POST', body: JSON.stringify(data) });
  notifyRefresh();
  return res;
}

export async function updateMember(id: string, data: { kode?: string; nama?: string; telepon?: string; alamat?: string }) {
  const res = await apiFetch(`/api/v1/member/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  notifyRefresh();
  return res;
}

export async function deleteMember(id: string) {
  await apiFetch(`/api/v1/member/${id}`, { method: 'DELETE' });
  notifyRefresh();
}
