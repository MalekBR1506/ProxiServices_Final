import { useEffect, useState } from 'react';

// The value, `delay` ms after it stopped changing (for the search field: one request per pause in
// the typing, not one per letter).
export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
