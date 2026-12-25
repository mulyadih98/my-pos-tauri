import { apiFetch } from '@/lib/api';

export async function getDashboardStats() {
  return apiFetch<any>('/api/v1/dashboard/summary');
}

export async function getSalesChartData(days: number = 90) {
  return apiFetch<Array<{ date: string; revenue: number; transactions: number }>>(
    `/api/v1/dashboard/chart?days=${days}`
  );
}
