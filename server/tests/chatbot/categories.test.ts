import { describe, expect, it } from 'vitest';

import {
  CATEGORY_KEYWORDS,
  findCategory,
  matchCategories,
  normalizeText,
  type KeywordGroup,
} from '../../lib/chatbot/categories';
import { CATEGORY_SLUGS } from '../../lib/chatbot/types';

const GROUPS: KeywordGroup[] = ['fr', 'en', 'ar', 'derjaAr', 'derjaLatin'];

describe('CATEGORY_KEYWORDS', () => {
  it('has an entry for every category of the seed, and nothing else', () => {
    expect(Object.keys(CATEGORY_KEYWORDS).sort()).toEqual([...CATEGORY_SLUGS].sort());
  });

  it.each(CATEGORY_SLUGS)('%s has keywords in every language group', (slug) => {
    for (const group of GROUPS) {
      expect(CATEGORY_KEYWORDS[slug][group].length, `${slug}.${group}`).toBeGreaterThan(0);
    }
  });

  it('has no empty or blank keyword', () => {
    for (const slug of CATEGORY_SLUGS) {
      for (const group of GROUPS) {
        for (const keyword of CATEGORY_KEYWORDS[slug][group]) {
          expect(normalizeText(keyword), `${slug}.${group}`).not.toBe('');
        }
      }
    }
  });

  it('gives every keyword to one category only (a shared word would pick the wrong trade)', () => {
    const owners = new Map<string, Set<string>>();
    for (const slug of CATEGORY_SLUGS) {
      for (const group of GROUPS) {
        for (const keyword of CATEGORY_KEYWORDS[slug][group]) {
          const key = normalizeText(keyword);
          owners.set(key, (owners.get(key) ?? new Set()).add(slug));
        }
      }
    }
    const shared = [...owners].filter(([, slugs]) => slugs.size > 1).map(([key]) => key);

    expect(shared).toEqual([]);
  });
});

describe('normalizeText', () => {
  it('ignores case, accents and punctuation', () => {
    expect(normalizeText("  L'ÉVIER est BOUCHÉ !  ")).toBe('l evier est bouche');
    expect(normalizeText('Électricité')).toBe('electricite');
  });

  it('keeps digits: they are letters in derja', () => {
    expect(normalizeText('3andi 9fal')).toBe('3andi 9fal');
  });

  it('ignores Arabic diacritics and unifies the spellings of a letter', () => {
    expect(normalizeText('حَنَفِيَّة')).toBe(normalizeText('حنفية'));
    expect(normalizeText('أقفال')).toBe(normalizeText('اقفال'));
    expect(normalizeText('إصلاح')).toBe(normalizeText('اصلاح'));
    expect(normalizeText('كهرباء')).toBe('كهرباء');
  });

  it('gives an empty text for a text with no letter', () => {
    expect(normalizeText(' ?!… ')).toBe('');
  });
});

describe('matchCategories: the required words', () => {
  it.each(['robinet', 'حنفية', 'plombier', 'faucet', 'fuite'])('"%s" is plumbing', (word) => {
    expect(matchCategories(word)[0]?.slug).toBe('plumbing');
    expect(findCategory(word)).toBe('plumbing');
  });

  it.each(['kahraba', 'prise'])('"%s" is electricity', (word) => {
    expect(matchCategories(word)[0]?.slug).toBe('electricity');
    expect(findCategory(word)).toBe('electricity');
  });
});

describe('matchCategories: every category in every language', () => {
  it.each([
    // [message, expected category]
    ['Je cherche un plombier', 'plumbing'],
    ['I need a plumber', 'plumbing'],
    ['أحتاج سباك', 'plumbing'],
    ['عندي روبيني يقطر', 'plumbing'],
    ['3andi mochkla fil robinet', 'plumbing'],
    ['Il faut changer une prise', 'electricity'],
    ['The socket does not work', 'electricity'],
    ['مشكلة في الكهرباء', 'electricity'],
    ['الضو مشى في الدار', 'electricity'],
    ['ma famma kahraba', 'electricity'],
    ['Mon climatiseur ne refroidit plus', 'ac-repair'],
    ['My air conditioner is broken', 'ac-repair'],
    ['المكيف لا يبرد', 'ac-repair'],
    ['el clim ma te5demch', 'ac-repair'],
    ['Je veux un menuisier pour un placard', 'carpentry'],
    ['I need a carpenter', 'carpentry'],
    ['أريد نجار', 'carpentry'],
    ['n7eb najjar lel dolab', 'carpentry'],
    ['Peindre mon salon', 'painting'],
    ['I want to paint my living room', 'painting'],
    ['أريد صباغ', 'painting'],
    ['n7eb sabbagh', 'painting'],
    ['Nettoyage après travaux', 'cleaning'],
    ['I need a cleaner', 'cleaning'],
    ['أحتاج تنظيف البيت', 'cleaning'],
    ['n7eb tandhif lel dar', 'cleaning'],
    ['J’ai perdu la clé de ma porte', 'locksmith'],
    ['I am locked out', 'locksmith'],
    ['ضاع مني المفتاح', 'locksmith'],
    ['nsit el 9fal', 'locksmith'],
    ['Mon lave linge est en panne', 'appliances'],
    ['My fridge does not cool', 'appliances'],
    ['الغسالة خربت', 'appliances'],
    ['el ghassala ma tkhdemch', 'appliances'],
  ])('%s → %s', (message, expected) => {
    expect(findCategory(message)).toBe(expected);
  });
});

