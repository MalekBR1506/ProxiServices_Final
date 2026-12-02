import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const issues = JSON.parse(readFileSync(new URL('./issues.json', import.meta.url), 'utf8'));

// Only the three project members may be assigned.
const ASSIGNEES = new Set(['MalekBR1506', 'RaniaBouali', 'Imen-source']);
const MILESTONES = new Set(['v0.1.0', 'v0.2.0', 'v1.0.0']);

test('issues.json is a non-empty list', () => {
  assert.ok(Array.isArray(issues));
  assert.ok(issues.length > 0);
});

test('every issue has all its fields', () => {
  for (const issue of issues) {
    for (const field of ['id', 'title', 'assignee', 'milestone', 'body']) {
      assert.equal(typeof issue[field], 'string', `${issue.id}: ${field}`);
      assert.notEqual(issue[field].trim(), '', `${issue.id}: ${field} is empty`);
    }
    assert.ok(Array.isArray(issue.labels) && issue.labels.length > 0, `${issue.id}: labels`);
    assert.ok(issue.labels.includes('task'), `${issue.id}: missing the "task" label`);
  }
});

test('ids and titles are unique, and each title starts with its id', () => {
  assert.equal(new Set(issues.map((i) => i.id)).size, issues.length, 'duplicate id');
  assert.equal(new Set(issues.map((i) => i.title)).size, issues.length, 'duplicate title');
  for (const issue of issues) {
    assert.ok(
      issue.title.startsWith(`[${issue.id}] `),
      `${issue.id}: title must start with [${issue.id}]`,
    );
  }
});

test('assignees are the three project members, with no placeholder left', () => {
  for (const issue of issues) {
    assert.ok(ASSIGNEES.has(issue.assignee), `${issue.id}: unknown assignee "${issue.assignee}"`);
  }
});

test('milestones are the three release milestones', () => {
  for (const issue of issues) {
    assert.ok(
      MILESTONES.has(issue.milestone),
      `${issue.id}: unknown milestone "${issue.milestone}"`,
    );
  }
});

test('no body contains an AI attribution line or a secret', () => {
  const forbidden =
    /^(co-authored-by:|claude-session:|made-with:)|generated with (claude|cursor|copilot|chatgpt)|github_pat_|ghp_[A-Za-z0-9]{20}|sk-[A-Za-z0-9]{15}/im;
  for (const issue of issues) {
    assert.ok(!forbidden.test(issue.body), `${issue.id}: body has attribution or a secret`);
  }
});
