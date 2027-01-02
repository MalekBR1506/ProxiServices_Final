// Runs before every test file. The tests are written for the French texts, but jest-expo's phone can
// report another language, and AsyncStorage has no native module in jest: so the phone is French and
// the saved language is an empty store. A test that needs another phone language mocks it itself.
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'fr' }],
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
  },
}));
