import { apiFetch } from '@/lib/api';
import { clearAuth, getStoredUser, setAuth, type StoredUser } from '@/lib/storage';

export async function loginUser(payload: { username: string; password: string }) {
  try {
    const res = await apiFetch<{ token: string; user: StoredUser }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuth(res.token, res.user);
    return { success: true, user: res.user };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Login gagal',
    };
  }
}

export async function logoutUser() {
  clearAuth();
  return { success: true };
}

export async function getAuthUser() {
  return getStoredUser();
}
