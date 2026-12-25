import { apiFetch } from '@/lib/api';
import type { StoreSettings } from '@/types/pengaturan';

export async function getPengaturanDefault(): Promise<StoreSettings> {
  return apiFetch<StoreSettings>('/api/v1/pengaturan');
}

export async function updatePengaturanDefault(
  data: StoreSettings
): Promise<{ success: boolean; data?: StoreSettings; error?: string }> {
  try {
    const res = await apiFetch<StoreSettings>('/api/v1/pengaturan', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return { success: true, data: res };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan' };
  }
}
