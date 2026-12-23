import { LANGUAGE_PATH, syncLanguage } from '@/components/notify/language';
import { api } from '@/lib/api';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('telling the server the language of the app', () => {
  it('sends only the language', async () => {
    const patch = jest.spyOn(api, 'patch').mockResolvedValue({});

    await expect(syncLanguage('ar')).resolves.toBe(true);

    expect(patch).toHaveBeenCalledWith(LANGUAGE_PATH, { language: 'ar' });
  });

  it('does not throw when the server can not be reached', async () => {
    jest.spyOn(api, 'patch').mockRejectedValue(new Error('offline'));

    await expect(syncLanguage('fr')).resolves.toBe(false);
  });
});
