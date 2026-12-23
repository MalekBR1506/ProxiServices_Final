import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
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
