import { useEffect } from 'react';

import { useAuth } from '@/lib/auth';
import { useAppLocale } from '@/lib/locale';

import { syncLanguage } from './language';

// Call it once, in the root navigator (inside AuthProvider): when somebody is logged in, and each
// time the language changes, the server is told. Every hook is on its own line (React Compiler).
export function useSyncLanguage(): void {
  const { user } = useAuth();
  const locale = useAppLocale();
  const userId = user?.id ?? null;

  useEffect(() => {
    if (userId) void syncLanguage(locale);
  }, [userId, locale]);
}
