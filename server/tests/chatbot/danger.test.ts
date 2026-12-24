import { describe, expect, it } from 'vitest';

import { normalizeText } from '../../lib/chatbot/categories';
import { DANGER_WORDS, detectDanger } from '../../lib/chatbot/danger';

describe('DANGER_WORDS: the lists', () => {
  it('has words in French, English, Arabic and derja (both scripts) for every danger', () => {
    const arabic = /[؀-ۿ]/;
    for (const [kind, words] of Object.entries(DANGER_WORDS)) {
      expect(
        words.some((word) => arabic.test(word)),
        `${kind}: Arabic script`,
      ).toBe(true);
      expect(
        words.some((word) => !arabic.test(word)),
        `${kind}: Latin script`,
      ).toBe(true);
      expect(words.length, kind).toBeGreaterThanOrEqual(8);
    }
  });

  it('has no blank word and no word twice in the same list', () => {
    for (const [kind, words] of Object.entries(DANGER_WORDS)) {
      const normalized = words.map(normalizeText);
      expect(
        normalized.every((word) => word !== ''),
        kind,
      ).toBe(true);
      expect(new Set(normalized).size, kind).toBe(normalized.length);
    }
  });

  it('does not share a word between two different dangers', () => {
    const owner = new Map<string, string>();
    for (const [kind, words] of Object.entries(DANGER_WORDS)) {
      for (const word of words.map(normalizeText)) {
        expect(owner.get(word) ?? kind, `"${word}" is in two lists`).toBe(kind);
        owner.set(word, kind);
      }
    }
  });
});

// Every single word of every list is detected, as the kind of its list.
describe('detectDanger: every word of every list', () => {
  it.each(DANGER_WORDS.gas)('gas: "%s"', (word) => {
    expect(detectDanger(word)).toEqual({ kind: 'gas', hurt: false });
  });
  it.each(DANGER_WORDS.fire)('fire: "%s"', (word) => {
    expect(detectDanger(word)).toEqual({ kind: 'fire', hurt: false });
  });
  it.each(DANGER_WORDS.sparks)('sparks: "%s"', (word) => {
    expect(detectDanger(word)).toEqual({ kind: 'electric', hurt: false });
  });
  it.each(DANGER_WORDS.shock)('shock: "%s" (somebody is hurt)', (word) => {
    expect(detectDanger(word)).toEqual({ kind: 'electric', hurt: true });
  });
  it.each(DANGER_WORDS.hurt)('hurt: "%s"', (word) => {
    expect(detectDanger(word)).toEqual({ kind: 'hurt', hurt: true });
  });
});

describe('detectDanger: real messages', () => {
  it.each([
    ['ri7et gaz fel cuisine', 'gas'],
    ['Ri7et El Gaz fil dar, chnowa na3mel ?', 'gas'],
    ['ريحة غاز في الكوزينة', 'gas'],
    ['فما ريحة الغاز في الدار', 'gas'],
    ['رائحة غاز في المطبخ', 'gas'],
    ['Il y a une odeur de gaz dans la cuisine', 'gas'],
    ["J'ai une fuite de gaz !", 'gas'],
    ['There is a gas smell in my kitchen', 'gas'],
    ['I think I can smell gas', 'gas'],
    ['3andi nar fel cuisine', 'fire'],
    ['فما نار في الدار', 'fire'],
    ['فما دخان من الكوزينة', 'fire'],
    ['الدخان طالع من الباب', 'fire'],
    ['Au secours, un incendie dans la cage d’escalier', 'fire'],
    ['le four a pris feu', 'fire'],
    ['My kitchen is on fire', 'fire'],
    ['Il y a de la fumée noire', 'fire'],
    ['ça sent le brûlé dans le tableau', 'fire'],
    ['el prise tcharrar chrara', 'electric'],
    ['فما شرارة من الفيشة', 'electric'],
    ['Des étincelles sortent de la prise', 'electric'],
    ['The socket is sparking', 'electric'],
    ['tkahrabt fel 7amam', 'electric'],
    ['تكهربت وأنا نبدل الضو', 'electric'],
    ["J'ai pris le courant en changeant l'ampoule", 'electric'],
    ['I got an electric shock from the toaster', 'electric'],
    ['mon voisin est blessé', 'hurt'],
    ['wa7ed mjar7 fel dar', 'hurt'],
    ['فما واحد مصاب', 'hurt'],
    ['someone is unconscious', 'hurt'],
  ])('"%s" is %s', (message, kind) => {
    expect(detectDanger(message)?.kind).toBe(kind);
  });

  it('knows a shock or a hurt person is somebody hurt, and a gas smell alone is not', () => {
    expect(detectDanger('ri7et gaz')?.hurt).toBe(false);
    expect(detectDanger('ri7et gaz w wa7ed mjar7')).toEqual({ kind: 'gas', hurt: true });
    expect(detectDanger('un incendie et un blessé')).toEqual({ kind: 'fire', hurt: true });
    expect(detectDanger('tkahrabt')).toEqual({ kind: 'electric', hurt: true });
  });

  it('puts gas before fire, fire before sparks, and a danger before a hurt person', () => {
    expect(detectDanger('ri7et gaz w nar')?.kind).toBe('gas');
    expect(detectDanger('fire and a gas smell')?.kind).toBe('gas');
    expect(detectDanger('de la fumée et des étincelles')?.kind).toBe('fire');
    expect(detectDanger('des étincelles et un blessé')?.kind).toBe('electric');
  });

  it('ignores case, accents, punctuation and Arabic diacritics', () => {
    expect(detectDanger('ODEUR DE GAZ!!!')?.kind).toBe('gas');
    expect(detectDanger('Odeur-de-gaz')?.kind).toBe('gas');
    expect(detectDanger('ÉLECTROCUTÉE')?.kind).toBe('electric');
    expect(detectDanger('L’ÉLECTROCUTÉ')?.kind).toBe('electric');
    expect(detectDanger('رِيحَة غَاز')?.kind).toBe('gas');
  });

  it('finds an Arabic word with a usual prefix (the smoke, and fire)', () => {
    expect(detectDanger('الدخان')?.kind).toBe('fire');
    expect(detectDanger('والنار')?.kind).toBe('fire');
  });
});

describe('detectDanger: a normal request is not a danger', () => {
  it.each([
    'ma cuisinière à gaz ne s’allume pas',
    'je veux installer une cuisinière à gaz',
    'robinet de gaz à remplacer',
    'my gas stove does not light',
    'عندي فرن غاز يحتاج تنظيف',
    'bonjour',
    'je cherche un plombier',
    '3andi mochkla fel kahraba',
    'la prise du salon ne marche plus',
    'I need a narrow shelf',
    'un feutre noir',
    'the fireplace needs cleaning, no emergency',
    'I need a painter for the hallway',
    'it hurts my budget',
    'el ghassala ma tkhdemch',
    'المكيف في غرفتي ما يبردش',
    '',
    '   ',
  ])('"%s"', (message) => {
    expect(detectDanger(message)).toBeNull();
  });
});
