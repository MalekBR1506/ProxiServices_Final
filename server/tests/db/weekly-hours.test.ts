import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  demoProviderHours,
  sampleProviderHours,
  type HoursRow,
} from '../../prisma/data/weekly-hours';

// The weekly hours of the seed (data only: the seed itself is never run in the tests).
const all: [string, HoursRow[]][] = [
  ['the demo provider', demoProviderHours()],
  ['sample provider 1', sampleProviderHours(1)],
  ['sample provider 2', sampleProviderHours(2)],
  ['sample provider 3', sampleProviderHours(3)],
];

describe.each(all)('weekly hours of %s', (_name, rows) => {
  it('has hours', () => {
    expect(rows.length).toBeGreaterThan(0);
  });

  it('uses weekdays 0 to 6 and minutes inside one day', () => {
    for (const row of rows) {
      expect(row.weekday).toBeGreaterThanOrEqual(0);
      expect(row.weekday).toBeLessThanOrEqual(6);
      expect(row.startMinute).toBeGreaterThanOrEqual(0);
      expect(row.endMinute).toBeLessThanOrEqual(1440);
    }
  });

  it('gives each interval at least one hour, and no overlap on a day', () => {
    for (const row of rows) expect(row.endMinute - row.startMinute).toBeGreaterThanOrEqual(60);
    for (const weekday of new Set(rows.map((row) => row.weekday))) {
      const day = rows
        .filter((row) => row.weekday === weekday)
        .sort((a, b) => a.startMinute - b.startMinute);
      for (let index = 1; index < day.length; index += 1) {
        expect(day[index].startMinute).toBeGreaterThanOrEqual(day[index - 1].endMinute);
      }
    }
  });
});

describe('the seed and the weekly hours', () => {
  const seed = readFileSync(new URL('../../prisma/seed.ts', import.meta.url), 'utf8');

  it('seeds the hours, and never deletes or overwrites existing ones', () => {
    expect(seed).toContain('seedWeeklyHours');
    expect(seed).toContain('weeklyAvailability.createMany');
    expect(seed).not.toMatch(/weeklyAvailability\.(deleteMany|delete|update|upsert)/);
  });
});
