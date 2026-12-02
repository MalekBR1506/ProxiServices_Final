import Index from '@/app/index';

describe('mobile test setup', () => {
  it('runs TypeScript tests with the jest-expo preset', () => {
    expect(1 + 1).toBe(2);
  });

  it('resolves the @/ alias to src/ and loads a React Native screen', () => {
    expect(typeof Index).toBe('function');
  });
});
