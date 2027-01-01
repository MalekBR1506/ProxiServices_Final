import type { ProviderProfile } from '@/components/provider/profile';
import {
  BIO_MAX,
  buildUpdateBody,
  changedFields,
  describeUpdateFailure,
  editStrings,
  fetchCategories,
  hasBody,
  updateProviderProfile,
  validateEdit,
  valuesFromProfile,
  type EditValues,
} from '@/components/provider/profile-edit';
import { ApiError, configureApi } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';
import { DELEGATIONS } from '@/lib/delegations';

// The logic of the edit form of the provider profile (PUT /api/provider/profile).

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

const category = (id: string, nameFr: string) => ({
  id,
  slug: id,
  nameFr,
  nameAr: nameFr,
  nameEn: nameFr,
  icon: 'tool',
});

const PROFILE: ProviderProfile = {
  id: 'cm4pp0001',
  name: 'Sami Trabelsi',
  email: 'provider@proxiservice.tn',
  phone: '+21698765432',
  delegation: 'Ben Arous',
  bio: 'Plombier depuis 10 ans.',
  latitude: 36.75,
  longitude: 10.22,
  ratingAvg: 4.8,
  ratingCount: 12,
  status: 'APPROVED',
  categories: [category('c1', 'Plomberie'), category('c2', 'Électricité')],
};

function answer(status: number, body?: unknown) {
  fetchMock.mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  });
}

const apiError = (code: string, fields?: Record<string, string>) =>
  new ApiError({ status: 400, code, message: 'English message', fields });

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = API;
  configureApi({ getToken: () => 'token', onUnauthorized: jest.fn() });
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  configureApi(null);
});

describe('values of the form', () => {
  it('starts from the profile, with the phone without +216', () => {
    expect(valuesFromProfile(PROFILE)).toEqual({
      bio: 'Plombier depuis 10 ans.',
      phone: '98765432',
      delegation: 'Ben Arous',
      categoryIds: ['c1', 'c2'],
      location: { latitude: 36.75, longitude: 10.22 },
    });
  });

  it('has no location while the profile has none', () => {
    expect(valuesFromProfile({ ...PROFILE, latitude: null, longitude: null }).location).toBeNull();
  });

  it('has no delegation when the profile has none yet', () => {
    expect(valuesFromProfile({ ...PROFILE, delegation: '' }).delegation).toBeNull();
  });
});

describe('the body of the update', () => {
  const initial = valuesFromProfile(PROFILE);

  it('is empty when nothing changed', () => {
    expect(buildUpdateBody(initial, initial)).toEqual({});
    expect(hasBody(buildUpdateBody(initial, initial))).toBe(false);
  });

  it('has only the fields that changed', () => {
    const current: EditValues = { ...initial, bio: '  Nouvelle présentation  ' };
    expect(buildUpdateBody(initial, current)).toEqual({ bio: 'Nouvelle présentation' });
  });

  it('sends the phone compact, with its changes only', () => {
    const body = buildUpdateBody(initial, { ...initial, phone: '22 333 444' });
    expect(body).toEqual({ phone: '22333444' });
  });

  it('sends the delegation and the categories', () => {
    const body = buildUpdateBody(initial, {
      ...initial,
      delegation: 'La Marsa',
      categoryIds: ['c3'],
    });
    expect(body).toEqual({ delegation: 'La Marsa', categoryIds: ['c3'] });
  });

  it('does not see a different order of the categories as a change', () => {
    expect(changedFields(initial, { ...initial, categoryIds: ['c2', 'c1'] })).toEqual([]);
  });

  it('sends the latitude and the longitude together, only when the point changed', () => {
    const moved = { ...initial, location: { latitude: 36.80021234567, longitude: 10.1858 } };
    expect(buildUpdateBody(initial, moved)).toEqual({ latitude: 36.800212, longitude: 10.1858 });
    expect(buildUpdateBody(initial, { ...initial, bio: 'x' })).toEqual({ bio: 'x' });
  });

  it('never sends the status or the ratings', () => {
    const body = buildUpdateBody(initial, {
      bio: 'x',
      phone: '22333444',
      delegation: 'Tunis',
      categoryIds: ['c9'],
      location: { latitude: 36.8, longitude: 10.1 },
    });
    expect(Object.keys(body).sort()).toEqual([
      'bio',
      'categoryIds',
      'delegation',
      'latitude',
      'longitude',
      'phone',
    ]);
  });
});

