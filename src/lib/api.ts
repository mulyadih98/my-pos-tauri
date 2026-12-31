import { getServerUrl, getToken } from './storage';
import { markNetworkOffline, markNetworkOnline } from './network';

export class ApiError extends Error {
  status?: number;
  isNetworkError: boolean;

  constructor(message: string, options?: { status?: number; isNetworkError?: boolean }) {
    super(message);
    this.name = 'ApiError';
    this.status = options?.status;
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

export function isNetworkError(err: unknown): boolean {
  if (err instanceof ApiError) return err.isNetworkError;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof TypeError) return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('load failed') ||
      msg.includes('timeout') ||
      msg.includes('aborted')
    );
  }
  return false;
}

export async function testServerHealth(baseUrl: string) {
  const clean = baseUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${clean}/api/v1/health`, { signal: controller.signal });
    if (!res.ok) throw new ApiError(`Server merespons HTTP ${res.status}`, { status: res.status });
    markNetworkOnline();
    return (await res.json()) as { status: string; service: string; dbDriver: string };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('Tidak dapat terhubung ke server', { isNetworkError: true });
  } finally {
    clearTimeout(timer);
  }
}

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiFetch<T>(path: string, init: ApiFetchOptions = {}): Promise<T> {
  const baseUrl = getServerUrl();
  if (!baseUrl) {
    throw new ApiError('Alamat server belum diatur', { isNetworkError: true });
  }

  const token = getToken();
  const { timeoutMs = 10000, ...fetchInit } = init;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((fetchInit.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...fetchInit,
      headers,
      signal: fetchInit.signal ?? controller.signal,
    });
  } catch (err) {
    markNetworkOffline();
    const isTimeout = err instanceof DOMException && err.name === 'AbortError';
    throw new ApiError(
      isTimeout ? 'Koneksi ke server timeout' : 'Tidak dapat terhubung ke server (Offline)',
      { isNetworkError: true }
    );
  } finally {
    clearTimeout(timer);
  }

  markNetworkOnline();

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore json parse error
    }
    throw new ApiError(message, { status: res.status, isNetworkError: false });
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
