import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { canRequestStatus, canTransition, TRANSITIONS } from '../../lib/booking/transitions';
import { BOOKING_STATUSES } from '../../lib/validation/booking';

const ROLES = ['CLIENT', 'PROVIDER', 'ADMIN'] as const;
const FINAL = ['DECLINED', 'CANCELLED', 'COMPLETED', 'EXPIRED'] as const;

describe('canTransition: the allowed changes', () => {
  it.each([
    ['PENDING', 'ACCEPTED', 'PROVIDER'],
    ['PENDING', 'DECLINED', 'PROVIDER'],
    ['PENDING', 'CANCELLED', 'CLIENT'],
    ['ACCEPTED', 'ON_THE_WAY', 'PROVIDER'],
    ['ACCEPTED', 'IN_PROGRESS', 'PROVIDER'],
    ['ACCEPTED', 'CANCELLED', 'CLIENT'],
    ['ON_THE_WAY', 'IN_PROGRESS', 'PROVIDER'],
    ['ON_THE_WAY', 'CANCELLED', 'CLIENT'],
    ['IN_PROGRESS', 'COMPLETED', 'PROVIDER'],
  ] as const)('%s to %s is allowed for the %s', (from, to, role) => {
    expect(canTransition(from, to, role)).toBe(true);
  });
});

describe('canTransition: everything else is refused', () => {
  it('allows exactly the nine changes of the lifecycle, over every status and every role', () => {
    const allowed: string[] = [];
    for (const from of BOOKING_STATUSES) {
      for (const to of BOOKING_STATUSES) {
        for (const role of ROLES) {
          if (canTransition(from, to, role)) allowed.push(`${from}>${to}>${role}`);
        }
      }
    }

    expect(allowed.sort()).toEqual(
      [
        'ACCEPTED>CANCELLED>CLIENT',
        'ACCEPTED>IN_PROGRESS>PROVIDER',
        'ACCEPTED>ON_THE_WAY>PROVIDER',
        'ON_THE_WAY>CANCELLED>CLIENT',
        'ON_THE_WAY>IN_PROGRESS>PROVIDER',
        'IN_PROGRESS>COMPLETED>PROVIDER',
        'PENDING>ACCEPTED>PROVIDER',
        'PENDING>CANCELLED>CLIENT',
        'PENDING>DECLINED>PROVIDER',
      ].sort(),
    );
  });

  it.each([
    ['skipping a step', 'PENDING', 'COMPLETED', 'PROVIDER'],
    ['skipping a step', 'PENDING', 'IN_PROGRESS', 'PROVIDER'],
    ['going back', 'ACCEPTED', 'PENDING', 'PROVIDER'],
    ['going back', 'IN_PROGRESS', 'ACCEPTED', 'PROVIDER'],
    ['a client accepting', 'PENDING', 'ACCEPTED', 'CLIENT'],
    ['a client declining', 'PENDING', 'DECLINED', 'CLIENT'],
    ['a client completing', 'IN_PROGRESS', 'COMPLETED', 'CLIENT'],
    ['a provider cancelling a pending booking', 'PENDING', 'CANCELLED', 'PROVIDER'],
    ['a provider cancelling an accepted booking', 'ACCEPTED', 'CANCELLED', 'PROVIDER'],
    ['a client cancelling once the work started', 'IN_PROGRESS', 'CANCELLED', 'CLIENT'],
    ['a provider cancelling once the work started', 'IN_PROGRESS', 'CANCELLED', 'PROVIDER'],
    ['an admin accepting', 'PENDING', 'ACCEPTED', 'ADMIN'],
    ['an admin cancelling', 'PENDING', 'CANCELLED', 'ADMIN'],
    ['an admin completing', 'IN_PROGRESS', 'COMPLETED', 'ADMIN'],
    ['a status to itself', 'PENDING', 'PENDING', 'PROVIDER'],
    ['a status to itself', 'ACCEPTED', 'ACCEPTED', 'PROVIDER'],
  ] as const)('refuses %s: %s to %s by the %s', (_label, from, to, role) => {
    expect(canTransition(from, to, role)).toBe(false);
  });

  it.each(FINAL)('never leaves the final status %s, for anyone', (from) => {
    for (const to of BOOKING_STATUSES) {
      for (const role of ROLES) {
        expect(canTransition(from, to, role), `${from} to ${to} by ${role}`).toBe(false);
      }
    }
  });

  it('never goes back to PENDING: only creating a booking gives that status', () => {
    for (const from of BOOKING_STATUSES) {
      for (const role of ROLES) {
        expect(canTransition(from, 'PENDING', role)).toBe(false);
      }
    }
  });

  it('never lets an admin change a booking', () => {
    for (const from of BOOKING_STATUSES) {
      for (const to of BOOKING_STATUSES) {
        expect(canTransition(from, to, 'ADMIN')).toBe(false);
      }
    }
  });
});

describe('canRequestStatus: 403 or 409', () => {
  it('lets the provider ask for ACCEPTED, ON_THE_WAY, DECLINED, IN_PROGRESS and COMPLETED, and not CANCELLED', () => {
    for (const to of ['ACCEPTED', 'ON_THE_WAY', 'DECLINED', 'IN_PROGRESS', 'COMPLETED'] as const) {
      expect(canRequestStatus(to, 'PROVIDER')).toBe(true);
    }
    expect(canRequestStatus('CANCELLED', 'PROVIDER')).toBe(false);
  });

  it('lets the client ask for CANCELLED and nothing else', () => {
    for (const to of BOOKING_STATUSES) {
      expect(canRequestStatus(to, 'CLIENT')).toBe(to === 'CANCELLED');
    }
  });

  it('refuses every status to an admin, and PENDING to everyone', () => {
    for (const to of BOOKING_STATUSES) expect(canRequestStatus(to, 'ADMIN')).toBe(false);
    for (const role of ROLES) expect(canRequestStatus('PENDING', role)).toBe(false);
  });

  it('is true for a status the role can reach by at least one transition', () => {
    for (const { from, to, role } of TRANSITIONS) {
      expect(canTransition(from, to, role)).toBe(true);
      expect(canRequestStatus(to, role)).toBe(true);
    }
  });
});

describe('the map and docs/bookings.md', () => {
  // The table "Who can do each change" of the documentation, read from the file: the code and the
  // document can not drift apart without a failing test.
  it('lists the same changes as the table of the documentation', () => {
    const doc = readFileSync(resolve(__dirname, '../../../docs/bookings.md'), 'utf8');
    const section = doc.split('## Who can do each change')[1].split('\n## ')[0];
    const rows = section
      .split('\n')
      .filter((line) => line.startsWith('|') && !line.includes('(new booking)'))
      .map((line) => line.split('|').map((cell) => cell.replaceAll('`', '').trim()))
      .filter((cells) => BOOKING_STATUSES.includes(cells[1] as never))
      .map((cells) => `${cells[1]}>${cells[2]}>${cells[3].toUpperCase()}`);

    const fromCode = TRANSITIONS.map(({ from, to, role }) => `${from}>${to}>${role}`);

    expect(rows).toHaveLength(9);
    expect(fromCode.sort()).toEqual(rows.sort());
  });
});
