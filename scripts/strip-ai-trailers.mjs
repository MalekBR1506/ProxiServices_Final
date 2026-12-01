#!/usr/bin/env node
// Removes AI attribution lines from commit messages. Plain Node, no dependencies.
//
//   node scripts/strip-ai-trailers.mjs <commit-message-file>   rewrite the file without AI lines
//   git log --format=%B A..B | node scripts/strip-ai-trailers.mjs --check
//                                                              read stdin, list AI lines, exit 1 if any
//
// Only the project authors may appear as contributors: no "Co-authored-by" for an AI tool, no
// "Claude-Session", "Made-with" or "Generated with ..." lines.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const AI_TOOLS =
  'claude|anthropic|copilot|cursor|openai|codex|chatgpt|gemini|windsurf|codeium|devin';

export const AI_LINE = new RegExp(
  `^(co-authored-by:.*(${AI_TOOLS})|claude-session:|made-with:|.*generated with (claude|cursor|copilot|chatgpt))`,
  'i',
);

const splitLines = (text) => text.split(/\r?\n/);

export function findAiLines(text) {
  return splitLines(text).filter((line) => AI_LINE.test(line));
}

export function stripAiLines(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const kept = splitLines(text).filter((line) => !AI_LINE.test(line));
  while (kept.length > 0 && kept[kept.length - 1].trim() === '') kept.pop();
  return kept.length > 0 ? kept.join(eol) + eol : '';
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main(args) {
  if (args[0] === '--check') {
    const offending = findAiLines(await readStdin());
    if (offending.length === 0) return 0;
    console.error('AI attribution found in commit messages (remove these lines):');
    for (const line of offending) console.error(`  ${line}`);
    return 1;
  }
  const file = args[0];
  if (!file || file.startsWith('-')) {
    console.error('Usage: strip-ai-trailers.mjs <commit-message-file> | --check (reads stdin)');
    return 2;
  }
  const original = readFileSync(file, 'utf8');
  const cleaned = stripAiLines(original);
  if (cleaned !== original) writeFileSync(file, cleaned);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