// Spellings of the trades in derja in Latin letters, as people write them (one message per spelling).
describe('findCategory: spellings of derja in Latin letters', () => {
  it.each([
    ['n7eb plombi', 'plumbing'],
    ['n7eb plomberi', 'plumbing'],
    ['n7eb sabak lel 7amam', 'plumbing'],
    ['n7eb trisian', 'electricity'],
    ['n7eb trissian lel dar', 'electricity'],
    ['n7eb tricien', 'electricity'],
    ['3andi kahrabji', 'electricity'],
    ['3andi mochkla fel klimatizour', 'ac-repair'],
    ['el klimatizor ma yberedch', 'ac-repair'],
    ['el climatizour khrab', 'ac-repair'],
    ['n7eb nejar', 'carpentry'],
    ['n7eb khachab', 'carpentry'],
    ['n7eb sbigha lel salon', 'painting'],
    ['n7eb sbagha', 'painting'],
    ['n7eb sbagh', 'painting'],
    ['n7eb sebagha', 'painting'],
    ['n7eb tnadhif lel dar', 'cleaning'],
    ['n7eb nedhafa', 'cleaning'],
    ['n7eb serrourou', 'locksmith'],
    ['n7eb serourou', 'locksmith'],
    ['n7eb serrouri', 'locksmith'],
    ['nsit el 9fel', 'locksmith'],
    ['el ghasala ma tkhdemch', 'appliances'],
    ['el frigidar khrab', 'appliances'],
    ['el tellaja ma tbarrédch', 'appliances'],
  ])('%s → %s', (message, expected) => {
    expect(findCategory(message)).toBe(expected);
  });
});

describe('matchCategories: the example messages of docs/chatbot.md', () => {
  it.each([
    ["J'ai une fuite d'eau sous l'évier, ça coule partout", 'plumbing'],
    ['Je cherche quelqu’un pour peindre mon salon la semaine prochaine', 'painting'],
    ['المكيف في غرفتي ما يبردش', 'ac-repair'],
    ['الضو يقطع كل شوية في الدار', 'electricity'],
    ['3andi mochkla fil robinet', 'plumbing'],
    ['el ghassala ma tkhdemch', 'appliances'],
    ['I need an electrician tomorrow morning to fit 3 sockets', 'electricity'],
  ])('%s → %s', (message, expected) => {
    expect(findCategory(message)).toBe(expected);
  });

  it.each([
    'ri7et gaz fil dar, chnowa na3mel ?',
    'How do I cancel my booking?',
    'Quel temps fera-t-il demain à Tunis ?',
  ])('finds no category in "%s"', (message) => {
    expect(matchCategories(message)).toEqual([]);
    expect(findCategory(message)).toBeNull();
  });
});

describe('matchCategories: how words are matched', () => {
  it('ignores case, accents and punctuation', () => {
    expect(findCategory('ROBINET!!!')).toBe('plumbing');
    expect(findCategory('Électricien ?')).toBe('electricity');
    expect(findCategory('un ÉLECTRICIEN, vite')).toBe('electricity');
  });

  it('matches a whole word only: no category in the middle of another word', () => {
    expect(matchCategories('quelle surprise')).toEqual([]); // "prise"
    expect(matchCategories('the taproot')).toEqual([]); // "tap"
    expect(matchCategories('a package')).toEqual([]); // "ac"
  });

  it('accepts a plural', () => {
    expect(findCategory('les prises ne marchent pas')).toBe('electricity');
    expect(findCategory('two faucets')).toBe('plumbing');
    expect(findCategory('des fuites partout')).toBe('plumbing');
  });

  it('matches a phrase of several words', () => {
    expect(findCategory('ma machine à laver fait du bruit')).toBe('appliances');
    expect(findCategory('the washing machine makes a loud noise')).toBe('appliances');
  });

  it('matches Arabic words with a prefix or a pronoun', () => {
    expect(findCategory('المكيف')).toBe('ac-repair'); // the AC
    expect(findCategory('والمكيف')).toBe('ac-repair'); // and the AC
    expect(findCategory('حنفيتي')).toBe('plumbing'); // my tap
    expect(findCategory('الحنفية')).toBe('plumbing'); // the tap
  });

  it('does not match an Arabic keyword inside an unrelated word', () => {
    expect(matchCategories('ضويه')).toEqual([]);
  });

  it('counts the different keywords found, and ranks the categories', () => {
    const matches = matchCategories('fuite sous le lavabo et une prise cassée');

    expect(matches).toEqual([
      { slug: 'plumbing', score: 2 },
      { slug: 'electricity', score: 1 },
    ]);
    expect(findCategory('fuite sous le lavabo et une prise cassée')).toBe('plumbing');
  });

  it('counts the same keyword once, even when the message repeats it', () => {
    expect(matchCategories('fuite fuite fuite')).toEqual([{ slug: 'plumbing', score: 1 }]);
  });

  it('finds no single category when two are equally likely (the bot should ask more)', () => {
    expect(matchCategories('une fuite et une prise')).toHaveLength(2);
    expect(findCategory('une fuite et une prise')).toBeNull();
  });

  it('gives an empty result for an empty message', () => {
    expect(matchCategories('')).toEqual([]);
    expect(matchCategories('   ')).toEqual([]);
    expect(findCategory('')).toBeNull();
  });
});

