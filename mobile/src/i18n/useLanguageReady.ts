import { useEffect, useState } from 'react';

import { applySavedLanguage } from './index';

// True once the saved language (if any) has been applied. The root layout keeps the splash screen up
// until then, so the app never shows a first screen in the phone language and then jumps to the saved one.
export function useLanguageReady(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void applySavedLanguage().then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  return ready;
}
