import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findAiLines, stripAiLines } from './strip-ai-trailers.mjs';

const script = fileURLToPath(new URL('./strip-ai-trailers.mjs', import.meta.url));

test('removes an AI co-author line and trims trailing blank lines', () => {
  const msg = 'feat: add thing\n\nbody text\n\nCo-Authored-By: Claude <noreply@anthropic.com>\n';
  assert.equal(stripAiLines(msg), 'feat: add thing\n\nbody text\n');
});

test('is case-insensitive and covers every listed tool', () => {
  for (const tool of ['Copilot', 'cursor', 'OpenAI', 'Codex', 'ChatGPT', 'Gemini', 'Windsurf']) {
    assert.deepEqual(
      findAiLines(`co-authored-by: ${tool} Agent <bot@example.com>`).length,
      1,
      tool,
    );
  }
});

test('keeps human co-authors', () => {
  const msg = 'fix: bug\n\nCo-authored-by: Rania Bouali <rania@example.com>\n';
  assert.equal(stripAiLines(msg), msg);
  assert.deepEqual(findAiLines(msg), []);
});

test('removes Claude-Session, Made-with and Generated with lines', () => {
  const msg = [
    'docs: update',
    '',
    'Claude-Session: https://example.com/s/1',
    'Made-with: Cursor',
    'Generated with Copilot',
    '🤖 Generated with Claude Code',
    '',
  ].join('\n');
  assert.equal(stripAiLines(msg), 'docs: update\n');
  assert.equal(findAiLines(msg).length, 4);
});

test('keeps Windows line endings', () => {
  const msg = 'chore: x\r\n\r\nCo-Authored-By: Claude <a@b.c>\r\n';
  assert.equal(stripAiLines(msg), 'chore: x\r\n');
});

test('leaves a clean message unchanged', () => {
  const msg = 'chore: pin node 24 with nvmrc and engines\n';
  assert.equal(stripAiLines(msg), msg);
});

test('--check exits 1 and lists the offending lines', () => {
  const bad = spawnSync(process.execPath, [script, '--check'], {
    input: 'feat: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>\n',
    encoding: 'utf8',
  });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Co-Authored-By: Claude/);

  const good = spawnSync(process.execPath, [script, '--check'], {
    input: 'feat: x\n\nCo-authored-by: Imen <imen@example.com>\n',
    encoding: 'utf8',
  });
  assert.equal(good.status, 0);
});

test('file mode rewrites the commit message file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'strip-ai-'));
  const file = join(dir, 'COMMIT_EDITMSG');
  try {
    writeFileSync(file, 'feat: y\n\nCo-Authored-By: Copilot <c@github.com>\n');
    const result = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.equal(readFileSync(file, 'utf8'), 'feat: y\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('without arguments prints usage and exits 2', () => {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(result.status, 2);
});
