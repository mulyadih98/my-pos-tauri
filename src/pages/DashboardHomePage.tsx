import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CreditCard, Sparkles } from 'lucide-react';
import { getDashboardStats, getSalesChartData } from '@/app/actions/dashboard';
import { StatCards } from '@/components/dashboard/stat-cards';
import { DashboardChart } from '@/components/dashboard/dashboard-chart';
import { TopProducts } from '@/components/dashboard/top-products';
import { RecentSales } from '@/components/dashboard/recent-sales';
import { LowStockAlert } from '@/components/dashboard/low-stock-alert';
import { Button } from '@/components/ui/button';

export default function DashboardHomePage() {
  const [stats, setStats] = useState<any | null>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = () => {
      Promise.all([getDashboardStats(), getSalesChartData(90)])
        .then(([s, c]) => {
          setStats(s);
          setChartData(Array.isArray(c) ? c : []);
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat dashboard'));
    };
    load();
    window.addEventListener('mypos:refresh', load);
    return () => window.removeEventListener('mypos:refresh', load);
  }, []);

  if (error) return <div className="p-6 text-sm text-destructive">{error}</div>;
  if (!stats) return <div className="p-6 text-sm text-muted-foreground">Memuat dashboard...</div>;

  const todayStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            Dashboard Penjualan <Sparkles className="w-5 h-5 text-amber-500" />
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Ringkasan performa penjualan, omset, dan inventori toko per {todayStr}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/dashboard/transaksi">
            <Button className="gap-2 font-bold shadow-sm">
              <CreditCard className="w-4 h-4" /> Buka Kasir (POS)
            </Button>
          </Link>
        </div>
      </div>

      <StatCards
        todayRevenue={stats.todayRevenue || 0}
        monthRevenue={stats.monthRevenue || 0}
        todayTxCount={stats.todayTxCount || 0}
        lowStockCount={stats.lowStockCount || 0}
        totalMembers={stats.totalMembers || 0}
        activePromoCount={stats.activePromoCount || 0}
      />

      <DashboardChart data={chartData} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6">
          <TopProducts products={stats.topProducts || []} />
        </div>
        <div className="lg:col-span-6">
          <RecentSales transactions={stats.recentTransactions || []} />
        </div>
      </div>

      <LowStockAlert items={stats.lowStockItems || []} totalCount={stats.lowStockCount || 0} />
    </div>
  );
}
