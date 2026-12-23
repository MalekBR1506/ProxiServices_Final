import { codeSentAt, codeTime, markCodeSent } from '@/components/auth/code-timer';
import { confirmError } from '@/components/auth/password-reset';
import { passwordFieldStrings } from '@/components/auth/strings';

describe('the countdown of a code', () => {
  const at = 1_000_000;

  it('counts down from 15 minutes and turns urgent in the last one', () => {
    expect(codeTime(at, at + 2000)).toMatchObject({ clock: '14:58', urgent: false, slow: false });
    expect(codeTime(at, at + 61_000).slow).toBe(true);
    expect(codeTime(at, at + 14 * 60_000)).toMatchObject({ clock: '1:00', urgent: true });
    expect(codeTime(at, at + 15 * 60_000)).toMatchObject({ clock: '0:00', expired: true });
  });

  it('knows when a code was sent only for that email', () => {
    markCodeSent('Amine@Test.tn ', at);
    expect(codeSentAt('amine@test.tn')).toBe(at);
    expect(codeSentAt('other@test.tn')).toBeNull();
  });
});

describe('the confirmation of a new password', () => {
  it('must be the same text', () => {
    expect(confirmError('Nouveau1234', 'Nouveau1234')).toBeUndefined();
    expect(confirmError('Nouveau1234', 'Nouveau1235')).toBe(passwordFieldStrings.mismatch);
  });
});
