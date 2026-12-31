import { useEffect, useState } from 'react';
import { getServerUrl } from './storage';

export interface NetworkState {
  isOnline: boolean;
  lastCheckedAt: string | null;
}

type Listener = (state: NetworkState) => void;

const listeners = new Set<Listener>();

let state: NetworkState = {
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  lastCheckedAt: null,
};

let initialized = false;
let probeTimer: ReturnType<typeof setInterval> | null = null;

function emit() {
  for (const listener of listeners) {
    listener(state);
  }
}

export function getNetworkState(): NetworkState {
  return state;
}

export function markNetworkOnline() {
  const wasOffline = !state.isOnline;
  state = {
    isOnline: true,
    lastCheckedAt: new Date().toISOString(),
  };
  emit();
  if (wasOffline && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('mypos:network-online'));
  }
}

export function markNetworkOffline() {
  if (!state.isOnline) {
    state = { ...state, lastCheckedAt: new Date().toISOString() };
    emit();
    return;
  }
  state = {
    isOnline: false,
    lastCheckedAt: new Date().toISOString(),
  };
  emit();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('mypos:network-offline'));
  }
}

export async function checkServerReachable(timeoutMs = 3000): Promise<boolean> {
  const baseUrl = getServerUrl();
  if (!baseUrl) {
    markNetworkOffline();
    return false;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    markNetworkOffline();
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.ok) {
      markNetworkOnline();
      return true;
    }
    markNetworkOffline();
    return false;
  } catch {
    markNetworkOffline();
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function initNetworkMonitor() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('online', () => {
    void checkServerReachable();
  });

  window.addEventListener('offline', () => {
    markNetworkOffline();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkServerReachable();
    }
  });

  // Periodic probe hanya saat sedang offline (hemat baterai di Android)
  probeTimer = setInterval(() => {
    if (!state.isOnline && document.visibilityState === 'visible') {
      void checkServerReachable();
    }
  }, 15000);
}

export function subscribeNetwork(listener: Listener): () => void {
  initNetworkMonitor();
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function useNetworkStatus(): NetworkState {
  const [netState, setNetState] = useState<NetworkState>(getNetworkState);

  useEffect(() => {
    return subscribeNetwork(setNetState);
  }, []);

  return netState;
}

export function stopNetworkMonitor() {
  if (probeTimer) {
    clearInterval(probeTimer);
    probeTimer = null;
  }
  initialized = false;
}
