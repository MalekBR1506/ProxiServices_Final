import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import WelcomeScreen from '@/app/(auth)/welcome';
import { welcomeStrings } from '@/components/auth/welcome';

// The real screen is drawn (the Screen of the UI kit, the slides, the buttons). Only what needs the phone is
// replaced: the router, the secure mockStore and the animation library.
// Reanimated needs the phone: a small stand-in with the parts these screens use (no animation runs).
jest.mock('react-native-reanimated', () => {
  const { View, Text } = jest.requireActual('react-native');
  const entering = { duration: () => entering, delay: () => entering };
  const Easing = { bezier: () => () => 0, out: (f: unknown) => f, cubic: () => 0, linear: () => 0 };
  return {
    __esModule: true,
    default: { View, Text, ScrollView: View, createAnimatedComponent: (c: unknown) => c },
    Easing,
    FadeIn: entering,
    FadeOut: entering,
    useSharedValue: (value: unknown) => ({ value, get: () => value, set: () => undefined }),
    useAnimatedStyle: () => ({}),
    useAnimatedScrollHandler: () => () => undefined,
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
    withDelay: (_delay: number, value: unknown) => value,
    runOnJS: (fn: unknown) => fn,
  };
});

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
}));

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockStore.delete(key);
  }),
}));

// A phone of 390 x 844 with a notch: the safe-area values are fixed, so the test does not need the phone.
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const drawn = () =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <WelcomeScreen />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  mockReplace.mockReset();
  mockStore.clear();
});

describe('the welcome screen, drawn', () => {
  it('fills the screen: the content of a Screen without scroll has flex: 1, or the slides collapse', async () => {
    await drawn();

    // The view that holds the slides is the content of the Screen: it must grow to the height of the screen.
    const content = screen.getByTestId('welcome-slides').parent;
    expect(StyleSheet.flatten(content?.props.style).flex).toBe(1);
  });

  it('shows the logo, the first slide, "Passer" and "Suivant", but not the account buttons yet', async () => {
    await drawn();

    expect(screen.getByText(welcomeStrings.skip)).toBeTruthy();
    expect(screen.getByText(welcomeStrings.next)).toBeTruthy();
    expect(screen.queryByText(welcomeStrings.haveAccount)).toBeNull();
    expect(screen.queryByText(welcomeStrings.createAccount)).toBeNull();
  });

  it('does not save the flag when the slides open, nor when "Passer" is pressed', async () => {
    await drawn();
    await fireEvent.press(screen.getByText(welcomeStrings.skip));

    expect(screen.getByText(welcomeStrings.haveAccount)).toBeTruthy();
    expect(mockStore.size).toBe(0);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('saves the flag and opens the login with "J\'ai déjà un compte"', async () => {
    await drawn();
    await fireEvent.press(screen.getByText(welcomeStrings.skip));
    await act(async () => {
      await fireEvent.press(screen.getByText(welcomeStrings.haveAccount));
    });

    expect([...mockStore.values()]).toEqual(['1']);
    expect(mockReplace).toHaveBeenCalledWith('/login');
  });

  it('saves the flag and opens the sign-up with "Créer un compte"', async () => {
    await drawn();
    await fireEvent.press(screen.getByText(welcomeStrings.skip));
    await act(async () => {
      await fireEvent.press(screen.getByText(welcomeStrings.createAccount));
    });

    expect([...mockStore.values()]).toEqual(['1']);
    expect(mockReplace).toHaveBeenCalledWith('/register');
  });
});
