import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLIENT_EMAIL, parseArgs, percentile, summarize } from './load-test.mjs';

test('percentile uses the nearest rank', () => {
  const sorted = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  assert.equal(percentile(sorted, 50), 50);
  assert.equal(percentile(sorted, 95), 100);
  assert.equal(percentile(sorted, 99), 100);
  assert.equal(percentile([], 95), 0);
  assert.equal(percentile([7], 99), 7);
});

test('summarize leaves errors and limited calls out of the times', () => {
  const result = summarize([
    { ms: 100 },
    { ms: 300 },
    { ms: 5000, error: true },
    { ms: 2, limited: true },
  ]);
  assert.equal(result.calls, 4);
  assert.equal(result.avg, 200);
  assert.equal(result.errors, 1);
  assert.equal(result.limited, 1);
  assert.equal(result.p99, 300);
});

test('parseArgs has defaults and reads the options', () => {
  assert.deepEqual(
    { users: parseArgs([]).users, duration: parseArgs([]).duration, base: parseArgs([]).base },
    { users: 10, duration: 30, base: 'http://localhost:3000' },
  );
  const options = parseArgs([
    '--users',
    '50',
    '--duration',
    '20',
    '--base',
    'http://127.0.0.1:3010/',
  ]);
  assert.equal(options.users, 50);
  assert.equal(options.duration, 20);
  assert.equal(options.base, 'http://127.0.0.1:3010');
});

test('parseArgs refuses a bad option, a bad number and a server that is not local', () => {
  assert.throws(() => parseArgs(['--nope']), /Unknown option/);
  assert.throws(() => parseArgs(['--users', 'abc']), /number/);
  assert.throws(() => parseArgs(['--users', '0']), /whole number/);
  assert.throws(() => parseArgs(['--base', 'https://api.example.com']), /only localhost/);
  assert.equal(
    parseArgs(['--base', 'https://api.example.com', '--allow-remote']).allowRemote,
    true,
  );
});

test('the load accounts have their own domain, never a real one', () => {
  assert.equal(CLIENT_EMAIL(7), 'load-client-0007@load.test');
});
