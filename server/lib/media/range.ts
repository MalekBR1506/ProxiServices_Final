// The HTTP `Range` header of a file answer ("bytes=0-1", "bytes=5-", "bytes=-10"). iOS cannot play an
// m4a without it (AVPlayer asks for byte ranges). Only one range is understood, which is what players
// send.

export type ByteRange = { start: number; end: number };

// null: no Range header, or one this server does not handle (the whole file is sent, status 200).
// 'unsatisfiable': the range is outside of the file (status 416).
export function parseRange(
  header: string | null,
  size: number,
): ByteRange | 'unsatisfiable' | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (match === null) return null;
  const [, first, last] = match;
  if (first === '' && last === '') return null;

  // "bytes=-10": the last 10 bytes.
  const suffix = first === '';
  if (suffix && Number(last) === 0) return 'unsatisfiable';
  const start = suffix ? Math.max(0, size - Number(last)) : Number(first);
  const end = suffix || last === '' ? size - 1 : Math.min(Number(last), size - 1);
  if (!(start >= 0 && start <= end && start < size)) return 'unsatisfiable';
  return { start, end };
}
