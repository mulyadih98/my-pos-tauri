import { useCallback, useEffect, useState } from 'react';
import { RiwayatTable } from '@/components/riwayat-table';
import { getTransaksi } from '@/app/actions/transaksi';
import { getStoredUser } from '@/lib/storage';

export default function RiwayatPage() {
  const [data, setData] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const isOwner = getStoredUser()?.role === 'OWNER';

  const loadData = useCallback(() => {
    getTransaksi()
      .then((res) => {
        setError('');
        setData(Array.isArray(res) ? res : []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat riwayat'));
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener('mypos:refresh', loadData);
    return () => window.removeEventListener('mypos:refresh', loadData);
  }, [loadData]);

  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat riwayat...</div>;

  return (
    <div className="p-4 lg:p-6">
      <RiwayatTable data={data} isOwner={isOwner} />
    </div>
  );
}
