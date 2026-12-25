import { useEffect, useState } from 'react';
import { KasbonTable } from '@/components/kasbon/kasbon-table';
import { getDaftarKasbon } from '@/app/actions/kasbon';

export default function KasbonPage() {
  const [data, setData] = useState<any[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getDaftarKasbon()
      .then((res) => setData(Array.isArray(res) ? res : []))
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat kasbon'));
  }, []);

  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat kasbon...</div>;

  const summary = {
    totalPiutangAktif: data.reduce((s, k) => s + (Number(k.saldoHutang) || 0), 0),
    jumlahPeminjamAktif: data.filter((k) => (Number(k.saldoHutang) || 0) > 0).length,
    jumlahLewatJatuhTempo: 0,
    totalSudahDilunasi: data.reduce((s, k) => s + (Number(k.totalBayar) || 0), 0),
    totalPeminjamTerdaftar: data.length,
  };

  return (
    <div className="p-4 lg:p-6">
      <KasbonTable initialData={data} summary={summary} />
    </div>
  );
}
