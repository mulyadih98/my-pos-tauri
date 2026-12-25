import { useEffect, useState } from 'react';
import { LabaRugiClient } from '@/components/laba-rugi/laba-rugi-client';
import { getLaporanLabaRugi } from '@/app/actions/laba-rugi';

export default function LabaRugiPage() {
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getLaporanLabaRugi()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat laporan'));
  }, []);

  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat laporan laba rugi...</div>;

  return (
    <div className="p-4 lg:p-6">
      <LabaRugiClient initialData={data} />
    </div>
  );
}
