import type { AppLanguage } from '@/i18n/languages';

import { LEGAL_TEXT } from './legal-text';

// The privacy policy and the terms of use (docs/legal/*.md, copied into legal-text.ts by
// scripts/sync-legal.mjs), without React, so it is tested in __tests__/legal.test.ts.

export const LEGAL_KINDS = ['privacy', 'terms'] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

export function isLegalKind(value: unknown): value is LegalKind {
  return LEGAL_KINDS.some((kind) => kind === value);
}

// The tab a link opens: /legal?tab=terms. Anything else opens the privacy policy.
export function legalKindFromParam(param: string | string[] | undefined): LegalKind {
  const value = Array.isArray(param) ? param[0] : param;
  return isLegalKind(value) ? value : 'privacy';
}

// The Markdown text of a document in the language of the user.
export function legalMarkdown(kind: LegalKind, language: AppLanguage): string {
  return LEGAL_TEXT[kind][language];
}

export function isRightToLeft(language: AppLanguage): boolean {
  return language === 'ar';
}

// A piece of a line: normal text or **bold** text.
export type Span = Readonly<{ text: string; bold: boolean }>;

export type Block =
  | Readonly<{ type: 'title'; spans: Span[] }>
  | Readonly<{ type: 'heading'; spans: Span[] }>
  | Readonly<{ type: 'note'; spans: Span[] }>
  | Readonly<{ type: 'paragraph'; spans: Span[] }>
  | Readonly<{ type: 'list'; items: Span[][] }>
  // A table of the document, one card per row: the first cell is the name of the row, the other cells
  // come with the name of their column.
  | Readonly<{
      type: 'table';
      rows: { title: Span[]; fields: { label: string; spans: Span[] }[] }[];
    }>;

// "a **b** c" -> three spans.
export function parseSpans(line: string): Span[] {
  return line
    .split('**')
    .map((text, index) => ({ text, bold: index % 2 === 1 }))
    .filter((span) => span.text !== '');
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

const isTableLine = (line: string) => line.trimStart().startsWith('|');
const isSeparator = (line: string) => /^[\s|:-]+$/.test(line);

// Reads the small part of Markdown that the legal files use: # and ## headings, > notes, - lists,
// | tables | and paragraphs, with **bold**.
export function parseLegal(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (line.trim() === '') {
      index += 1;
    } else if (line.startsWith('# ')) {
      blocks.push({ type: 'title', spans: parseSpans(line.slice(2).trim()) });
      index += 1;
    } else if (line.startsWith('## ')) {
      blocks.push({ type: 'heading', spans: parseSpans(line.slice(3).trim()) });
      index += 1;
    } else if (line.startsWith('>')) {
      const text: string[] = [];
      while (index < lines.length && (lines[index] ?? '').startsWith('>')) {
        text.push((lines[index] ?? '').replace(/^>\s?/, '').trim());
        index += 1;
      }
      blocks.push({ type: 'note', spans: parseSpans(text.join(' ')) });
    } else if (line.startsWith('- ')) {
      const items: Span[][] = [];
      while (index < lines.length && (lines[index] ?? '').startsWith('- ')) {
        items.push(parseSpans((lines[index] ?? '').slice(2).trim()));
        index += 1;
      }
      blocks.push({ type: 'list', items });
    } else if (isTableLine(line)) {
      const table: string[] = [];
      while (index < lines.length && isTableLine(lines[index] ?? '')) {
        table.push(lines[index] ?? '');
        index += 1;
      }
      const [head = '', , ...body] = table;
      const labels = cells(head);
      blocks.push({
        type: 'table',
        rows: body
          .filter((row) => !isSeparator(row))
          .map((row) => {
            const [first = '', ...others] = cells(row);
            return {
              title: parseSpans(first),
              fields: others.map((cell, position) => ({
                label: labels[position + 1] ?? '',
                spans: parseSpans(cell),
              })),
            };
          }),
      });
    } else {
      const text: string[] = [];
      while (
        index < lines.length &&
        (lines[index] ?? '').trim() !== '' &&
        !/^(#|>|- |\|)/.test(lines[index] ?? '')
      ) {
        text.push((lines[index] ?? '').trim());
        index += 1;
      }
      blocks.push({ type: 'paragraph', spans: parseSpans(text.join(' ')) });
    }
  }
  return blocks;
}

export function legalBlocks(kind: LegalKind, language: AppLanguage): Block[] {
  return parseLegal(legalMarkdown(kind, language));
}
