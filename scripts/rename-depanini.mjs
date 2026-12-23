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
// Only the name of the app, the texts, the docs, the skills and the demo emails are renamed. Lines that
// are reported ("KEPT") and left as they are, until after the demo:
//   - the storage keys of the phone (`proxiservice.token`, `proxiservice.language`...): renaming a key
//     logs every user out and forgets their language. Before renaming them, the app must read the old
//     key once, copy the value to the new key and delete the old one (SecureStore and AsyncStorage).
//     Do that in a separate PR;
//   - the names of the databases (`proxiservice`, `proxiservice_test`, `proxiservice_review`...): every
//     `.env` and every local database uses them;
//   - the Expo `slug` and `scheme` of mobile/app.json (links and the Expo project), and the `name` of a
//     package.json.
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

// The new look of the app in mobile/app.json (docs/design/logo/README.md): the name, the icon, the Android
// adaptive icon (with the themed icon and a terracotta background), the splash screen and the icon of the
// notifications. The image files are already in mobile/assets/images/ with the prefix `depanini-`; they
// are used only when the script runs with --apply. The slug and the scheme are not touched.
export const APP_JSON_PATH = 'mobile/app.json';
const BRAND = '#B5562F';
const IMAGES = './assets/images';

function pluginName(entry) {
  return Array.isArray(entry) ? entry[0] : entry;
}

// Replaces the plugin of this name (or adds it at the end), keeping the order of the others.
function withPlugin(plugins, name, entry) {
  const list = Array.isArray(plugins) ? [...plugins] : [];
  const index = list.findIndex((item) => pluginName(item) === name);
  if (index === -1) list.push(entry);
  else list[index] = entry;
  return list;
}

// The content of app.json with the new look. A pure function: the text in, the text out.
export function applyAppJson(text) {
  const json = JSON.parse(text);
  const expo = json.expo ?? {};
  expo.name = 'Depanini';
  expo.icon = `${IMAGES}/depanini-icon.png`;
  expo.android = {
    ...expo.android,
    adaptiveIcon: {
      foregroundImage: `${IMAGES}/depanini-adaptive-icon.png`,
      monochromeImage: `${IMAGES}/depanini-adaptive-icon-monochrome.png`,
      backgroundColor: BRAND,
    },
  };
  expo.web = { ...expo.web, favicon: `${IMAGES}/depanini-favicon.png` };
  let plugins = withPlugin(expo.plugins, 'expo-splash-screen', [
    'expo-splash-screen',
    {
      image: `${IMAGES}/depanini-splash-icon.png`,
      imageWidth: 220,
      resizeMode: 'contain',
      backgroundColor: BRAND,
      dark: { image: `${IMAGES}/depanini-splash-icon.png`, backgroundColor: BRAND },
    },
  ]);
  plugins = withPlugin(plugins, 'expo-notifications', [
    'expo-notifications',
    { icon: `${IMAGES}/depanini-notification-icon.png`, color: BRAND },
  ]);
  expo.plugins = plugins;
  json.expo = expo;
  return `${JSON.stringify(json, null, 2)}\n`;
}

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

// A line that holds the name of a database: `proxiservice`, `proxiservice_test`, `proxiservice_review`.
export function isDatabaseNameLine(line) {
  return (
    /\bproxiservice_(test|review\w*)\b|\btest_proxiservice\b/i.test(line) ||
    /mysql:\/\/\S*\/proxiservice\b/i.test(line) ||
    /\b(CREATE|ALTER|DROP|USE)\s+DATABASE\s+(IF (NOT )?EXISTS\s+)?`?proxiservice\b/i.test(line) ||
    /\bMARIADB_DATABASE\b/.test(line) ||
    /`proxiservice` database|database `?"?proxiservice\b/i.test(line)
  );
}

// Why a line is left as it is, or null when it is renamed.
export function keptReason(path, line) {
  if (isStorageKeyLine(line)) return 'storage key';
  if (isDatabaseNameLine(line)) return 'database name';
  if (path === 'mobile/app.json' && /"(slug|scheme)"\s*:/.test(line)) return 'expo slug or scheme';
  if (/(^|\/)package\.json$/.test(path) && /"name"\s*:/.test(line)) return 'package name';
  return null;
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
    const reason = keptReason(path, line);
    if (reason) {
      kept.push({ line: index + 1, text: line.trim(), reason });
      return;
    }
    const next = renameText(line);
    if (next !== line) changes.push({ line: index + 1, before: line.trim(), after: next.trim() });
  });
  return { path, skipped: null, changes, kept, newPath: renamePath(path) };
}

// The content of a file with every line renamed except the lines that are kept (see keptReason).
export function rewrite(content, path = '') {
  return content
    .split('\n')
    .map((line) => (keptReason(path, line) ? line : renameText(line)))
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
      for (const kept of entry.kept) console.log(`    KEPT (${kept.reason}) line ${kept.line}: ${kept.text}`);
    }
    const s = summary(entries);
    console.log(
      `\n${APP_JSON_PATH}: with --apply the name, the icon, the adaptive icon, the splash screen and the notification icon change too.\nDry run: ${s.files} file(s), ${s.lines} line(s), ${s.renamedPaths} path(s) to rename, ${s.keptKeys} line(s) kept (storage keys, database names, Expo slug and scheme, package names). Nothing was changed. Use --apply to do it.`,
    );
    return 0;
  }

  for (const entry of touched) {
    if (entry.changes.length > 0) {
      writeFileSync(entry.path, rewrite(readFileSync(entry.path, 'utf8'), entry.path));
    }
  }
  // The new icon, splash and notification icon (only here, never in a dry run).
  if (existsSync(APP_JSON_PATH)) {
    writeFileSync(APP_JSON_PATH, applyAppJson(readFileSync(APP_JSON_PATH, 'utf8')));
  }
  // Deepest paths first, so a renamed folder does not hide its files.
  const moves = touched.filter((e) => e.newPath !== e.path).sort((a, b) => b.path.length - a.path.length);
  for (const entry of moves) {
    if (!existsSync(entry.path)) continue;
    const target = join(dirname(entry.path), basename(entry.newPath));
    execFileSync('git', ['mv', entry.path, target]);
  }
  console.log('Done. Now run `npm install` in server/ and mobile/ to refresh the lock files, `npm run format` in mobile/ (app.json), and, after the demo, write the migration of the storage keys that were left alone (see the KEPT lines of the dry run).');
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exit(main(process.argv.slice(2)));
}
