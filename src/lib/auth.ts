import { clearAuth, getStoredUser, getToken } from './storage';

export interface UserSession {
  id: string;
  username: string;
  nama: string;
  role: 'OWNER' | 'KASIR' | string;
}

export async function getCurrentUser(): Promise<UserSession | null> {
  return getStoredUser() as UserSession | null;
}

export async function getSession(): Promise<{ user: UserSession; token: string } | null> {
  const token = getToken();
  const user = getStoredUser() as UserSession | null;
  if (!token || !user) return null;
  return { user, token };
}

export async function deleteSession() {
  clearAuth();
}
