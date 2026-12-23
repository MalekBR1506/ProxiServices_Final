#!/usr/bin/env node
// Prepares the rename of the app from ProxiService to Depanini (M19). NOTHING is renamed unless you
// pass --apply. Plain Node, no dependencies.
//
//   node scripts/rename-depanini.mjs --dry-run          list what would change (default)
//   node scripts/rename-depanini.mjs --dry-run --json   the same, as JSON (one entry per file)
//   node scripts/rename-depanini.mjs --apply            really rewrite the files and rename the paths
//
// It works on the files that git tracks (`git ls-files`), so node_modules, build output and the
// generated Prisma client are never seen. It never touches:
//   - .env files (`.env`, `.env.test`, `.env.example`...): variable values must be changed by hand;
//   - package-lock.json files: run `npm install` after the rename to refresh them;
//   - server/prisma/migrations/: a migration that was applied must never change;
//   - binary files (images, fonts, videos...);
//   - the name of the GitHub repository (ProxiServices_Final, Proxi_Services_Final): links keep working.
// Lines that hold a storage key of the phone (`proxiservice.token`, `proxiservice.language`...) are
// reported ("KEPT") and left as they are: renaming a key logs every user out and forgets their language.
// Before renaming them, the app must read the old key once, copy the value to the new key and delete the
// old one (SecureStore and AsyncStorage). Do that in a separate PR.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// What is replaced, in this order: the longest and most specific names first.
export const RULES = [
  [/ProxiService/g, 'Depanini'],
  [/Proxi Service/g, 'Depanini'],
  [/PROXISERVICE/g, 'DEPANINI'],
  [/proxiservice/g, 'depanini'],
];

// Text that looks like the old name but must stay (the GitHub repository).
const PROTECTED = [/ProxiServices_Final/g, /Proxi_Services_Final/g];

const BINARY = /\.(png|jpe?g|gif|webp|ico|icns|mp4|mov|webm|mp3|wav|ttf|otf|woff2?|pdf|zip|gz|jks|keystore)$/i;

export function isSkippedFile(path) {
  const name = basename(path);
  if (name === '.env' || name.startsWith('.env.')) return 'env file';
  if (name === 'package-lock.json') return 'lock file';
  if (/(^|\/)server\/prisma\/migrations\//.test(path)) return 'applied migration';
  if (/(^|\/)(node_modules|generated)\//.test(path)) return 'generated or installed';
  if (path === 'scripts/rename-depanini.mjs' || path === 'scripts/rename-depanini.test.mjs') {
    return 'this script';
  }
  if (BINARY.test(path)) return 'binary file';
  return null;
}

// A line that holds a key of the phone storage (SecureStore, AsyncStorage): `'proxiservice.token'`.
export function isStorageKeyLine(line) {
  return /['"`]proxiservice\.[A-Za-z]+['"`]/.test(line);
}

// The text with the new name. Protected names are kept.
export function renameText(text) {
  const kept = [];
  let out = text;
  for (const pattern of PROTECTED) {
    out = out.replace(pattern, (match) => {
      kept.push(match);
      return `\u0000${kept.length - 1}\u0000`;
    });
  }
  for (const [pattern, replacement] of RULES) out = out.replace(pattern, replacement);
  return out.replace(/\u0000(\d+)\u0000/g, (_m, index) => kept[Number(index)]);
}

// A path with the new name (skill folders: `.claude/skills/proxiservice-api` -> `depanini-api`).
export function renamePath(path) {
  return path
    .split('/')
    .map((part) => (/proxi/i.test(part) && !PROTECTED.some((p) => new RegExp(p.source).test(part)) ? renameText(part) : part))
    .join('/');
}

// What would change in one file: the lines (renamed) and the storage-key lines that are left alone.
export function planFile(path, content) {
  const skipped = isSkippedFile(path);
  if (skipped) return { path, skipped, changes: [], kept: [] };
  if (content.includes('\u0000')) return { path, skipped: 'binary file', changes: [], kept: [] };
  const changes = [];
  const kept = [];
  const lines = content.split('\n');
  lines.forEach((line, index) => {
    if (!/proxi/i.test(line)) return;
    if (isStorageKeyLine(line)) {
      kept.push({ line: index + 1, text: line.trim() });
      return;
    }
    const next = renameText(line);
    if (next !== line) changes.push({ line: index + 1, before: line.trim(), after: next.trim() });
  });
  return { path, skipped: null, changes, kept, newPath: renamePath(path) };
}

// The content of a file with every line renamed except the storage-key lines.
export function rewrite(content) {
  return content
    .split('\n')
    .map((line) => (isStorageKeyLine(line) ? line : renameText(line)))
    .join('\n');
}

export function trackedFiles(cwd = process.cwd()) {
  return execFileSync('git', ['ls-files', '-z'], { cwd, maxBuffer: 64 * 1024 * 1024 })
    .toString('utf8')
    .split('\u0000')
    .filter(Boolean);
}

export function plan(files, read) {
  return files.map((path) => planFile(path, isSkippedFile(path) ? '' : read(path)));
}

function summary(entries) {
  const touched = entries.filter((e) => e.changes.length > 0 || (e.newPath && e.newPath !== e.path));
  return {
    files: touched.length,
    lines: touched.reduce((sum, e) => sum + e.changes.length, 0),
    renamedPaths: entries.filter((e) => e.newPath && e.newPath !== e.path).length,
    keptKeys: entries.reduce((sum, e) => sum + e.kept.length, 0),
  };
}

function main(args) {
  const apply = args.includes('--apply');
  const json = args.includes('--json');
  const files = trackedFiles();
  const entries = plan(files, (path) => {
    try {
      return readFileSync(path, 'utf8');
    } catch {
      return '';
    }
  });
  const touched = entries.filter(
    (e) => !e.skipped && (e.changes.length > 0 || e.kept.length > 0 || e.newPath !== e.path),
  );

  if (json) {
    console.log(JSON.stringify({ summary: summary(entries), files: touched }, null, 2));
    return 0;
  }
  if (!apply) {
    for (const entry of touched) {
      const move = entry.newPath !== entry.path ? `  ->  ${entry.newPath}` : '';
      console.log(`${entry.path}: ${entry.changes.length} line(s)${move}`);
      for (const kept of entry.kept) console.log(`    KEPT (storage key) line ${kept.line}: ${kept.text}`);
    }
    const s = summary(entries);
    console.log(
      `\nDry run: ${s.files} file(s), ${s.lines} line(s), ${s.renamedPaths} path(s) to rename, ${s.keptKeys} storage key line(s) left alone. Nothing was changed. Use --apply to do it.`,
    );
    return 0;
  }

  for (const entry of touched) {
    if (entry.changes.length > 0) {
      writeFileSync(entry.path, rewrite(readFileSync(entry.path, 'utf8')));
    }
  }
  // Deepest paths first, so a renamed folder does not hide its files.
  const moves = touched.filter((e) => e.newPath !== e.path).sort((a, b) => b.path.length - a.path.length);
  for (const entry of moves) {
    if (!existsSync(entry.path)) continue;
    const target = join(dirname(entry.path), basename(entry.newPath));
    execFileSync('git', ['mv', entry.path, target]);
  }
  console.log('Done. Now run `npm install` in server/ and mobile/ to refresh the lock files, and write the migration of the storage keys that were left alone (see the KEPT lines of the dry run).');
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exit(main(process.argv.slice(2)));
}
