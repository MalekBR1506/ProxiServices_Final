import { formatCount } from '@/components/home/format';

// Intl writes the thousands separator as a narrow no-break space: compare with a plain space.
const plain = (text: string) => text.replaceAll(/\s/g, ' ');

describe('formatCount', () => {
  it('writes thousands with a space, like the design (1 240)', () => {
    expect(plain(formatCount(1240, 0))).toBe('1 240');
  });

  it('writes the decimal with a comma in French (4,8)', () => {
    expect(formatCount(4.8, 1)).toBe('4,8');
  });

  it('keeps the decimals while counting up, and starts at zero', () => {
    expect(formatCount(0, 1)).toBe('0,0');
    expect(formatCount(0, 0)).toBe('0');
    expect(formatCount(0.5 * 4.8, 1)).toBe('2,4');
  });

  it('rounds the integer steps of the count-up', () => {
    expect(formatCount(0.5 * 15, 0)).toBe('8');
  });
});