describe('matchCategories: the trades of the trade requests', () => {
  it.each([
    ['Je cherche un jardinier pour la pelouse', 'gardening'],
    ['I need a gardener', 'gardening'],
    ['Il faut un macon pour un mur en briques', 'masonry'],
    ['Pose de carrelage dans la cuisine', 'tiling'],
    ['My radiator does not heat', 'heating'],
    ['Mon chauffage ne marche plus', 'heating'],
    ['Réparation de portail et soudure', 'ironwork'],
    ['Changer ma fenetre aluminium', 'aluminium-joinery'],
    ['Je veux un demenagement samedi', 'moving'],
    ['Installer une parabole', 'satellite-tv'],
    ['أحتاج بستاني للحديقة', 'gardening'],
    ['تبليط الحمام', 'tiling'],
  ])('%s → %s', (message, expected) => {
    expect(findCategory(message)).toBe(expected);
  });

  it.each([
    ['jnina', 'gardening'],
    ['n7eb jardin w gazon', 'gardening'],
    ['n7eb banney', 'masonry'],
    ['n7eb maçon', 'masonry'],
    ['carro fl koujina', 'tiling'],
    ['blat fl hammem', 'tiling'],
    ['sakhan ma yskhounch', 'heating'],
    ['n7eb 7added', 'ironwork'],
    ['fenetre aluminium', 'aluminium-joinery'],
    ['tan9il el 3afech demenagement', 'moving'],
    ['n7eb parabole w recepteur', 'satellite-tv'],
    ['عندي جنينة', 'gardening'],
    ['نحب بنّاي', 'masonry'],
    ['كارو في الكوجينة', 'tiling'],
    ['شوفاج', 'heating'],
    ['نحب حدّاد', 'ironwork'],
    ['ألومينيوم', 'aluminium-joinery'],
    ['تنقيل', 'moving'],
    ['ريسيفور', 'satellite-tv'],
  ])('derja word validated by Malek: %s → %s', (message, expected) => {
    expect(findCategory(message)).toBe(expected);
  });

  it('does not use "alu" as a keyword', () => {
    expect(findCategory('alu')).toBeNull();
  });

  it('leaves the water heater to plumbing, as before', () => {
    expect(findCategory('Mon chauffe eau fuit')).toBe('plumbing');
  });
});

describe('one typo in a long word', () => {
  it('finds the trade of a word with one wrong letter', () => {
    expect(findCategory('plombié urgent')).toBe('plumbing');
    expect(findCategory('peintrure du salon')).toBe('painting');
  });

  it('keeps short words exact', () => {
    expect(findCategory('tab')).toBeNull();
  });
});

describe('keywords that several trades could claim', () => {
  it('sends حدادة to ironwork, not to the locksmith', () => {
    expect(findCategory('حدادة')).toBe('ironwork');
  });

  it('finds the locksmith by its own words', () => {
    expect(findCategory('قفل')).toBe('locksmith');
    expect(findCategory('مفتاح')).toBe('locksmith');
    expect(findCategory('الباب مسكّر')).toBe('locksmith');
    expect(findCategory('مفتاح ضاع')).toBe('locksmith');
  });

  it('lets the longer phrase win: نقل أثاث is moving, أثاث alone is carpentry', () => {
    expect(findCategory('نقل أثاث')).toBe('moving');
    expect(findCategory('أثاث')).toBe('carpentry');
  });

  it('lets a keyword written as it is beat one found with a typo', () => {
    expect(findCategory('n7eb 7added lel chebabek')).toBe('ironwork');
  });

  it('knows the water heater in Arabic as heating', () => {
    expect(findCategory('سخان الماء معطل')).toBe('heating');
  });
});
