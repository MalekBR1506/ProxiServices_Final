import type { AppLanguage } from '@/i18n';

import { categoryName, type AdminProvider } from './admin-providers';
import type { AdminReport, ReportReason } from './reports';

// The search and the filters of the admin lists (providers and reports). They run on the phone, on the
// rows already loaded: the admin routes have no search parameter. While a search or a filter is on,
// the screens load the remaining pages, so nothing is missed. Tested in __tests__/admin-search.test.ts.

// Lower case, no accents, single spaces: "Électricité  Ben-Arous" -> "electricite ben-arous".
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Every word of the query must be found somewhere in the fields (in any order). An empty query matches.
function matchesAll(query: string, fields: readonly (string | null | undefined)[]): boolean {
  const words = normalize(query)
    .split(' ')
    .filter((word) => word !== '');
  if (words.length === 0) return true;
  const haystack = normalize(fields.filter((field) => field).join(' '));
  return words.every((word) => haystack.includes(word));
}

// ---------- Providers ----------

export const ALL = 'all';

// The trades of the loaded providers, for the trade filter: unique slugs, sorted by their name in the
// language of the app.
export function tradeOptions(
  providers: readonly AdminProvider[],
  language: AppLanguage,
): { value: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const provider of providers) {
    for (const category of provider.categories) {
      if (!seen.has(category.slug)) seen.set(category.slug, categoryName(category, language));
    }
  }
  return [...seen.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

// A provider is kept when the query is in its name, e-mail, phone, delegation or one of its trades (in
// any of the three languages), and when it has the chosen trade.
export function filterProviders(
  providers: readonly AdminProvider[],
  query: string,
  trade: string,
): AdminProvider[] {
  return providers.filter((provider) => {
    if (trade !== ALL && !provider.categories.some((category) => category.slug === trade)) {
      return false;
    }
    const trades = provider.categories.flatMap((category) => [
      category.nameFr,
      category.nameEn,
      category.nameAr,
    ]);
    return matchesAll(query, [
      provider.name,
      provider.email,
      provider.phone,
      provider.delegation,
      ...trades,
    ]);
  });
}

// ---------- Reports ----------

export const REPORT_REASONS: readonly ReportReason[] = [
  'NO_SHOW',
  'QUALITY',
  'PRICE',
  'BEHAVIOUR',
  'OTHER',
];

// A report is kept when the query is in the names of the people (who reported, the client, the
// provider), the description, the admin note, the booking number ("DPN-26-000123") or the end of the booking id ("4F2A"), and when it has
// the chosen reason.
export function filterReports(
  reports: readonly AdminReport[],
  query: string,
  reason: string,
): AdminReport[] {
  return reports.filter((report) => {
    if (reason !== ALL && report.reason !== reason) return false;
    return matchesAll(query, [
      report.reporter.name,
      report.booking.client.name,
      report.booking.provider.name,
      report.description,
      report.adminNote,
      report.booking.id.slice(-4),
      report.booking.number,
    ]);
  });
}

// True while the admin searches or filters: the screen then loads every page.
export function isFiltering(query: string, choice: string): boolean {
  return normalize(query) !== '' || choice !== ALL;
}
