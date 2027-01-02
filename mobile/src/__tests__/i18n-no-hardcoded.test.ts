import fs from 'node:fs';
import path from 'node:path';

import * as ts from 'typescript';

// A text the user reads must come from the dictionaries (t('key')), so it follows the language picker.
// This test reads every source file of the app and lists the texts written in the code: text between
// JSX tags, string props such as label / placeholder / title / accessibilityLabel / message, texts of
// Alert and toast calls, and the same properties in the TS tables of the screens.
//
// The texts that exist today are in i18n-baseline.json, so CI stays green. The list can only shrink:
//   - a NEW text in the code that is not in the list fails the test: put it in fr/ar/en.json;
//   - a text of the list that is no longer in the code also fails: remove it from the list.
// Do not add a line to the list for a new text. To rewrite the list after you translated some texts:
//   I18N_BASELINE_WRITE=1 npx jest i18n-no-hardcoded   (and read the diff: it must only remove lines)

const SRC = path.resolve(__dirname, '..');
const BASELINE = path.join(__dirname, 'i18n-baseline.json');

// Not for users: the UI kit page of the developers, and the names of the places (proper nouns).
const SKIPPED = [/^app\/\(app\)\/ui-kit\.tsx$/, /delegations\.ts$/];

const ATTRIBUTES =
  /^(label|placeholder|title|accessibilityLabel|accessibilityHint|subtitle|message|description|headerTitle|text|hint|helper|error|caption|name|emptyTitle|emptyText|cta|actionLabel)$/i;

// Looks like a sentence or a word a person reads: not an id, a path, a colour or a code.
function looksLikeText(value: string): boolean {
  const text = value.trim();
  if (text.length < 2 || !/[A-Za-zÀ-ÿ\u0600-\u06FF]/.test(text)) return false;
  if (/^[a-z][a-zA-Z0-9_.\-/:]*$/.test(text) && !/\s/.test(text)) return false;
  if (/^(#|\/|https?:|\.|@|rgba?|[a-z]+\.[a-z]+)/.test(text)) return false;
  return /\s|[À-ÿ]|^[A-Z][a-z]/.test(text) || /[\u0600-\u06FF]/.test(text);
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [full] : [];
  });
}

// "file | kind | text": no line number, so moving code does not change the list.
function findingsOf(file: string): string[] {
  const relative = path.relative(SRC, file).replace(/\\/g, '/');
  if (SKIPPED.some((pattern) => pattern.test(relative))) return [];
  const source = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const out: string[] = [];
  const add = (kind: string, text: string) =>
    out.push(`${relative} | ${kind} | ${text.replace(/\s+/g, ' ').trim().slice(0, 80)}`);
  // Inside t(...), String(...), a comparison or a request: a key, an id, not a text for the user.
  const insideCall = (node: ts.Node): boolean => {
    for (let up = node.parent; up; up = up.parent) {
      if (!ts.isCallExpression(up)) continue;
      const callee = up.expression.getText();
      if (
        /^(t|i18n\.t|tr|require|String|Error|console\.\w+|Symbol|Object\.\w+|JSON\.\w+)$/.test(
          callee,
        ) ||
        /\.(t|includes|startsWith|endsWith|test|replace|match|split|join|get|post|patch|put|delete|has|push|indexOf|localeCompare)$/.test(
          callee,
        )
      ) {
        return true;
      }
    }
    return false;
  };
  const isText = (node: ts.Node): node is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral =>
    ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
  const tableFile = /strings|Strings|locale|Locale|i18n\//.test(relative);

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      const text = node.getText().trim();
      if (text && looksLikeText(text)) add('jsx-text', text);
    } else if (
      ts.isJsxAttribute(node) &&
      node.initializer &&
      ts.isStringLiteral(node.initializer) &&
      ATTRIBUTES.test(node.name.getText()) &&
      looksLikeText(node.initializer.text)
    ) {
      add(`attr ${node.name.getText()}`, node.initializer.text);
    } else if (
      ts.isPropertyAssignment(node) &&
      ATTRIBUTES.test(node.name.getText()) &&
      isText(node.initializer) &&
      looksLikeText(node.initializer.text) &&
      !insideCall(node) &&
      !tableFile
    ) {
      add(`prop ${node.name.getText()}`, node.initializer.text);
    } else if (
      isText(node) &&
      ts.isCallExpression(node.parent) &&
      /^(Alert\.alert|toast|showToast|show|Toast\.show)$/.test(node.parent.expression.getText()) &&
      looksLikeText(node.text)
    ) {
      add(`call ${node.parent.expression.getText()}`, node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

const current = sourceFiles(SRC)
  .flatMap(findingsOf)
  .sort((a, b) => a.localeCompare(b));

describe('texts written in the code instead of the dictionaries', () => {
  if (process.env.I18N_BASELINE_WRITE === '1') {
    it('writes the baseline', () => {
      fs.writeFileSync(BASELINE, `${JSON.stringify(current, null, 2)}\n`);
    });
    return;
  }

  const baseline: string[] = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));

  // A list as a count per line, so a text that appears twice in a file is two entries.
  const count = (list: readonly string[]) => {
    const map = new Map<string, number>();
    list.forEach((line) => map.set(line, (map.get(line) ?? 0) + 1));
    return map;
  };

  it('has no new one: put the text in fr.json, ar.json and en.json and use t("key")', () => {
    const allowed = count(baseline);
    const added: string[] = [];
    for (const [line, times] of count(current)) {
      if (times > (allowed.get(line) ?? 0)) added.push(line);
    }
    expect(added).toEqual([]);
  });

  it('has none in the list that was already translated: remove its line from i18n-baseline.json', () => {
    const now = count(current);
    const fixed: string[] = [];
    for (const [line, times] of count(baseline)) {
      if (times > (now.get(line) ?? 0)) fixed.push(line);
    }
    expect(fixed).toEqual([]);
  });
});
