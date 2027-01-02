// Node's fs and path, typed by hand: the app's tsconfig does not load the Node types.
type Entry = { name: string; isDirectory(): boolean };
const { readdirSync, readFileSync } = jest.requireActual<{
  readdirSync(path: string, options: { withFileTypes: true }): Entry[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('fs');
const { join, relative } = jest.requireActual<{
  join(...parts: string[]): string;
  relative(from: string, to: string): string;
}>('path');

// React Compiler is on. A component that calls `useTranslation();` without using its `t`, then shows a
// text read from a module object, keeps the language of its first render: the compiler sees no value
// that changes (docs/i18n-untranslated.md). Read the texts with the `t` of useTranslation()
// (`textsWith(t, keys)` in i18n/live.ts) instead.
//
// The files below still use the bare form and wait for their fix. This test fails when a new file adds
// it, so the list can only get shorter; remove a file from the list once it is fixed.
const STILL_BARE = [
  'app/(auth)/login.tsx',
  'app/(auth)/register.tsx',
  'components/auth/AccountSection.tsx',
  'components/ui/OfflineBanner.tsx',
  'components/ui/RouteErrorBoundary.tsx',
];

// mobile/src: the folder above this test file.
const SRC = join(expect.getState().testPath ?? '', '..', '..');
const BARE_CALL = /^\s*useTranslation\(\s*\);/m;

function filesWithBareCall(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__') found.push(...filesWithBareCall(path));
    } else if (/\.tsx?$/.test(entry.name) && BARE_CALL.test(readFileSync(path, 'utf8'))) {
      found.push(relative(SRC, path).split('\\').join('/'));
    }
  }
  return found;
}

describe('useTranslation(); without its t (the language would not change on screen)', () => {
  const found = filesWithBareCall(SRC).sort();

  it('is not added to any new file', () => {
    expect(found.filter((file) => !STILL_BARE.includes(file))).toEqual([]);
  });

  it('keeps the list up to date: a fixed file leaves the list', () => {
    expect(STILL_BARE.filter((file) => !found.includes(file))).toEqual([]);
  });
});
