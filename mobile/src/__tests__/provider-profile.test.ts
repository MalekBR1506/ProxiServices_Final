import { editStrings } from '@/components/provider/profile-edit';
import i18n from '@/i18n';
import {
  bioText,
  categoryLabel,
  fetchProviderProfile,
  isProviderProfile,
  profileErrorMessage,
  profileStrings,
} from '@/components/provider/profile';
import { ApiError, configureApi } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';

// The logic of the provider profile on the Profil tab (GET /api/provider/profile). The project has no
// render library, so the screen is tested through what it calls.

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

const PROFILE = {
  id: 'cm4pp0001',
  name: 'Sami Trabelsi',
  email: 'provider@proxiservice.tn',
  phone: '+21698765432',
  delegation: 'Ben Arous',
  bio: 'Plombier depuis 10 ans.',
  latitude: 36.7517,
  longitude: 10.2245,
  ratingAvg: 4.8,
  ratingCount: 12,
  status: 'APPROVED',
  categories: [
    {
      id: 'c1',
      slug: 'plumbing',
      nameFr: 'Plomberie',
      nameAr: 'سباكة',
      nameEn: 'Plumbing',
      icon: 'droplet',
    },
    {
      id: 'c2',
      slug: 'electricity',
      nameFr: 'Électricité',
      nameAr: 'كهرباء',
      nameEn: 'Electricity',
      icon: 'zap',
    },
  ],
};

function answer(status: number, body?: unknown) {
  fetchMock.mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  });
}

const contractError = (code: string) => ({
  error: { code, message: 'English message for developers' },
});

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = API;
  configureApi({ getToken: () => 'token-of-the-provider', onUnauthorized: jest.fn() });
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  configureApi(null);
});

describe('fetchProviderProfile', () => {
  it('calls GET /api/provider/profile with the token and gives the profile', async () => {
    answer(200, { profile: PROFILE });

    const profile = await fetchProviderProfile();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/provider/profile`);
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer token-of-the-provider');
    expect(profile.name).toBe('Sami Trabelsi');
    expect(profile.delegation).toBe('Ben Arous');
    expect(profile.categories.map((category) => categoryLabel(category, 'fr'))).toEqual([
      'Plomberie',
      'Électricité',
    ]);
  });

  it.each([
    ['no profile key', {}],
    ['a profile that is not an object', { profile: 'x' }],
    ['a profile without a name', { profile: { ...PROFILE, name: undefined } }],
    ['a category that is not an object', { profile: { ...PROFILE, categories: ['x'] } }],
  ])('throws INVALID_RESPONSE for %s', async (_label, body) => {
    answer(200, body);

    await expect(fetchProviderProfile()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('throws the ApiError of the server (a 404 NOT_FOUND here)', async () => {
    answer(404, contractError('NOT_FOUND'));

    await expect(fetchProviderProfile()).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });
});

describe('isProviderProfile', () => {
  it('accepts the profile of the contract, with an empty bio and no category', () => {
    expect(isProviderProfile(PROFILE)).toBe(true);
    expect(isProviderProfile({ ...PROFILE, bio: '', categories: [] })).toBe(true);
    expect(isProviderProfile({ ...PROFILE, latitude: null, longitude: null })).toBe(true);
  });

  it.each([null, undefined, 'profile', 12, [], {}])('refuses %p', (value) => {
    expect(isProviderProfile(value)).toBe(false);
  });
});

describe('the texts of a failure', () => {
  const apiError = (code: string, status: number) =>
    new ApiError({ status, code, message: 'English message for developers' });

  it('a missing profile says so, in French', () => {
    expect(profileErrorMessage(apiError('NOT_FOUND', 404))).toBe(profileStrings.notFound);
  });

  it('no network says the server can not be reached', () => {
    expect(profileErrorMessage(apiError('NETWORK_ERROR', 0))).toBe(errorMessage('NETWORK_ERROR'));
  });

  it('any other error is the generic text, never the English message', () => {
    const text = profileErrorMessage(apiError('INTERNAL_ERROR', 500));
    expect(text).toBe('Une erreur est survenue.');
    expect(text).not.toMatch(/developers/);
    expect(profileErrorMessage(new Error('boom'))).toBe('Une erreur est survenue.');
  });
});

describe('categoryLabel', () => {
  const trade = { nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing' };

  it('gives the name of the trade in the language asked', () => {
    expect(categoryLabel(trade, 'fr')).toBe('Plomberie');
    expect(categoryLabel(trade, 'ar')).toBe('سباكة');
    expect(categoryLabel(trade, 'en')).toBe('Plumbing');
  });

  it('uses the language of the app by default (French in the tests)', () => {
    expect(categoryLabel(trade)).toBe('Plomberie');
  });
});

describe('bioText', () => {
  it('gives the bio without the spaces around it', () => {
    expect(bioText({ bio: '  Plombier depuis 10 ans.  ' })).toBe('Plombier depuis 10 ans.');
  });

  it('is null for an empty bio or a bio of spaces: the screen shows its own text instead', () => {
    expect(bioText({ bio: '' })).toBeNull();
    expect(bioText({ bio: '   \n ' })).toBeNull();
    expect(profileStrings.emptyBio).toMatch(/pas encore/);
  });
});

describe('the Profil tab of a provider in Arabic', () => {
  afterEach(async () => {
    await i18n.changeLanguage('fr');
  });

  it('shows "Présentation", "Métiers", "Modifier mon profil" and "Supprimer mon compte" in Arabic', async () => {
    await i18n.changeLanguage('fr');
    const french = [
      profileStrings.bioTitle,
      profileStrings.categoriesTitle,
      editStrings.editButton,
      i18n.t('account.delete.title'),
    ];
    expect(french).toEqual([
      'Présentation',
      'Métiers',
      'Modifier mon profil',
      'Supprimer mon compte',
    ]);

    await i18n.changeLanguage('ar');
    const arabic = [
      profileStrings.bioTitle,
      profileStrings.categoriesTitle,
      editStrings.editButton,
      i18n.t('account.delete.title'),
    ];
    arabic.forEach((text, index) => {
      expect(text).toMatch(/[\u0600-\u06FF]/);
      expect(text).not.toBe(french[index]);
    });
  });

  it('shows the trade names in Arabic when the app is in Arabic', async () => {
    await i18n.changeLanguage('ar');
    const names = PROFILE.categories.map((category) => categoryLabel(category, 'ar'));
    for (const name of names) expect(name).toMatch(/[\u0600-\u06FF]/);
  });
});
