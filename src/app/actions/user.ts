import { apiFetch } from '@/lib/api';

const notifyRefresh = () => window.dispatchEvent(new Event('mypos:refresh'));

export async function getUsers() {
  return apiFetch<Array<any>>('/api/v1/users');
}

export async function createUser(payload: { username: string; nama: string; password: string; role?: string; telepon?: string }) {
  try {
    const data = await apiFetch('/api/v1/users', { method: 'POST', body: JSON.stringify(payload) });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal membuat user' };
  }
}

export async function updateUser(id: string, payload: Record<string, unknown>) {
  try {
    const data = await apiFetch(`/api/v1/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    notifyRefresh();
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal mengubah user' };
  }
}

export async function deleteUser(id: string) {
  try {
    await apiFetch(`/api/v1/users/${id}`, { method: 'DELETE' });
    notifyRefresh();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menghapus user' };
  }
}
