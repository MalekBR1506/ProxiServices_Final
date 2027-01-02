import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MAX_UNTRUSTED_LENGTH, untrusted } from '../untrusted.js';

describe('untrusted (text written by users)', () => {
  it('puts the text in an untrustedText field', () => {
    assert.deepEqual(untrusted('Travail propre.'), { untrustedText: 'Travail propre.' });
    assert.deepEqual(untrusted(''), { untrustedText: '' });
  });

  it('cuts a long text and says so with "…"', () => {
    const cut = untrusted('a'.repeat(MAX_UNTRUSTED_LENGTH + 50));
    assert.equal(cut?.untrustedText, `${'a'.repeat(MAX_UNTRUSTED_LENGTH)}…`);
    assert.deepEqual(untrusted('abcdef', 3), { untrustedText: 'abc…' });
    assert.deepEqual(untrusted('abc', 3), { untrustedText: 'abc' });
  });

  it('counts an accent or an emoji as one character, and never cuts one in two', () => {
    assert.deepEqual(untrusted('éé👍👍', 3), { untrustedText: 'éé👍…' });
  });

  it('gives null when there is no text', () => {
    assert.equal(untrusted(null), null);
    assert.equal(untrusted(undefined), null);
    assert.equal(untrusted(42), null);
  });
});
