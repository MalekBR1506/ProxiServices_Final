import { describe, expect, it } from 'vitest';

import { dominantScript, replyMatchesScript, scriptHint } from '../../lib/chatbot/reply-script';

describe('dominantScript', () => {
  it.each([
    ['عسلامة', 'arabic'],
    ['لافابو يقطر', 'arabic'],
    ['3andi mochkla fel robinet', 'latin'],
    ["Fuite d'eau sous l'evier", 'latin'],
    ['clim عندي', 'arabic'],
    ['198', null],
    ['', null],
    ['🙂', null],
  ] as const)('"%s" is %s', (text, script) => {
    expect(dominantScript(text)).toBe(script);
  });
});

describe('replyMatchesScript', () => {
  it('matches the same script and refuses the other one, both ways', () => {
    expect(replyMatchesScript('عسلامة', 'مرحبا بيك')).toBe(true);
    expect(replyMatchesScript('عسلامة', 'Marhba bik')).toBe(false);
    expect(replyMatchesScript('Bonjour', 'Bonjour, je vous écoute')).toBe(true);
    expect(replyMatchesScript('Bonjour', 'مرحبا')).toBe(false);
  });

  it('accepts a few words of the other script (a trade name, a number)', () => {
    expect(
      replyMatchesScript('لافابو يقطر', 'فهمتك، اللافابو يقطر. كلّم الحماية المدنية على 198'),
    ).toBe(true);
    expect(replyMatchesScript('عندي مشكل', 'فهمتك، عندك مشكل في clim')).toBe(true);
  });

  it('can not be wrong when the message or the reply has no letter', () => {
    expect(replyMatchesScript('2', 'Marhba bik')).toBe(true);
    expect(replyMatchesScript('عسلامة', '198')).toBe(true);
  });
});

describe('scriptHint', () => {
  it('asks for Arabic letters for an Arabic message and for Latin letters for a Latin one', () => {
    expect(scriptHint('عسلامة')).toMatch(/Arabic letters/);
    expect(scriptHint('عسلامة')).toMatch(/No Latin letters/);
    expect(scriptHint('Fuite d’eau')).toMatch(/Latin letters/);
    expect(scriptHint('Fuite d’eau')).toMatch(/No Arabic letters/);
  });
});
