import { dur } from '@/lib/motion';
import { stackTransition, TAB_ANIMATION } from '@/lib/transitions';

// Reanimated needs the native worklets module, which Jest does not have: only `Easing` is used by motion.ts.
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => ({}) } }));
jest.mock('@/lib/theme', () => ({ useTheme: jest.fn() }));

describe('stackTransition', () => {
  it('fades a screen in during the short duration of the design (250 ms)', () => {
    expect(stackTransition(false)).toEqual({ animation: 'fade', animationDuration: dur.fast });
    expect(dur.fast).toBe(250);
  });

  it('does not animate at all with reduce motion on', () => {
    expect(stackTransition(true)).toEqual({ animation: 'none', animationDuration: 0 });
  });
});

describe('the tabs', () => {
  it('change instantly: the pill of the tab bar is the only movement', () => {
    expect(TAB_ANIMATION).toBe('none');
  });
});
