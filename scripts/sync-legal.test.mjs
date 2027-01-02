import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The app bundles docs/legal/*.md through mobile/src/components/legal/legal-text.ts (made by
// scripts/sync-legal.mjs). This fails when someone edits a Markdown file and forgets to run the script.
const { LEGAL_TEXT } = await import(
  new URL('../mobile/src/components/legal/legal-text.ts', import.meta.url).href
);

for (const kind of ['privacy', 'terms']) {
  for (const language of ['fr', 'ar', 'en']) {
    test(`${kind}-${language}.md is the text bundled in the app`, () => {
      const file = fileURLToPath(new URL(`../docs/legal/${kind}-${language}.md`, import.meta.url));
      const markdown = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
      assert.equal(LEGAL_TEXT[kind][language], markdown, 'run: node scripts/sync-legal.mjs');
    });
  }
}
