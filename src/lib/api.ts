import { getServerUrl, getToken } from './storage';

export async function testServerHealth(baseUrl: string) {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${clean}/api/v1/health`);
  if (!res.ok) throw new Error(`Server merespons HTTP ${res.status}`);
  return (await res.json()) as { status: string; service: string; dbDriver: string };
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = getServerUrl();
  if (!baseUrl) throw new Error('Alamat server belum diatur');

  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
