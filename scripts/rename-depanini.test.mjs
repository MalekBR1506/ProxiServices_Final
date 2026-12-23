import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import {
  APP_JSON_PATH,
  applyAppJson,
  isSkippedFile,
  isDatabaseNameLine,
  isStorageKeyLine,
  keptReason,
  plan,
  planFile,
  renamePath,
  renameText,
  rewrite,
} from './rename-depanini.mjs';

const script = fileURLToPath(new URL('./rename-depanini.mjs', import.meta.url));

test('renames the three spellings of the name', () => {
  assert.equal(renameText('ProxiService is the app'), 'Depanini is the app');
  assert.equal(renameText('Proxi Service API'), 'Depanini API');
  assert.equal(renameText('proxiservice-api and PROXISERVICE_URL'), 'depanini-api and DEPANINI_URL');
});

test('renames the demo emails', () => {
  assert.equal(renameText("email: 'client@proxiservice.tn'"), "email: 'client@depanini.tn'");
  assert.equal(renameText('Client@ProxiService.tn'), 'Client@Depanini.tn');
});

test('keeps the name of the GitHub repository, so links keep working', () => {
  const url = 'https://github.com/MalekBR1506/ProxiServices_Final/pull/1';
  assert.equal(renameText(url), url);
  assert.equal(renameText('C:\\projects\\Proxi_Services_Final and ProxiService'), 'C:\\projects\\Proxi_Services_Final and Depanini');
});

test('never touches .env files, lock files, applied migrations, generated or binary files', () => {
  for (const path of [
    'server/.env',
    'server/.env.test',
    'server/.env.example',
    'mobile/package-lock.json',
    'package-lock.json',
    'server/prisma/migrations/20261201000000_init/migration.sql',
    'server/app/generated/prisma/client.ts',
    'mobile/node_modules/x/index.js',
    'mobile/assets/logo.png',
    'scripts/rename-depanini.mjs',
  ]) {
    assert.ok(isSkippedFile(path), path);
  }
  for (const path of ['server/prisma/seed.ts', 'docs/database.md', 'mobile/app.json', 'AGENTS.md']) {
    assert.equal(isSkippedFile(path), null, path);
  }
});

test('leaves the storage keys of the phone alone, and says so', () => {
  assert.ok(isStorageKeyLine("export const TOKEN_KEY = 'proxiservice.token';"));
  assert.ok(isStorageKeyLine('export const LANGUAGE_KEY = "proxiservice.language";'));
  assert.ok(!isStorageKeyLine("scheme: 'proxiservice'"));
  const plan1 = planFile(
    'mobile/src/lib/session.ts',
    "export const TOKEN_KEY = 'proxiservice.token';\nconst name = 'ProxiService';\n",
  );
  assert.equal(plan1.kept.length, 1);
  assert.equal(plan1.changes.length, 1);
  assert.equal(
    rewrite("export const TOKEN_KEY = 'proxiservice.token';\nconst name = 'ProxiService';"),
    "export const TOKEN_KEY = 'proxiservice.token';\nconst name = 'Depanini';",
  );
});

test('renames the skill folders and files', () => {
  assert.equal(
    renamePath('.claude/skills/proxiservice-api/SKILL.md'),
    '.claude/skills/depanini-api/SKILL.md',
  );
  assert.equal(renamePath('docs/database.md'), 'docs/database.md');
});

test('a file without the name has no change', () => {
  const result = planFile('docs/other.md', 'Nothing here\nTunis\n');
  assert.deepEqual(result.changes, []);
  assert.deepEqual(result.kept, []);
});

test('plan lists the lines before and after', () => {
  const [entry] = plan(['AGENTS.md'], () => '# ProxiService: instructions\nOk\n');
  assert.deepEqual(entry.changes, [
    { line: 1, before: '# ProxiService: instructions', after: '# Depanini: instructions' },
  ]);
});

test('--dry-run changes nothing: the working tree is the same before and after', () => {
  const before = execFileSync('git', ['status', '--porcelain']).toString();
  const out = execFileSync('node', [script, '--dry-run']).toString();
  const after = execFileSync('git', ['status', '--porcelain']).toString();
  assert.match(out, /Nothing was changed/);
  assert.equal(after, before);
});

test('no flag is a dry run too', () => {
  const out = execFileSync('node', [script]).toString();
  assert.match(out, /Dry run/);
});

test('keeps the names of the databases, the Expo slug and scheme and the package names', () => {
  for (const line of [
    'MARIADB_DATABASE: proxiservice_test',
    'DATABASE_URL: mysql://root:root@127.0.0.1:3306/proxiservice_test',
    'DATABASE_URL="mysql://root:@localhost:3306/proxiservice"',
    '   CREATE DATABASE proxiservice CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;',
    "echo 'ALTER DATABASE proxiservice_test CHARACTER SET utf8mb4;'",
    '2. The `proxiservice` database exists (phpMyAdmin, left column).',
    "expect(databaseName('mysql://root:@localhost:3306/proxiservice_test'))",
    "assertTestDatabase('mysql://root:@localhost:3306/test_proxiservice')",
  ]) {
    assert.ok(isDatabaseNameLine(line), line);
    assert.equal(keptReason('docs/database.md', line), 'database name', line);
  }
  assert.equal(keptReason('mobile/app.json', '    "slug": "proxiservice",'), 'expo slug or scheme');
  assert.equal(keptReason('mobile/app.json', '    "scheme": "proxiservice",'), 'expo slug or scheme');
  assert.equal(keptReason('package.json', '  "name": "proxiservice-root",'), 'package name');
  assert.equal(keptReason('server/package.json', '  "name": "proxiservice-server",'), 'package name');
});

