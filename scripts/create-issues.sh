#!/usr/bin/env bash
# Creates the GitHub issues of the tracker from scripts/issues.json (one issue per tracker task).
#
#   bash scripts/create-issues.sh             DRY RUN (default): checks everything, prints a summary,
#                                             changes nothing on GitHub
#   bash scripts/create-issues.sh --apply     creates the missing labels and the missing issues
#
# Needs: bash, node (24) and the GitHub CLI `gh`, logged in (`gh auth status`) with access to the repo.
#
# It is safe to run again: an issue whose title already exists (open or closed) is skipped, and a
# label that already exists is left as it is. It stops at the first error.
#
# Each entry of scripts/issues.json has: id, title, assignee, milestone, labels, body. The milestone
# and the assignee must already exist (milestones in the repo, assignee = a collaborator).
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

mode="dry-run"
case "${1:-}" in
  "") ;;
  --dry-run) ;;
  --apply) mode="apply" ;;
  *)
    echo "Usage: bash scripts/create-issues.sh [--dry-run | --apply]" >&2
    exit 2
    ;;
esac

for tool in node gh; do
  if ! command -v "$tool" > /dev/null 2>&1; then
    echo "'$tool' is not installed or not on the PATH." >&2
    exit 2
  fi
done

if ! gh auth status > /dev/null 2>&1; then
  echo "gh is not logged in. Run: gh auth login" >&2
  exit 2
fi

ISSUES_FILE="scripts/issues.json" MODE="$mode" node --input-type=module - << 'NODE'
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const apply = process.env.MODE === 'apply';

// Colour and description of every label this script may create. Unknown labels get a grey default.
const LABELS = {
  task: ['0E8A16', 'Planned work item'],
  'phase 0': ['C5DEF5', 'Tracker phase 0'],
  'phase 1': ['BFD4F2', 'Tracker phase 1'],
  'phase 2': ['A2C4F0', 'Tracker phase 2'],
  'phase 3': ['7FA9E6', 'Tracker phase 3'],
  'area: mobile': ['1D76DB', 'Expo app (mobile/)'],
  'area: server': ['5319E7', 'Next.js API (server/)'],
  'area: docs': ['0075CA', 'Documentation and design'],
  'area: ci/release': ['FBCA04', 'CI, tooling and releases'],
};

function gh(args, options = {}) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options });
}

