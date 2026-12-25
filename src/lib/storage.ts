const SERVER_KEY = 'mypos_server_url';
const TOKEN_KEY = 'mypos_auth_token';
const USER_KEY = 'mypos_user';

export interface StoredUser {
  id: string;
  username: string;
  nama: string;
  role: 'OWNER' | 'KASIR' | string;
}

export function getServerUrl(): string {
  return localStorage.getItem(SERVER_KEY) || '';
}

export function setServerUrl(url: string) {
  localStorage.setItem(SERVER_KEY, url.replace(/\/+$/, ''));
}

export function clearServerUrl() {
  localStorage.removeItem(SERVER_KEY);
}

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setAuth(token: string, user: StoredUser) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getStoredUser(): StoredUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredUser;
  } catch {
    return null;
  }
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
