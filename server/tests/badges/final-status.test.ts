import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { canTransition, TRANSITIONS } from '@/lib/booking/transitions';

// Some badges read `updatedAt` as the time of an event (lib/badges/rules.ts): "Répond vite" and
// "Fiable" take the updatedAt of a DECLINED booking as the time of the answer, "Client fiable" the
// updatedAt of a CANCELLED booking as the time of the cancellation. That is only true while nothing
// writes a booking again once it is final. These tests fail when that changes, so the badges are
// fixed at the same time (a `declinedAt` / `cancelledAt` column, for example).

// EXPIRED (I21) is final too: only the server sets it, on a PENDING request (lib/booking/expire.ts).
const FINAL = ['DECLINED', 'CANCELLED', 'COMPLETED', 'EXPIRED'] as const;

describe('a final booking is never changed again (the badges read its updatedAt)', () => {
  it('has no change that starts from a final status', () => {
    const starts: readonly string[] = TRANSITIONS.map((transition) => transition.from);
    for (const status of FINAL) {
      expect(starts).not.toContain(status);
      for (const to of ['PENDING', 'ACCEPTED', 'IN_PROGRESS', ...FINAL] as const) {
        expect(canTransition(status, to, 'CLIENT')).toBe(false);
        expect(canTransition(status, to, 'PROVIDER')).toBe(false);
      }
    }
  });

  // The only code that writes an existing booking row. All of them only touch bookings that are not
  // final yet: the status change checks the current status, the account deletion cancels the PENDING
  // and ACCEPTED ones, and the expiry updates only a booking that is still PENDING. A new place that
  // updates bookings must not touch a final one: check it, then add it here.
  it('writes booking rows only in the three known places', () => {
    const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
    const writers: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'generated' && entry.name !== 'node_modules') walk(path);
        } else if (/\.tsx?$/.test(entry.name)) {
          const source = readFileSync(path, 'utf8');
          if (/\bbooking\s*\.\s*(update|updateMany|upsert)\s*\(/.test(source)) {
            writers.push(relative(root, path).replaceAll('\\', '/'));
          }
        }
      }
    };
    walk(join(root, 'app'));
    walk(join(root, 'lib'));

    expect(writers.sort()).toEqual([
      'lib/account/delete.ts',
      'lib/booking/expire.ts',
      'lib/booking/status.ts',
    ]);
  });
});
