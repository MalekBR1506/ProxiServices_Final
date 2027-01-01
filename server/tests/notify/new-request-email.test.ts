import { afterEach, describe, expect, it, vi } from 'vitest';

import { areaOfAddress } from '@/lib/notify/area';
import {
  buildNewRequestEmail,
  firstNameOf,
  formatSlot,
  requestLink,
  toMailLanguage,
  type NewRequestMailInput,
} from '@/lib/notify/new-request-email';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

// The text of the new-request email, without a database and without sending anything.

// 5 January 2027, 13:30 UTC = 14:30 in Tunisia (UTC+1).
const SLOT = new Date('2027-01-05T13:30:00Z');

const base: NewRequestMailInput = {
  language: 'fr',
  providerName: 'Sami',
  clientFirstName: 'Leila',
  trade: 'Plomberie',
  scheduledAt: SLOT,
  area: { delegation: 'La Marsa', governorate: 'Tunis' },
  link: 'proxiservice://booking/abc123',
  urgent: false,
};

describe('areaOfAddress', () => {
  it('finds the delegation and its governorate, whatever the accents and the case', () => {
    expect(areaOfAddress('12 rue des Jasmins, LA MARSA')).toEqual({
      delegation: 'La Marsa',
      governorate: 'Tunis',
    });
    expect(areaOfAddress('Cité Ennasr, ariana ville')?.governorate).toBe('Ariana');
  });

  it('prefers the longest name: Ben Arous is not Arous', () => {
    expect(areaOfAddress('Rue 5, Ben Arous')?.delegation).toBe('Ben Arous');
  });

  it('is null when the address names no known place', () => {
    expect(areaOfAddress('Chez moi, au fond de la cour')).toBeNull();
  });
});

describe('helpers', () => {
  it('keeps only the first name', () => {
    expect(firstNameOf('  Leila   Karoui ')).toBe('Leila');
  });

  it('falls back to French for an unknown language', () => {
    expect(toMailLanguage('ar')).toBe('ar');
    expect(toMailLanguage('de')).toBe('fr');
    expect(toMailLanguage(null)).toBe('fr');
  });

  it('writes the time of Tunisia with Latin digits, also in Arabic', () => {
    expect(formatSlot(SLOT, 'fr').time).toBe('14:30');
    expect(formatSlot(SLOT, 'ar').time).toBe('14:30');
    expect(formatSlot(SLOT, 'en').time).toBe('14:30');
  });
});

describe('requestLink', () => {
  const saved = process.env.APP_LINK_BASE;
  afterEach(() => {
    if (saved === undefined) delete process.env.APP_LINK_BASE;
    else process.env.APP_LINK_BASE = saved;
  });

  it('opens the request in the app by default', () => {
    delete process.env.APP_LINK_BASE;
    expect(requestLink('abc')).toBe('proxiservice://booking/abc');
  });

  it('uses the base of the environment', () => {
    process.env.APP_LINK_BASE = 'https://depanini.example/open/';
    expect(requestLink('abc')).toBe('https://depanini.example/open/abc');
  });
});

describe('buildNewRequestEmail', () => {
  it('has the trade, the day, the time, the area, the first name and the link', () => {
    const { subject, text } = buildNewRequestEmail(base);
    expect(subject).toBe('Nouvelle demande : Plomberie');
    expect(text).toContain('Bonjour Sami,');
    expect(text).toContain('Leila vous envoie');
    expect(text).toContain('mardi');
    expect(text).toContain('14:30');
    expect(text).toContain('La Marsa, Tunis');
    expect(text).toContain('proxiservice://booking/abc123');
  });

  it('puts URGENT in the subject of an urgent request', () => {
    expect(buildNewRequestEmail({ ...base, urgent: true }).subject).toBe(
      'URGENT - Nouvelle demande : Plomberie',
    );
    expect(buildNewRequestEmail({ ...base, language: 'en', urgent: true }).subject).toBe(
      'URGENT - New request: Plomberie',
    );
    expect(buildNewRequestEmail({ ...base, language: 'ar', urgent: true }).subject).toContain(
      'عاجل',
    );
  });

  it('is written in the language of the provider', () => {
    expect(buildNewRequestEmail({ ...base, language: 'en' }).text).toContain('sent you a booking');
    expect(buildNewRequestEmail({ ...base, language: 'ar' }).text).toContain('أرسل لك');
  });

  it('leaves the area line out when it is not known', () => {
    expect(buildNewRequestEmail({ ...base, area: null }).text).not.toContain('Zone');
  });
});
