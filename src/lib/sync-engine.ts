import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiFetch, ApiError, isNetworkError } from './api';
import { checkServerReachable, initNetworkMonitor, useNetworkStatus } from './network';
import {
  deletePendingTransaction,
  getMeta,
  getPendingTransactions,
  updatePendingTransaction,
  type PendingTransaction,
} from './offline-db';
import { getToken } from './storage';
import { getBarangForPOS } from '@/app/actions/barang';
import { getActivePromos } from '@/app/actions/promo';
import { getMembers } from '@/app/actions/member';

export interface SyncResult {
  synced: number;
  failed: number;
  remaining: number;
  authRequired: boolean;
}

let inFlightSync: Promise<SyncResult> | null = null;
let syncInitialized = false;
const syncingListeners = new Set<(syncing: boolean) => void>();

function notifySyncing(val: boolean) {
  for (const listener of syncingListeners) {
    listener(val);
  }
}

export async function refreshPosCatalog(): Promise<boolean> {
  try {
    await Promise.all([getBarangForPOS(), getActivePromos(), getMembers()]);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('mypos:catalog-synced'));
    }
    return true;
  } catch {
    return false;
  }
}

export async function syncPendingTransactions(options?: {
  includeFailed?: boolean;
  silent?: boolean;
}): Promise<SyncResult> {
  if (inFlightSync) return inFlightSync;

  const includeFailed = Boolean(options?.includeFailed);
  const silent = Boolean(options?.silent);

  inFlightSync = (async (): Promise<SyncResult> => {
    notifySyncing(true);
    let synced = 0;
    let failed = 0;
    let authRequired = false;

    try {
      const all = await getPendingTransactions();
      const targets = all.filter(
        (tx) => tx.status === 'PENDING' || tx.status === 'SYNCING' || (includeFailed && tx.status === 'FAILED')
      );

      if (targets.length === 0) {
        return { synced: 0, failed: 0, remaining: all.length, authRequired: false };
      }

      const reachable = await checkServerReachable();
      if (!reachable) {
        return { synced: 0, failed: 0, remaining: all.length, authRequired: false };
      }

      for (const tx of targets) {
        await updatePendingTransaction(tx.clientTxId, { status: 'SYNCING' });

        try {
          await apiFetch('/api/v1/transaksi', {
            method: 'POST',
            body: JSON.stringify(tx.payload),
            timeoutMs: 12000,
          });
          await deletePendingTransaction(tx.clientTxId);
          synced += 1;
        } catch (err) {
          if (isNetworkError(err)) {
            await updatePendingTransaction(tx.clientTxId, {
              status: 'PENDING',
              retryCount: tx.retryCount + 1,
              lastError: err instanceof Error ? err.message : 'Koneksi terputus saat sinkronisasi',
            });
            break;
          }

          if (err instanceof ApiError && err.status === 401) {
            await updatePendingTransaction(tx.clientTxId, {
              status: 'PENDING',
              lastError: 'Sesi login berakhir. Login ulang untuk melanjutkan sinkronisasi.',
            });
            authRequired = true;
            if (!silent) {
              toast.error('Sesi login berakhir. Silakan login ulang untuk menyinkronkan antrean offline.');
            }
            break;
          }

          if (err instanceof ApiError && err.status && err.status >= 400 && err.status < 500) {
            await updatePendingTransaction(tx.clientTxId, {
              status: 'FAILED',
              retryCount: tx.retryCount + 1,
              lastError: err.message,
            });
            failed += 1;
            continue;
          }

          await updatePendingTransaction(tx.clientTxId, {
            status: 'PENDING',
            retryCount: tx.retryCount + 1,
            lastError: err instanceof Error ? err.message : 'Server error saat sinkronisasi',
          });
          break;
        }
      }

      const after = await getPendingTransactions();

      if (synced > 0) {
        await refreshPosCatalog();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('mypos:refresh'));
        }
        if (!silent) {
          toast.success(`${synced} transaksi offline berhasil disinkronkan ke server.`);
        }
      } else if (failed > 0 && !silent) {
        toast.warning(`${failed} transaksi offline gagal disinkronkan. Cek detail di panel antrean.`);
      }

      return {
        synced,
        failed,
        remaining: after.length,
        authRequired,
      };
    } finally {
      inFlightSync = null;
      notifySyncing(false);
    }
  })();

  return inFlightSync;
}

export function initSyncEngine() {
  if (syncInitialized || typeof window === 'undefined') return;
  syncInitialized = true;
  initNetworkMonitor();

  // Pre-sync katalog POS di background saat app dibuka dalam kondisi login & online
  // agar kasir tetap bisa langsung buka Transaksi meski belum sempat membuka halaman Transaksi sebelum offline.
  if (getToken()) {
    void getMeta<string>('lastCatalogSyncAt').then((lastSync) => {
      const isStale = !lastSync || Date.now() - new Date(lastSync).getTime() > 5 * 60 * 1000;
      if (isStale) {
        void refreshPosCatalog();
      }
    });
  }

  window.addEventListener('mypos:network-online', () => {
    void syncPendingTransactions({ silent: false });
    if (getToken()) {
      void refreshPosCatalog();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void getPendingTransactions().then((items) => {
        if (items.some((tx) => tx.status === 'PENDING')) {
          void syncPendingTransactions({ silent: true });
        }
      });
    }
  });
}

export function useOfflineSyncState() {
  const { isOnline } = useNetworkStatus();
  const [pendingItems, setPendingItems] = useState<PendingTransaction[]>([]);
  const [isSyncing, setIsSyncing] = useState(Boolean(inFlightSync));
  const [lastCatalogSyncAt, setLastCatalogSyncAt] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [items, lastSync] = await Promise.all([
        getPendingTransactions(),
        getMeta<string>('lastCatalogSyncAt'),
      ]);
      setPendingItems(items);
      setLastCatalogSyncAt(lastSync);
    } catch {
      // ignore IndexedDB errors
    }
  }, []);

  useEffect(() => {
    initSyncEngine();
    void reload();

    const handleChange = () => {
      void reload();
    };
    const handleSyncing = (val: boolean) => {
      setIsSyncing(val);
      if (!val) void reload();
    };

    syncingListeners.add(handleSyncing);
    window.addEventListener('mypos:outbox-changed', handleChange);
    window.addEventListener('mypos:catalog-synced', handleChange);

    return () => {
      syncingListeners.delete(handleSyncing);
      window.removeEventListener('mypos:outbox-changed', handleChange);
      window.removeEventListener('mypos:catalog-synced', handleChange);
    };
  }, [reload]);

  const syncNow = useCallback(async (includeFailed = false) => {
    const res = await syncPendingTransactions({ includeFailed, silent: false });
    await reload();
    return res;
  }, [reload]);

  const removePendingItem = useCallback(
    async (clientTxId: string) => {
      await deletePendingTransaction(clientTxId);
      await reload();
    },
    [reload]
  );

  const pendingCount = pendingItems.filter((i) => i.status !== 'FAILED').length;
  const failedCount = pendingItems.filter((i) => i.status === 'FAILED').length;

  return {
    isOnline,
    pendingItems,
    pendingCount,
    failedCount,
    totalOutboxCount: pendingItems.length,
    isSyncing,
    lastCatalogSyncAt,
    syncNow,
    removePendingItem,
    reload,
  };
}
