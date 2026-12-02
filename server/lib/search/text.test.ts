import { describe, expect, it } from 'vitest';

import { escapeLike } from './text';

describe('escapeLike', () => {
  it('leaves normal text unchanged', () => {
    expect(escapeLike('fuite d’eau')).toBe('fuite d’eau');
    expect(escapeLike('Électricité')).toBe('Électricité');
  });

  it('escapes % and _ so they are plain text', () => {
    expect(escapeLike('%')).toBe('\\%');
    expect(escapeLike('_')).toBe('\\_');
    expect(escapeLike('50%_off')).toBe('50\\%\\_off');
  });

  it('escapes the backslash itself', () => {
    expect(escapeLike('a\\b')).toBe('a\\\\b');
    expect(escapeLike('\\%')).toBe('\\\\\\%');
  });

  it('handles an empty string', () => {
    expect(escapeLike('')).toBe('');
  });
});
