import { useEffect, useState } from 'react';

export const NOTICE_MS = 5000;

// A good news that goes away by itself ("Un nouveau code vous a été envoyé.").
export function useTransientNotice() {
  const [notice, setNotice] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (notice === undefined) return;
    const timer = setTimeout(() => setNotice(undefined), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  return [notice, setNotice] as const;
}
