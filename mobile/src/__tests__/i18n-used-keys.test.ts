import fs from 'node:fs';
import path from 'node:path';

import fr from '@/i18n/fr.json';

// Every text asked with t('some.key') must exist: a key that is nowhere shows the key itself to the
// user. Only keys written as a plain string are checked (not `t(`a.${b}`)`).

const SRC = path.resolve(__dirname, '..');

type Tree = { [key: string]: string | Tree };

function keysOf(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([name, value]) => {
    const key = prefix === '' ? name : `${prefix}.${name}`;
    return typeof value === 'string' ? [key] : keysOf(value, key);
  });
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const known = new Set(
  keysOf(fr as Tree).map((key) => key.replace(/_(zero|one|two|few|many|other)$/, '')),
);

describe('the keys used in the code', () => {
  it('all exist in fr.json (and so, by the parity test, in ar.json and en.json)', () => {
    const missing: string[] = [];
    let checked = 0;
    for (const file of sourceFiles(SRC)) {
      const text = fs.readFileSync(file, 'utf8');
      for (const match of text.matchAll(
        /\b(?:i18n\.)?t\(\s*['"]([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)['"]/g,
      )) {
        checked += 1;
        if (!known.has(match[1])) {
          missing.push(`${path.relative(SRC, file).replace(/\\/g, '/')}: ${match[1]}`);
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
    expect(missing).toEqual([]);
  });
});
