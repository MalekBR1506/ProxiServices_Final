import fs from 'node:fs';
import path from 'node:path';

// The shared UI (components/ui) and the bio counter must follow the reading direction: no physical
// left / right in a style (use start / end, alignSelf, or a row that flips by itself). `hitSlop` is
// allowed: it only takes left / right and is the same on both sides here.

const SRC = path.resolve(__dirname, '..');
const FILES = [
  ...fs
    .readdirSync(path.join(SRC, 'components/ui'))
    .filter((name) => name.endsWith('.tsx') || name.endsWith('.ts'))
    .map((name) => `components/ui/${name}`),
  'components/provider/BioField.tsx',
];

const PHYSICAL =
  /\b(left|right)\s*:|textAlign:\s*'(left|right)'|\b(margin|padding|border)(Left|Right)\b/;

describe('right to left in the shared UI', () => {
  it('reads the files it is meant to read', () => {
    expect(FILES.length).toBeGreaterThan(10);
  });

  it.each(FILES)('%s has no physical left or right in a style', (file) => {
    const lines = fs.readFileSync(path.join(SRC, file), 'utf8').split('\n');
    const bad = lines
      .map((text, index) => ({ text, line: index + 1 }))
      .filter(
        ({ text }) =>
          PHYSICAL.test(text) && !/hitSlop|^\s*(left|right): \(minTouchTarget/.test(text),
      )
      .map(({ line, text }) => `${file}:${line} ${text.trim()}`);
    expect(bad).toEqual([]);
  });

  it('puts the character counter of the bio at the end of the field (alignSelf, not textAlign)', () => {
    const text = fs.readFileSync(path.join(SRC, 'components/provider/BioField.tsx'), 'utf8');
    expect(text).toContain("alignSelf: 'flex-end'");
    expect(text).not.toContain("textAlign: 'right'");
  });
});
