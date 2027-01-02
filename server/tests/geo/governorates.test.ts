import { describe, expect, it } from 'vitest';

import { Governorate } from '@/app/generated/prisma/enums';
import {
  GOVERNORATES,
  governorateInfo,
  isGovernorate,
  isInTunisia,
  placeOf,
  REFERENCE_POINTS,
} from '@/lib/geo';

import { delegations, GOVERNORATE_CODES } from '../../prisma/data/delegations';
import { createRegionalProviders, regionalClients } from '../../prisma/data/sample-regional';
import { createSampleProviders } from '../../prisma/data/sample-providers';

// The 24 governorates and placeOf (the nearest reference point: approximate near a border).

const codes = GOVERNORATES.map(({ code }) => code);
const GREATER_TUNIS = Object.values(GOVERNORATE_CODES) as string[];

describe('GOVERNORATES', () => {
  it('has the 24 governorates of the Prisma enum, each once', () => {
    expect(codes).toHaveLength(24);
    expect(new Set(codes).size).toBe(24);
    expect([...codes].sort()).toEqual(Object.values(Governorate).sort());
  });

  it('has a French, an Arabic (Arabic letters only) and an English name for each', () => {
    for (const governorate of GOVERNORATES) {
      expect(governorate.nameFr.trim()).not.toBe('');
      expect(governorate.nameEn.trim()).not.toBe('');
      expect(governorate.nameAr).toMatch(/^[\u0600-\u06FF ]+$/);
    }
  });

  it('puts every capital in Tunisia', () => {
    for (const { code, capital } of GOVERNORATES) {
      expect(isInTunisia(capital), code).toBe(true);
    }
  });

  it('isGovernorate knows the 24 codes and nothing else', () => {
    for (const code of codes) expect(isGovernorate(code)).toBe(true);
    for (const value of ['', 'tunis', 'Tunis', 'GRAND_TUNIS', 'PARIS']) {
      expect(isGovernorate(value)).toBe(false);
    }
  });

  it('governorateInfo gives the names of a code', () => {
    expect(governorateInfo('GABES')).toMatchObject({ nameFr: 'Gabès', nameAr: 'قابس' });
  });
});

describe('REFERENCE_POINTS', () => {
  it('are the 27 delegation centres of Greater Tunis and the capitals of the 20 other governorates', () => {
    expect(REFERENCE_POINTS).toHaveLength(delegations.length + 20);
    const outside = REFERENCE_POINTS.filter(
      ({ governorate }) => !GREATER_TUNIS.includes(governorate),
    );
    expect(outside.map(({ governorate }) => governorate).sort()).toEqual(
      codes.filter((code) => !GREATER_TUNIS.includes(code)).sort(),
    );
  });
});

describe('placeOf', () => {
  it('gives each delegation centre of Greater Tunis its own delegation and governorate', () => {
    for (const delegation of delegations) {
      expect(placeOf(delegation), delegation.name).toEqual({
        area: delegation.name,
        governorate: GOVERNORATE_CODES[delegation.governorate],
      });
    }
  });

  it('gives each capital outside Greater Tunis its own governorate, with the town as the area', () => {
    for (const { code, capital } of GOVERNORATES) {
      if (GREATER_TUNIS.includes(code)) continue;
      expect(placeOf(capital), code).toEqual({ governorate: code, area: capital.name });
    }
  });

  it('gives a point near a town the governorate of that town', () => {
    // Hammamet is in Nabeul, about 13 km from the town of Nabeul.
    expect(placeOf({ latitude: 36.4, longitude: 10.6167 })?.governorate).toBe('NABEUL');
    // Houmt Souk (Djerba) is in Medenine.
    expect(placeOf({ latitude: 33.8758, longitude: 10.8575 })?.governorate).toBe('MEDENINE');
  });

  it('gives null for a point abroad', () => {
    expect(placeOf({ latitude: 48.8566, longitude: 2.3522 })).toBeNull();
    expect(placeOf({ latitude: 35.5, longitude: 12.6 })).toBeNull();
  });

  it('puts every demo provider and client outside Greater Tunis in the governorate the seed expects', () => {
    for (const provider of createRegionalProviders()) {
      expect(placeOf(provider)?.governorate, provider.email).toBe(provider.governorate);
    }
    for (const client of regionalClients) {
      expect(placeOf(client)?.governorate, client.email).toBe(client.governorate);
    }
  });

  it('has demo providers in at least 8 governorates, among them the 8 of the demo', () => {
    const covered = new Set([
      ...createSampleProviders().map((provider) => placeOf(provider)?.governorate),
      ...createRegionalProviders().map(({ governorate }) => governorate),
    ]);
    expect(covered.size).toBeGreaterThanOrEqual(8);
    for (const code of [
      'TUNIS',
      'ARIANA',
      'BEN_AROUS',
      'NABEUL',
      'SOUSSE',
      'SFAX',
      'BIZERTE',
      'GABES',
    ]) {
      expect(covered.has(code as Governorate), code).toBe(true);
    }
  });
});
