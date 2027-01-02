import { LEGAL_TEXT } from '@/components/legal/legal-text';
import {
  isRightToLeft,
  legalBlocks,
  legalKindFromParam,
  legalMarkdown,
  LEGAL_KINDS,
  parseLegal,
  parseSpans,
} from '@/components/legal/legal';
import { LANGUAGES, pickLanguage } from '@/i18n/languages';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

describe('the language of the screen', () => {
  const titles = {
    privacy: {
      fr: 'Politique de confidentialité',
      ar: 'سياسة الخصوصية',
      en: 'Privacy policy',
    },
    terms: { fr: "Conditions d'utilisation", ar: 'شروط الاستعمال', en: 'Terms of use' },
  } as const;

  it.each(LEGAL_KINDS.flatMap((kind) => LANGUAGES.map((language) => [kind, language] as const)))(
    '%s opens in %s with its own title',
    (kind, language) => {
      const [first] = legalBlocks(kind, language);

      expect(first?.type).toBe('title');
      expect(first?.type === 'title' ? first.spans[0]?.text : '').toBe(titles[kind][language]);
    },
  );

  it('follows the language of the app, French when it is not one of ours', () => {
    expect(legalMarkdown('terms', pickLanguage('ar-TN'))).toBe(LEGAL_TEXT.terms.ar);
    expect(legalMarkdown('terms', pickLanguage('en-US'))).toBe(LEGAL_TEXT.terms.en);
    expect(legalMarkdown('terms', pickLanguage('de'))).toBe(LEGAL_TEXT.terms.fr);
  });

  it('writes Arabic from right to left, and only Arabic', () => {
    expect(isRightToLeft('ar')).toBe(true);
    expect(isRightToLeft('fr')).toBe(false);
    expect(isRightToLeft('en')).toBe(false);
  });

  it('has Arabic text in the Arabic files and none in the others', () => {
    const arabic = /[\u0600-\u06FF]/;
    expect(arabic.test(LEGAL_TEXT.privacy.ar)).toBe(true);
    expect(arabic.test(LEGAL_TEXT.terms.ar)).toBe(true);
    expect(arabic.test(LEGAL_TEXT.privacy.fr)).toBe(false);
    expect(arabic.test(LEGAL_TEXT.terms.en)).toBe(false);
  });
});

describe('the draft warning and the open points', () => {
  it.each([
    ['fr', "Brouillon, à faire vérifier, ce n'est pas un avis juridique", '[À compléter'],
    ['en', 'Draft, to be checked, this is not legal advice', '[To complete'],
    ['ar', 'مسودة، تحتاج إلى مراجعة، وليست استشارة قانونية', '[يجب إكماله'],
  ] as const)(
    'is at the top of both documents in %s, with its open points marked',
    (language, warning, open) => {
      for (const kind of LEGAL_KINDS) {
        const note = legalBlocks(kind, language).find((block) => block.type === 'note');

        expect(note?.type === 'note' ? note.spans.map((span) => span.text).join('') : '').toContain(
          warning,
        );
        expect(LEGAL_TEXT[kind][language]).toContain(open);
      }
    },
  );

  it('names the law and the authority in every language of the privacy policy', () => {
    for (const language of LANGUAGES) {
      expect(LEGAL_TEXT.privacy[language]).toContain('2004');
      expect(LEGAL_TEXT.privacy[language]).toContain(
        language === 'ar' ? 'الهيئة الوطنية لحماية المعطيات الشخصية' : 'INPDP',
      );
    }
  });

  it('has the same sections in the three languages', () => {
    for (const kind of LEGAL_KINDS) {
      const headings = (language: 'fr' | 'ar' | 'en') =>
        legalBlocks(kind, language).filter((block) => block.type === 'heading').length;

      expect(headings('ar')).toBe(headings('fr'));
      expect(headings('en')).toBe(headings('fr'));
    }
  });
});

describe('reading the Markdown', () => {
  it('splits bold text', () => {
    expect(parseSpans('a **b** c')).toEqual([
      { text: 'a ', bold: false },
      { text: 'b', bold: true },
      { text: ' c', bold: false },
    ]);
  });

  it('reads headings, a note, a list, a table and a paragraph', () => {
    const blocks = parseLegal(
      [
        '# Title',
        '',
        '> **Draft**',
        '> second line',
        '',
        '## Part',
        '',
        '- one',
        '- two',
        '',
        '| Data | Who | When |',
        '| --- | --- | --- |',
        '| Name | You | At sign-up |',
        '',
        'Some',
        'text',
      ].join('\n'),
    );

    expect(blocks.map((block) => block.type)).toEqual([
      'title',
      'note',
      'heading',
      'list',
      'table',
      'paragraph',
    ]);
    expect(blocks[3]).toMatchObject({ items: [[{ text: 'one' }], [{ text: 'two' }]] });
    expect(blocks[4]).toMatchObject({
      rows: [
        {
          title: [{ text: 'Name' }],
          fields: [
            { label: 'Who', spans: [{ text: 'You' }] },
            { label: 'When', spans: [{ text: 'At sign-up' }] },
          ],
        },
      ],
    });
    expect(blocks[5]).toMatchObject({ spans: [{ text: 'Some text' }] });
  });

  it('turns every row of the data table of the privacy policy into one card', () => {
    const table = legalBlocks('privacy', 'fr').find((block) => block.type === 'table');

    expect(table?.type === 'table' ? table.rows.length : 0).toBeGreaterThan(8);
  });
});

describe('the tab', () => {
  it('opens the privacy policy, or the terms with ?tab=terms', () => {
    expect(legalKindFromParam(undefined)).toBe('privacy');
    expect(legalKindFromParam('terms')).toBe('terms');
    expect(legalKindFromParam(['terms'])).toBe('terms');
    expect(legalKindFromParam('other')).toBe('privacy');
  });

  it('has a label in every language', () => {
    for (const dictionary of [fr, ar, en]) {
      expect(dictionary.legal.privacyTab).not.toBe('');
      expect(dictionary.legal.termsTab).not.toBe('');
      expect(dictionary.legal.title).not.toBe('');
      expect(dictionary.legal.tabs).not.toBe('');
    }
    expect(fr.legal.privacyTab).toBe('Confidentialité');
    expect(fr.legal.termsTab).toBe('Conditions');
  });
});
