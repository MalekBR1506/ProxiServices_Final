import { useCallback, useEffect, useState } from 'react';

import { api } from '@/lib/api';

type StatsAnswer = { stats: { reports: { avgResolutionDays: number | null } } };

// The average time to close a report, for the dark card under the list (GET /api/admin/stats,
// `reports.avgResolutionDays`). `null` while it loads, and when it can not be read: the card is only
// extra information, so a failure hides it instead of showing an error on the screen.
export function useResolutionTime(reload: unknown) {
  const [days, setDays] = useState<number | null>(null);
  const [known, setKnown] = useState(false);

  const load = useCallback(() => {
    let cancelled = false;
    api
      .get<StatsAnswer>('/api/admin/stats')
      .then((body) => {
        if (cancelled) return;
        setDays(body.stats.reports.avgResolutionDays);
        setKnown(true);
      })
      .catch(() => {
        if (!cancelled) setKnown(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Loaded once, and again each time `reload` changes (a report was handled, the list was refreshed).
  useEffect(() => load(), [load, reload]);

  return { days, known };
}
