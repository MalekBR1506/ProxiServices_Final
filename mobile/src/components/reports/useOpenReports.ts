import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { api } from '@/lib/api';
import { MY_REPORTS_PATH, openReportIds } from '@/lib/reports';

// The ids of the bookings with an open report of the caller, read each time the screen comes back.
// While unknown (or if it fails) the button stays: the server refuses a second report anyway.
export function useOpenReports(): ReadonlySet<string> {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set<string>());

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      api
        .get<{ items: { bookingId: string; status: string }[] }>(MY_REPORTS_PATH, {
          signal: controller.signal,
        })
        .then((body) => setIds(openReportIds(body.items)))
        .catch(() => {});
      return () => controller.abort();
    }, []),
  );

  return ids;
}
