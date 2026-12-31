import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import {
  appendReports,
  hasMoreReports,
  reportsPath,
  type AdminReport,
  type AdminReportsPage,
  type ReportCounts,
  type ReportFilter,
  type RequestableStatus,
} from '@/lib/reports';

type ReportsState = {
  items: AdminReport[];
  page: number;
  total: number;
  // The number of reports in each status (whatever the filter), for the chips. null until known.
  counts: ReportCounts | null;
  // 'loading': first load of a filter (skeleton). 'ready': rows or empty. 'error': first load failed.
  status: 'loading' | 'ready' | 'error';
  loadingMore: boolean;
  refreshing: boolean;
  // The code of the ApiError of the last failed call.
  errorCode: string;
  // What failed last: the first load (error state), a next page or a refresh (the rows stay, with a
  // retry under them), or nothing.
  failed: 'first' | 'more' | 'refresh' | null;
};

const INITIAL: ReportsState = {
  items: [],
  page: 0,
  total: 0,
  counts: null,
  status: 'loading',
  loadingMore: false,
  refreshing: false,
  errorCode: '',
  failed: null,
};

// The data of the reports screen: the first page of a filter, the next pages (the "Afficher plus"
// button), the pull to refresh and the change of status. At most ONE list request is running: extra
// calls are ignored. An answer that arrives after the filter changed (or the screen closed) is dropped,
// so a slow answer can never show the rows of another filter.
export function useAdminReports(filter: ReportFilter, search = '') {
  const [state, setState] = useState<ReportsState>(INITIAL);
  const generation = useRef(0);
  const busy = useRef(false);
  // The latest state, for the callbacks that must not depend on it.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  // A new filter starts from nothing: the rows of the old filter must not stay while the new ones load.
  // The counts stay: they do not depend on the filter, so the chips do not blink.
  // The search counts like a filter: another one starts from nothing too.
  const key = `${filter}|${search.trim()}`;
  const [shownFilter, setShownFilter] = useState(key);
  if (shownFilter !== key) {
    setShownFilter(key);
    setState((previous) => ({ ...INITIAL, counts: previous.counts }));
  }

  // Asks for page 1 and replaces the rows.
  const fetchFirst = useCallback(
    (mode: 'initial' | 'refresh') => {
      const mine = ++generation.current;
      busy.current = true;
      api
        .get<AdminReportsPage>(reportsPath(filter, 1, search))
        .then(
          (body) => {
            if (mine !== generation.current) return;
            setState({
              ...INITIAL,
              items: body.items,
              page: 1,
              total: body.total,
              counts: body.counts,
              status: 'ready',
            });
          },
          (error: unknown) => {
            if (mine !== generation.current) return;
            const errorCode = error instanceof ApiError ? error.code : 'UNKNOWN';
            // A failed refresh keeps the rows that were already shown.
            setState((previous) =>
              mode === 'refresh' && previous.items.length > 0
                ? { ...previous, refreshing: false, errorCode, failed: 'refresh' }
                : {
                    ...INITIAL,
                    counts: previous.counts,
                    status: 'error',
                    errorCode,
                    failed: 'first',
                  },
            );
          },
        )
        .finally(() => {
          if (mine === generation.current) busy.current = false;
        });
    },
    [filter, search],
  );

  // The first page of the filter. Closing the screen, or changing the filter, drops the answer that is
  // still coming.
  useEffect(() => {
    fetchFirst('initial');
    return () => {
      generation.current += 1;
      busy.current = false;
    };
  }, [fetchFirst]);

  // `afterFailure`: the admin pressed "Réessayer" under a failed page. Without it a failed page is not
  // asked again by itself.
  const loadMore = useCallback(
    async (afterFailure = false) => {
      const current = latest.current;
      if (busy.current || current.status !== 'ready') return;
      if (current.failed !== null && !afterFailure) return;
      if (!hasMoreReports(current.items.length, current.total)) return;

      const mine = generation.current;
      busy.current = true;
      setState((previous) => ({ ...previous, loadingMore: true, failed: null, errorCode: '' }));
      try {
        const body = await api.get<AdminReportsPage>(reportsPath(filter, current.page + 1, search));
        if (mine !== generation.current) return;
        setState((previous) => ({
          ...previous,
          items: appendReports(previous.items, body.items),
          page: body.page,
          total: body.total,
          counts: body.counts,
          loadingMore: false,
        }));
      } catch (error) {
        if (mine !== generation.current) return;
        const errorCode = error instanceof ApiError ? error.code : 'UNKNOWN';
        setState((previous) => ({ ...previous, loadingMore: false, failed: 'more', errorCode }));
      } finally {
        if (mine === generation.current) busy.current = false;
      }
    },
    [filter, search],
  );

  const refresh = useCallback(() => {
    if (busy.current) return;
    setState((previous) => ({ ...previous, refreshing: true, errorCode: '', failed: null }));
    fetchFirst('refresh');
  }, [fetchFirst]);

  // "Réessayer": the first load again after an error, or the next page again after a failed one.
  const retry = useCallback(() => {
    if (busy.current) return;
    const { failed } = latest.current;
    if (failed === 'first') {
      setState((previous) => ({ ...INITIAL, counts: previous.counts }));
      fetchFirst('initial');
    } else if (failed === 'refresh') {
      setState((previous) => ({ ...previous, refreshing: true, errorCode: '', failed: null }));
      fetchFirst('refresh');
    } else {
      void loadMore(true);
    }
  }, [fetchFirst, loadMore]);

  // Moves a report to a new status (PATCH). On success the list is loaded again, so the report goes to
  // the right filter and the counts are right. A failure is thrown as the ApiError, for the sheet.
  const changeStatus = useCallback(
    async (id: string, status: RequestableStatus, note: string) => {
      const trimmed = note.trim();
      await api.patch(`/api/admin/reports/${encodeURIComponent(id)}`, {
        status,
        ...(trimmed === '' ? {} : { adminNote: trimmed }),
      });
      busy.current = false;
      setState((previous) => ({ ...previous, refreshing: true, errorCode: '', failed: null }));
      fetchFirst('refresh');
    },
    [fetchFirst],
  );

  return { ...state, loadMore, refresh, retry, changeStatus };
}
