import { earningsPath, type Earnings, type EarningsPeriod } from '@/lib/earnings';
import { useApiGet } from '@/lib/useApi';

// GET /api/provider/earnings for one period. A new period shows the loading state again (useApiGet).
export function useEarnings(period: EarningsPeriod) {
  return useApiGet<Earnings>(earningsPath(period));
}
