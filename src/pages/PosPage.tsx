import { useEffect, useState } from 'react';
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

  useEffect(() => {
    Promise.all([getBarangForPOS(), getActivePromos(), getMembers()])
      .then(([p, pr, m]) => {
        setProducts(Array.isArray(p) ? p : []);
        setPromos(Array.isArray(pr) ? pr : []);
        setMembers(Array.isArray(m) ? m : []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat data POS'));
  }, []);

  if (error) {
    return <div className="p-6 text-sm text-destructive">{error}</div>;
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
