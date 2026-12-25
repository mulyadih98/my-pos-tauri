import { apiFetch } from '@/lib/api';

export interface LabaRugiFilter {
  startDate?: string;
  endDate?: string;
}

export interface ProductProfitSummary {
  barangId: string;
  kode: string;
  nama: string;
  kategori: string;
  qtySold: number;
  omset: number;
  hpp: number;
  labaKotor: number;
  marginPercent: number;
}

export interface DailyProfitSummary {
  date: string;
  omset: number;
  hpp: number;
  labaKotor: number;
  kerugianOpname: number;
  biayaOperasional: number;
  labaBersih: number;
  transaksiCount: number;
}

export interface ExpenseCategorySummary {
  kategori: string;
  label: string;
  total: number;
}

export interface LabaRugiReportData {
  period: {
    startDate: string;
    endDate: string;
    label: string;
  };
  summary: {
    totalOmset: number;
    totalHpp: number;
    labaKotor: number;
    marginKotorPercent: number;
    totalKerugianOpname: number;
    totalKoreksiTambahOpname: number;
    totalBiayaOperasional: number;
    labaBersih: number;
    marginBersihPercent: number;
    totalTransaksi: number;
    totalItemTerjual: number;
  };
  dailyTrend: DailyProfitSummary[];
  productBreakdown: ProductProfitSummary[];
  expenseBreakdown: ExpenseCategorySummary[];
}

export async function getLaporanLabaRugi(filter?: LabaRugiFilter): Promise<LabaRugiReportData> {
  const params = new URLSearchParams();
  if (filter?.startDate) params.set('startDate', filter.startDate);
  if (filter?.endDate) params.set('endDate', filter.endDate);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiFetch<LabaRugiReportData>(`/api/v1/laba-rugi${qs}`);
}
