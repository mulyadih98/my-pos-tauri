import { useState } from 'react';
import { Server } from 'lucide-react';
import { testServerHealth } from '@/lib/api';
import { getServerUrl, setServerUrl } from '@/lib/storage';

interface Props {
  onConnected: () => void;
}

export default function SetupServer({ onConnected }: Props) {
  const [url, setUrl] = useState(getServerUrl() || 'http://127.0.0.1:8080');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await testServerHealth(url);
      setServerUrl(url);
      onConnected();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-muted/40">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-background rounded-2xl shadow-sm border p-6 space-y-5"
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-primary text-primary-foreground">
            <Server className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold">Hubungkan Server Lokal</h1>
            <p className="text-xs text-muted-foreground">
              Masukkan alamat backend Go di jaringan LAN
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium">Alamat Server</label>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="http://192.168.1.10:8080"
            className="w-full px-3.5 py-2.5 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            required
          />
        </div>

        {error && (
          <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:opacity-90 disabled:opacity-50"
        >
          {loading ? 'Menguji koneksi...' : 'Simpan & Lanjutkan'}
        </button>
      </form>
    </div>
  );
}
