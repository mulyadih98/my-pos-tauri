import { useEffect, useState } from 'react';
import { Server } from 'lucide-react';
import { PengaturanClient } from '@/components/pengaturan/pengaturan-client';
import { getPengaturanDefault } from '@/app/actions/pengaturan';
import { clearServerUrl, getServerUrl } from '@/lib/storage';
import type { StoreSettings } from '@/types/pengaturan';

export default function PengaturanPage() {
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getPengaturanDefault()
      .then(setSettings)
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan'));
  }, []);

  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!settings) return <div className="p-6 text-sm text-muted-foreground">Memuat pengaturan...</div>;

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <PengaturanClient defaultSettings={settings} />

      <div className="max-w-4xl mx-auto border rounded-xl p-4 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Server className="w-5 h-5 text-muted-foreground" />
          <div>
            <p className="text-sm font-semibold">Koneksi Server Lokal (Backend Go)</p>
            <p className="text-xs text-muted-foreground font-mono">{getServerUrl()}</p>
          </div>
        </div>
        <button
          onClick={() => {
            clearServerUrl();
            window.location.reload();
          }}
          className="px-3.5 py-2 rounded-lg border text-xs font-medium hover:bg-muted"
        >
          Ganti Alamat Server
        </button>
      </div>
    </div>
  );
}
