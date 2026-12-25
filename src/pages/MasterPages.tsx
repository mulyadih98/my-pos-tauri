import { useEffect, useState } from 'react';
import { KategoriTable } from '@/components/kategori-table';
import { MemberTable } from '@/components/member-table';
import { PromoTable } from '@/components/promo-table';
import { PembelianTable } from '@/components/pembelian/pembelian-table';
import { StokOpnameTable } from '@/components/stok-opname/stok-opname-table';
import { OperasionalTable } from '@/components/operasional/operasional-table';
import { UserTable } from '@/components/user/user-table';
import { BarangTable } from '@/components/barang-table';
import { DataTable } from '@/components/data-table';
import { Card, CardContent } from '@/components/ui/card';
import { columnsUnit } from '@/app/dashboard/satuan/columns';
import { AddUnitDialog } from '@/components/dialogs/add-units-dialog';
import { columnsSupplier } from '@/app/dashboard/supplier/columns';
import { AddSupplierDialog } from '@/components/dialogs/add-supplier-dialog';
import { getKategori } from '@/app/actions/kategori';
import { getMembers } from '@/app/actions/member';
import { getPromos } from '@/app/actions/promo';
import { getBarangForPOS } from '@/app/actions/barang';
import { getPembelianList } from '@/app/actions/pembelian';
import { getStokOpnameList } from '@/app/actions/stok-opname';
import { getBiayaOperasional } from '@/app/actions/operasional';
import { getUsers } from '@/app/actions/user';
import { apiFetch } from '@/lib/api';
import { getStoredUser } from '@/lib/storage';

function useAsync<T>(loader: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const run = () => {
      loader()
        .then(setData)
        .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat data'));
    };
    run();
    window.addEventListener('mypos:refresh', run);
    return () => window.removeEventListener('mypos:refresh', run);
  }, []);
  return { data, error };
}

export function KategoriPage() {
  const { data, error } = useAsync(getKategori);
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat kategori...</div>;
  return <div className="p-4 lg:p-6"><KategoriTable data={data} /></div>;
}

export function SatuanPage() {
  const { data, error } = useAsync(() => apiFetch<any[]>('/api/v1/units'));
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat satuan...</div>;
  return (
    <div className="p-3 sm:p-6 space-y-4 w-full">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Satuan</h1>
      <Card>
        <CardContent className="p-4">
          <DataTable columns={columnsUnit} data={data} toolbar={<AddUnitDialog />} />
        </CardContent>
      </Card>
    </div>
  );
}

export function SupplierPage() {
  const { data, error } = useAsync(() => apiFetch<any[]>('/api/v1/supplier'));
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat supplier...</div>;
  return (
    <div className="p-3 sm:p-6 space-y-4 w-full">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Supplier</h1>
      <DataTable columns={columnsSupplier} data={data} toolbar={<AddSupplierDialog />} />
    </div>
  );
}

export function MemberPage() {
  const { data, error } = useAsync(getMembers);
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat member...</div>;
  return <div className="p-4 lg:p-6"><MemberTable data={data} /></div>;
}

export function PromoPage() {
  const { data, error } = useAsync(() =>
    Promise.all([getPromos(), getBarangForPOS()]).then(([promos, products]) => ({
      promos: Array.isArray(promos) ? promos : [],
      products: Array.isArray(products) ? products : [],
    }))
  );
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat promo...</div>;
  return <div className="p-4 lg:p-6"><PromoTable data={data.promos} products={data.products} /></div>;
}

export function PembelianPage() {
  const { data, error } = useAsync(() =>
    Promise.all([getPembelianList(), apiFetch<any[]>('/api/v1/supplier'), getBarangForPOS()]).then(
      ([list, suppliers, products]) => ({
        list: Array.isArray(list) ? list : [],
        suppliers: Array.isArray(suppliers) ? suppliers : [],
        products: Array.isArray(products) ? products : [],
      })
    )
  );
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat pembelian...</div>;
  return (
    <div className="p-4 lg:p-6">
      <PembelianTable data={data.list} suppliers={data.suppliers} products={data.products} />
    </div>
  );
}

export function StokOpnamePage() {
  const { data, error } = useAsync(() =>
    Promise.all([getStokOpnameList(), getBarangForPOS()]).then(([list, products]) => ({
      list: Array.isArray(list) ? list : [],
      products: Array.isArray(products) ? products : [],
    }))
  );
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat stok opname...</div>;
  return <div className="p-4 lg:p-6"><StokOpnameTable data={data.list} products={data.products} /></div>;
}

export function OperasionalPage() {
  const { data, error } = useAsync(getBiayaOperasional);
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat operasional...</div>;
  const rows = Array.isArray(data) ? data : [];
  const totalAll = rows.reduce((s: number, r: any) => s + (Number(r.jumlah) || 0), 0);
  const summary = {
    totalPengeluaranFilter: totalAll,
    totalHariIni: totalAll,
    totalBulanIni: totalAll,
    transaksiCount: rows.length,
    kategoriBreakdown: {} as Record<string, number>,
  };
  return (
    <div className="p-4 lg:p-6">
      <OperasionalTable initialData={rows} summary={summary} />
    </div>
  );
}

export function UserPage() {
  const { data, error } = useAsync(getUsers);
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat user...</div>;
  return <div className="p-4 lg:p-6"><UserTable data={data as any} /></div>;
}

export function BarangPage() {
  const isOwner = getStoredUser()?.role === 'OWNER';
  const { data, error } = useAsync(() =>
    Promise.all([
      getBarangForPOS(),
      apiFetch<any[]>('/api/v1/supplier'),
      apiFetch<any[]>('/api/v1/units'),
      getKategori(),
    ]).then(([items, suppliers, units, categories]) => ({
      items: Array.isArray(items) ? items : [],
      suppliers: Array.isArray(suppliers) ? suppliers : [],
      units: Array.isArray(units) ? units : [],
      categories: Array.isArray(categories) ? categories : [],
    }))
  );
  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Memuat barang...</div>;
  return (
    <div className="p-3 sm:p-6 space-y-4 w-full">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Barang</h1>
      <BarangTable
        data={data.items}
        suppliers={data.suppliers}
        units={data.units}
        categories={data.categories}
        isOwner={isOwner}
      />
    </div>
  );
}