function ghLines(args) {
  return gh(args)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function fail(message) {
  console.error(`\nERROR: ${message}`);
  process.exit(1);
}

// 1. Read and validate the file.
let issues;
try {
  issues = JSON.parse(readFileSync(process.env.ISSUES_FILE, 'utf8'));
} catch (error) {
  fail(`cannot read ${process.env.ISSUES_FILE}: ${error.message}`);
}
if (!Array.isArray(issues) || issues.length === 0) fail('issues.json must be a non-empty array');

const problems = [];
const seenIds = new Set();
const seenTitles = new Set();
for (const [index, issue] of issues.entries()) {
  const where = `item ${index + 1} (${issue?.id ?? '?'})`;
  for (const field of ['id', 'title', 'assignee', 'milestone', 'body']) {
    if (typeof issue[field] !== 'string' || issue[field].trim() === '') problems.push(`${where}: missing "${field}"`);
  }
  if (!Array.isArray(issue.labels) || issue.labels.length === 0) problems.push(`${where}: "labels" must be a non-empty array`);
  if (issue.title && issue.id && !issue.title.startsWith(`[${issue.id}] `)) problems.push(`${where}: the title must start with "[${issue.id}] "`);
  if (seenIds.has(issue.id)) problems.push(`${where}: duplicate id`);
  if (seenTitles.has(issue.title)) problems.push(`${where}: duplicate title`);
  seenIds.add(issue.id);
  seenTitles.add(issue.title);
  if (/IMEN_LOGIN|YOUR_|TODO_LOGIN/.test(issue.assignee ?? '')) problems.push(`${where}: the assignee "${issue.assignee}" is still a placeholder`);
}
if (problems.length > 0) fail(`issues.json is not valid:\n  - ${problems.join('\n  - ')}`);

// 2. Read the state of the repository.
const repo = gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim();
const existingLabels = new Set(ghLines(['api', '--paginate', `repos/${repo}/labels?per_page=100`, '--jq', '.[].name']).map((n) => n.toLowerCase()));
const milestones = new Set(ghLines(['api', '--paginate', `repos/${repo}/milestones?state=all&per_page=100`, '--jq', '.[].title']));
const collaborators = new Set(ghLines(['api', '--paginate', `repos/${repo}/collaborators?per_page=100`, '--jq', '.[].login']).map((n) => n.toLowerCase()));
const existingTitles = new Set(
  ghLines(['api', '--paginate', `repos/${repo}/issues?state=all&per_page=100`, '--jq', '.[] | select(.pull_request | not) | .title']),
);

// 3. Check the file against the repository.
const repoProblems = [];
for (const issue of issues) {
  if (!milestones.has(issue.milestone)) repoProblems.push(`${issue.id}: milestone "${issue.milestone}" does not exist in ${repo}`);
  if (!collaborators.has(issue.assignee.toLowerCase())) repoProblems.push(`${issue.id}: "${issue.assignee}" is not a collaborator of ${repo}`);
}
if (repoProblems.length > 0) fail(`the file does not match the repository:\n  - ${[...new Set(repoProblems)].join('\n  - ')}`);

const toSkip = issues.filter((issue) => existingTitles.has(issue.title));
const toCreate = issues.filter((issue) => !existingTitles.has(issue.title));
const wantedLabels = [...new Set(issues.flatMap((issue) => issue.labels))].sort();
const missingLabels = wantedLabels.filter((label) => !existingLabels.has(label.toLowerCase()));

// 4. Summary.
function table(title, values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  console.log(`\n${title}`);
  for (const [name, count] of [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    console.log(`  ${String(count).padStart(3)}  ${name}`);
  }
}

console.log(`Repository: ${repo}`);
console.log(`Mode:       ${apply ? 'APPLY (creates things on GitHub)' : 'DRY RUN (changes nothing)'}`);
console.log(`File:       ${process.env.ISSUES_FILE} (${issues.length} issues)`);
table('Issues per assignee', toCreate.map((issue) => issue.assignee));
table('Issues per milestone', toCreate.map((issue) => issue.milestone));
table('Issues per label', toCreate.flatMap((issue) => issue.labels));
console.log(`\nAlready on GitHub (skipped): ${toSkip.length}${toSkip.length ? ` (${toSkip.map((i) => i.id).join(', ')})` : ''}`);
console.log(`Issues to create:            ${toCreate.length}`);
console.log(`Labels to create:            ${missingLabels.length}${missingLabels.length ? ` (${missingLabels.join(', ')})` : ''}`);
console.log('Checks: every milestone exists, every assignee is a collaborator, no duplicate ids or titles.');

if (!apply) {
  console.log('\nDry run: nothing was changed. To create everything: bash scripts/create-issues.sh --apply');
  process.exit(0);
}

// 5. Apply.
for (const label of missingLabels) {
  const [color, description] = LABELS[label] ?? ['EDEDED', 'Tracker label'];
  gh(['label', 'create', label, '--repo', repo, '--color', color, '--description', description]);
  console.log(`label created: ${label}`);
}

const temp = mkdtempSync(join(tmpdir(), 'create-issues-'));
try {
  for (const [index, issue] of toCreate.entries()) {
    const bodyFile = join(temp, `${issue.id}.md`);
    writeFileSync(bodyFile, issue.body);
    const args = ['issue', 'create', '--repo', repo, '--title', issue.title, '--body-file', bodyFile, '--milestone', issue.milestone, '--assignee', issue.assignee];
    for (const label of issue.labels) args.push('--label', label);
    let url;
    try {
      url = gh(args).trim().split(/\r?\n/).pop();
    } catch (error) {
      fail(`could not create ${issue.id}: ${(error.stderr || error.message).toString().trim()}\n  Fix the problem and run the script again: issues already created are skipped.`);
    }
    console.log(`created ${String(index + 1).padStart(2)}/${toCreate.length}  ${issue.id}  ${url}`);
    // Stay well under GitHub's limit for creating content in a burst.
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.log(`\nDone: ${toCreate.length} issues created, ${toSkip.length} skipped.`);
NODE
