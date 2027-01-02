import fs from 'node:fs';
import path from 'node:path';

import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import { errorMessage, SERVER_ERROR_CODES } from '@/lib/error-messages';

// The API codes (`{ error: { code } }`) are read from the source of the server, so a code added there
// without a text here makes this test fail.
const SERVER = path.resolve(__dirname, '../../../server');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return ['node_modules', 'generated', '.next'].includes(entry.name) ? [] : sourceFiles(full);
    }
    return /\.ts$/.test(entry.name) ? [full] : [];
  });
}

function codesOfTheServer(): string[] {
  const found = new Set<string>();
  for (const dir of ['app', 'lib']) {
    for (const file of sourceFiles(path.join(SERVER, dir))) {
      const text = fs.readFileSync(file, 'utf8');
      for (const match of text.matchAll(/code: '([A-Z][A-Z_]+)'/g)) found.add(match[1]);
      // authError(status, 'CODE', 'message')
      for (const match of text.matchAll(/authError\(\s*\d+,\s*'([A-Z][A-Z_]+)'/g))
        found.add(match[1]);
    }
  }
  return [...found].sort();
}

describe('the error codes of the server', () => {
  const codes = codesOfTheServer();

  it('finds the codes of the server (so this test can not pass by reading nothing)', () => {
    expect(codes.length).toBeGreaterThanOrEqual(19);
    expect(codes).toContain('SLOT_TAKEN');
    expect(codes).toContain('FORBIDDEN');
  });

  it('has a text for every code, except the two that already had one', () => {
    const own = new Set<string>(SERVER_ERROR_CODES);
    const missing = codes.filter((code) => code !== 'RATE_LIMITED' && !own.has(code));
    expect(missing).toEqual([]);
  });

  it.each([
    ['fr', fr],
    ['ar', ar],
    ['en', en],
  ])('has a non-empty text in %s for each code', (_language, dictionary) => {
    const texts = dictionary.errors.codes as Record<string, string>;
    for (const code of SERVER_ERROR_CODES) {
      expect(typeof texts[code]).toBe('string');
      expect(texts[code].trim().length).toBeGreaterThan(0);
    }
    expect(Object.keys(texts).sort()).toEqual([...SERVER_ERROR_CODES].sort());
  });

  it('gives the French text of a code and a generic text for an unknown one', () => {
    expect(errorMessage('SLOT_TAKEN')).toBe(
      "Ce créneau vient d'être pris. Choisissez un autre horaire.",
    );
    expect(errorMessage('A_CODE_OF_THE_FUTURE')).toBe('Une erreur est survenue.');
  });
});