describe('validateEdit', () => {
  const initial = valuesFromProfile(PROFILE);

  it('accepts the untouched profile', () => {
    expect(validateEdit(initial, initial)).toEqual({});
  });

  it('refuses a bio over the limit', () => {
    const errors = validateEdit(initial, { ...initial, bio: 'a'.repeat(BIO_MAX + 1) });
    expect(errors.bio).toBe(editStrings.bioTooLong);
    expect(validateEdit(initial, { ...initial, bio: 'a'.repeat(BIO_MAX) })).toEqual({});
  });

  it('accepts an empty bio', () => {
    expect(validateEdit(initial, { ...initial, bio: '' })).toEqual({});
  });

  it('refuses an empty or wrong phone', () => {
    expect(validateEdit(initial, { ...initial, phone: '' }).phone).toBe(editStrings.phoneRequired);
    expect(validateEdit(initial, { ...initial, phone: '12345678' }).phone).toBe(
      editStrings.phoneInvalid,
    );
    expect(validateEdit(initial, { ...initial, phone: '2233' }).phone).toBe(
      editStrings.phoneInvalid,
    );
    expect(validateEdit(initial, { ...initial, phone: '22 333 444' })).toEqual({});
  });

  it('wants at least one category', () => {
    expect(validateEdit(initial, { ...initial, categoryIds: [] }).categoryIds).toBe(
      editStrings.categoriesRequired,
    );
  });

  it('does not block on a field that was not touched', () => {
    const old = valuesFromProfile({ ...PROFILE, delegation: '', bio: 'a'.repeat(BIO_MAX + 20) });
    expect(validateEdit(old, { ...old, phone: '22333444' })).toEqual({});
  });

  it('offers only delegations of the list', () => {
    expect(DELEGATIONS.some((d) => d.name === initial.delegation)).toBe(true);
  });
});

describe('describeUpdateFailure', () => {
  it('turns the fields of the API into French texts', () => {
    const failure = describeUpdateFailure(
      apiError('VALIDATION_ERROR', {
        bio: 'too long',
        phone: 'invalid',
        delegation: 'unknown',
        categoryIds: 'unknown id',
      }),
    );
    expect(failure.form).toBeNull();
    expect(failure.fields).toEqual({
      bio: editStrings.bioTooLong,
      phone: editStrings.phoneInvalid,
      delegation: editStrings.delegationInvalid,
      categoryIds: editStrings.categoriesInvalid,
    });
  });

  it('says there is nothing to save when the body was empty', () => {
    const failure = describeUpdateFailure(apiError('VALIDATION_ERROR', { body: 'empty' }));
    expect(failure.form).toBe(editStrings.noChange);
  });

  it('shows a point outside Tunisia under the location field', () => {
    expect(describeUpdateFailure(apiError('OUTSIDE_TUNISIA'))).toEqual({
      fields: { location: errorMessage('OUTSIDE_TUNISIA') },
      form: null,
    });
  });

  it('has a text for the profile not found, the wrong role and the network', () => {
    expect(describeUpdateFailure(apiError('NOT_FOUND')).form).toBe(editStrings.notFound);
    expect(describeUpdateFailure(apiError('FORBIDDEN')).form).toBe(editStrings.forbidden);
    expect(describeUpdateFailure(new Error('boom')).form).toEqual(expect.any(String));
    expect(describeUpdateFailure(apiError('NETWORK_ERROR')).form).toEqual(expect.any(String));
  });

  it('never shows the English message of the API', () => {
    const failure = describeUpdateFailure(apiError('SERVER_ERROR'));
    expect(failure.form).not.toContain('English');
  });
});

describe('requests', () => {
  it('PUTs the body and returns the profile', async () => {
    answer(200, { profile: { ...PROFILE, bio: 'Nouveau' } });
    const profile = await updateProviderProfile({ bio: 'Nouveau' });
    expect(profile.bio).toBe('Nouveau');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/provider/profile`);
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ bio: 'Nouveau' });
  });

  it('throws the error of the API with its fields', async () => {
    answer(400, {
      error: { code: 'VALIDATION_ERROR', message: 'Invalid', fields: { phone: 'bad' } },
    });
    await expect(updateProviderProfile({ phone: '1' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      fields: { phone: 'bad' },
    });
  });

  it('refuses an answer without a profile', async () => {
    answer(200, { nope: true });
    await expect(updateProviderProfile({ bio: 'x' })).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('loads the categories', async () => {
    answer(200, { items: [category('c1', 'Plomberie')] });
    const items = await fetchCategories();
    expect(items).toHaveLength(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/categories`);
  });

  it('refuses a wrong list of categories', async () => {
    answer(200, { items: [{ id: 1 }] });
    await expect(fetchCategories()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});
