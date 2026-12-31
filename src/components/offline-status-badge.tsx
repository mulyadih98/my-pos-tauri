import { useState } from 'react';
import {
  AlertCircle,
  Cloud,
  CloudOff,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { checkServerReachable } from '@/lib/network';
import { refreshPosCatalog, useOfflineSyncState } from '@/lib/sync-engine';

function formatRupiah(value: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function formatDateTime(iso: string | null) {
  if (!iso) return 'Belum pernah';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function OfflineStatusBadge() {
  const {
    isOnline,
    pendingItems,
    pendingCount,
    failedCount,
    totalOutboxCount,
    isSyncing,
    lastCatalogSyncAt,
    syncNow,
    removePendingItem,
  } = useOfflineSyncState();

  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [refreshingCatalog, setRefreshingCatalog] = useState(false);

  const handleCheckConnection = async () => {
    setChecking(true);
    try {
      const ok = await checkServerReachable();
      if (ok) {
        toast.success('Terhubung ke server backend.');
        if (pendingCount > 0) {
          void syncNow(false);
        }
      } else {
        toast.warning('Server backend belum terjangkau (Mode Offline).');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleRefreshCatalog = async () => {
    setRefreshingCatalog(true);
    try {
      const ok = await refreshPosCatalog();
      if (ok) {
        toast.success('Snapshot katalog POS berhasil diperbarui.');
      } else {
        toast.error('Gagal memperbarui katalog. Pastikan server terhubung.');
      }
    } finally {
      setRefreshingCatalog(false);
    }
  };

  const handleRemoveFailed = async (clientTxId: string, invoice: string) => {
    if (!window.confirm(`Hapus transaksi gagal ${invoice} dari antrean lokal?`)) {
      return;
    }
    await removePendingItem(clientTxId);
    toast.info(`Transaksi ${invoice} dihapus dari antrean.`);
  };

  const pillClass = !isOnline
    ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    : failedCount > 0
      ? 'border-destructive/40 bg-destructive/10 text-destructive'
      : pendingCount > 0
        ? 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300'
        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:opacity-85 ${pillClass}`}
        title="Status koneksi & antrean transaksi offline"
      >
        {isSyncing ? (
          <RefreshCw className="size-3.5 animate-spin" />
        ) : isOnline ? (
          <Cloud className="size-3.5" />
        ) : (
          <CloudOff className="size-3.5" />
        )}

        <span>{isOnline ? 'Online' : 'Offline'}</span>

        {totalOutboxCount > 0 && (
          <span className="rounded-full bg-background/80 px-1.5 py-0.2 text-[11px] font-semibold">
            {totalOutboxCount}
          </span>
        )}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {isOnline ? (
                <Cloud className="size-4 text-emerald-600" />
              ) : (
                <CloudOff className="size-4 text-amber-600" />
              )}
              Status Koneksi & Antrean Offline
            </DialogTitle>
            <DialogDescription>
              Transaksi saat offline disimpan di perangkat ini dan akan disinkronkan otomatis saat server kembali online.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3 text-xs">
            <div>
              <div className="text-muted-foreground">Status Server</div>
              <div className="mt-0.5 font-semibold">
                {isOnline ? 'Terhubung (Online)' : 'Terputus (Mode Offline)'}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Sinkron Katalog Terakhir</div>
              <div className="mt-0.5 font-semibold">{formatDateTime(lastCatalogSyncAt)}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCheckConnection}
              disabled={checking}
            >
              <RefreshCw className={`mr-1.5 size-3.5 ${checking ? 'animate-spin' : ''}`} />
              Cek Koneksi
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRefreshCatalog}
              disabled={refreshingCatalog || !isOnline}
            >
              <RefreshCw className={`mr-1.5 size-3.5 ${refreshingCatalog ? 'animate-spin' : ''}`} />
              Refresh Katalog
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={() => void syncNow(failedCount > 0)}
              disabled={isSyncing || totalOutboxCount === 0}
              className="ml-auto"
            >
              <UploadCloud className={`mr-1.5 size-3.5 ${isSyncing ? 'animate-pulse' : ''}`} />
              {isSyncing ? 'Menyinkronkan...' : `Sync Sekarang (${totalOutboxCount})`}
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {pendingItems.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                Tidak ada transaksi offline yang menunggu sinkronisasi.
              </div>
            ) : (
              pendingItems.map((item) => (
                <div
                  key={item.clientTxId}
                  className="rounded-lg border p-3 text-xs space-y-1.5 bg-background"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold">{item.invoice}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={
                          item.status === 'FAILED'
                            ? 'destructive'
                            : item.status === 'SYNCING'
                              ? 'default'
                              : 'secondary'
                        }
                        className="text-[10px]"
                      >
                        {item.status}
                      </Badge>
                      {item.status === 'FAILED' && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveFailed(item.clientTxId, item.invoice)}
                          className="text-muted-foreground hover:text-destructive p-0.5"
                          title="Hapus dari antrean"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>
                      {formatDateTime(item.createdAt)} · {item.itemCount} item · {item.metodePembayaran}
                    </span>
                    <span className="font-semibold text-foreground">{formatRupiah(item.total)}</span>
                  </div>

                  {item.lastError && (
                    <div className="flex items-start gap-1.5 rounded bg-destructive/10 px-2 py-1 text-[11px] text-destructive">
                      <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                      <span>{item.lastError}</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
