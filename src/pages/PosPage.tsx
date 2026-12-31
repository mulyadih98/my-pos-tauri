import { useCallback, useEffect, useState } from 'react';
import PosClient from '@/app/dashboard/transaksi/pos-client';
import { getBarangForPOS } from '@/app/actions/barang';
import { getActivePromos } from '@/app/actions/promo';
import { getMembers } from '@/app/actions/member';
import { getStoredUser } from '@/lib/storage';
import type { UserSession } from '@/lib/auth';

export default function PosPage() {
  const [products, setProducts] = useState<any[] | null>(null);
  const [promos, setPromos] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [error, setError] = useState('');
  const user = getStoredUser() as UserSession | null;

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [p, pr, m] = await Promise.all([getBarangForPOS(), getActivePromos(), getMembers()]);
      setProducts(Array.isArray(p) ? p : []);
      setPromos(Array.isArray(pr) ? pr : []);
      setMembers(Array.isArray(m) ? m : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data POS');
    }
  }, []);

  useEffect(() => {
    void loadData();
    const handleRefresh = () => {
      void loadData();
    };
    window.addEventListener('mypos:catalog-synced', handleRefresh);
    return () => {
      window.removeEventListener('mypos:catalog-synced', handleRefresh);
    };
  }, [loadData]);

  if (error && !products) {
    return (
      <div className="p-6 space-y-3">
        <div className="text-sm text-destructive">{error}</div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-muted"
        >
          Coba Muat Ulang
        </button>
      </div>
    );
  }

  if (!products) {
    return <div className="p-6 text-sm text-muted-foreground">Memuat kasir...</div>;
  }

  return (
    <PosClient
      initialProducts={products}
      initialPromos={promos}
      initialMembers={members}
      currentUser={user}
    />
  );
}