test('renames the app name, the texts, the docs and the demo emails next to them', () => {
  for (const [path, line] of [
    ['mobile/app.json', '    "name": "ProxiService",'],
    ['docs/database.md', 'ProxiService uses Prisma with MariaDB.'],
    ['docs/database.md', '| Client   | `client@proxiservice.tn` | Owns the sample bookings |'],
    ['server/prisma/seed.ts', "email: 'admin@proxiservice.tn',"],
    ['AGENTS.md', '# ProxiService: instructions for AI agents'],
  ]) {
    assert.equal(keptReason(path, line), null, line);
  }
});

test('rewrite keeps the kept lines of a path and renames the rest', () => {
  const app = '{\n  "name": "ProxiService",\n  "slug": "proxiservice",\n  "scheme": "proxiservice"\n}';
  assert.equal(
    rewrite(app, 'mobile/app.json'),
    '{\n  "name": "Depanini",\n  "slug": "proxiservice",\n  "scheme": "proxiservice"\n}',
  );
});

// ---- The new look in app.json (docs/design/logo/README.md) ----

const OLD_APP_JSON = JSON.stringify({
  expo: {
    name: 'ProxiService',
    slug: 'proxiservice',
    icon: './assets/images/icon.png',
    scheme: 'proxiservice',
    android: {
      adaptiveIcon: {
        backgroundColor: '#E6F4FE',
        foregroundImage: './assets/images/android-icon-foreground.png',
        backgroundImage: './assets/images/android-icon-background.png',
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
    },
    plugins: [
      'expo-router',
      ['expo-splash-screen', { backgroundColor: '#208AEF', image: './assets/images/splash-icon.png', imageWidth: 76 }],
      'expo-video',
    ],
  },
});

test('app.json: name, icon, adaptive icon with the themed icon and the terracotta background', () => {
  const { expo } = JSON.parse(applyAppJson(OLD_APP_JSON));
  assert.equal(expo.name, 'Depanini');
  assert.equal(expo.icon, './assets/images/depanini-icon.png');
  assert.deepEqual(expo.android.adaptiveIcon, {
    foregroundImage: './assets/images/depanini-adaptive-icon.png',
    monochromeImage: './assets/images/depanini-adaptive-icon-monochrome.png',
    backgroundColor: '#B5562F',
  });
  assert.equal(expo.android.predictiveBackGestureEnabled, false);
  assert.equal(expo.web.favicon, './assets/images/depanini-favicon.png');
});

test('app.json: the splash plugin is replaced in place, the notification plugin is added', () => {
  const { expo } = JSON.parse(applyAppJson(OLD_APP_JSON));
  assert.deepEqual(
    expo.plugins.map((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin)),
    ['expo-router', 'expo-splash-screen', 'expo-video', 'expo-notifications'],
  );
  const splash = expo.plugins[1][1];
  assert.equal(splash.image, './assets/images/depanini-splash-icon.png');
  assert.equal(splash.imageWidth, 220);
  assert.equal(splash.resizeMode, 'contain');
  assert.equal(splash.backgroundColor, '#B5562F');
  assert.deepEqual(splash.dark, { image: './assets/images/depanini-splash-icon.png', backgroundColor: '#B5562F' });
  assert.deepEqual(expo.plugins[3], [
    'expo-notifications',
    { icon: './assets/images/depanini-notification-icon.png', color: '#B5562F' },
  ]);
});

test('app.json: the slug and the scheme stay, and applying twice gives the same file', () => {
  const once = applyAppJson(OLD_APP_JSON);
  const { expo } = JSON.parse(once);
  assert.equal(expo.slug, 'proxiservice');
  assert.equal(expo.scheme, 'proxiservice');
  assert.equal(applyAppJson(once), once);
});

test('app.json: an existing notification plugin is replaced, not doubled', () => {
  const text = JSON.stringify({ expo: { plugins: [['expo-notifications', { color: '#000000' }]] } });
  const { expo } = JSON.parse(applyAppJson(text));
  assert.equal(expo.plugins.filter((p) => p[0] === 'expo-notifications').length, 1);
  assert.equal(expo.plugins.find((p) => p[0] === 'expo-notifications')[1].color, '#B5562F');
});

test('every image that app.json will use is in mobile/assets/images/ already', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const { expo } = JSON.parse(applyAppJson(OLD_APP_JSON));
  const paths = [
    expo.icon,
    expo.android.adaptiveIcon.foregroundImage,
    expo.android.adaptiveIcon.monochromeImage,
    expo.web.favicon,
    expo.plugins[1][1].image,
    expo.plugins[3][1].icon,
  ];
  for (const path of paths) assert.ok(existsSync(`${root}mobile/${path.slice(2)}`), path);
});

test('--dry-run does not touch mobile/app.json', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const before = readFileSync(`${root}${APP_JSON_PATH}`, 'utf8');
  execFileSync('node', [script, '--dry-run'], { cwd: root, encoding: 'utf8' });
  assert.equal(readFileSync(`${root}${APP_JSON_PATH}`, 'utf8'), before);
});
