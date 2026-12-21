import {
  buildServiceBody,
  createService,
  deleteService,
  deleteErrorMessage,
  describeServiceFailure,
  confirmDeleteMessage,
  durationText,
  EMPTY_VALUES,
  fetchServices,
  isProviderService,
  listErrorMessage,
  parsePrice,
  priceRangeText,
  serviceStrings,
  updateService,
  validateService,
  valuesFromService,
  type ProviderService,
  type ServiceValues,
} from '@/components/provider/services';
import { ApiError, configureApi } from '@/lib/api';

// The logic of the services of the provider: the form, the body, the price texts, the errors and the
// requests of /api/provider/services.

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

const SERVICE: ProviderService = {
  id: 'sv1',
  categoryId: 'c1',
  title: 'Réparation de fuite',
  description: 'Fuite sous évier.',
  priceMin: 40,
  priceMax: 80.5,
  durationMin: 60,
};

const VALID: ServiceValues = {
  categoryId: 'c1',
  title: 'Réparation de fuite',
  description: '',
  priceMin: '',
  priceMax: '',
  duration: '',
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

describe('parsePrice', () => {
  it('reads dinars with a dot or a comma, up to 3 decimals', () => {
    expect(parsePrice('40')).toEqual({ value: 40 });
    expect(parsePrice(' 40,5 ')).toEqual({ value: 40.5 });
    expect(parsePrice('40.250')).toEqual({ value: 40.25 });
    expect(parsePrice('0,001')).toEqual({ value: 0.001 });
  });

  it('refuses what is not a price', () => {
    for (const text of ['abc', '4 0', '-5', '40.1234', '40,', '.5', '1e3']) {
      expect(parsePrice(text)).toEqual({ problem: 'invalid' });
    }
  });

  it('refuses 0 and prices above the limit', () => {
    expect(parsePrice('0')).toEqual({ problem: 'positive' });
    expect(parsePrice('0,000')).toEqual({ problem: 'positive' });
    expect(parsePrice('9999999,999')).toEqual({ value: 9999999.999 });
    expect(parsePrice('10000000')).toEqual({ problem: 'tooHigh' });
  });
});

describe('validateService', () => {
  it('accepts a title and a category alone', () => {
    expect(validateService(VALID)).toEqual({});
  });

  it('wants a category', () => {
    expect(validateService({ ...VALID, categoryId: null }).categoryId).toBe(
      serviceStrings.categoryRequired,
    );
  });

  it('wants a title of 3 to 80 characters, trimmed', () => {
    expect(validateService({ ...VALID, title: '  ab  ' }).title).toBe(serviceStrings.titleLength);
    expect(validateService({ ...VALID, title: 'abc' })).toEqual({});
    expect(validateService({ ...VALID, title: 'a'.repeat(80) })).toEqual({});
    expect(validateService({ ...VALID, title: 'a'.repeat(81) }).title).toBe(
      serviceStrings.titleLength,
    );
  });

  it('limits the description to 500 characters', () => {
    expect(validateService({ ...VALID, description: 'a'.repeat(500) })).toEqual({});
    expect(validateService({ ...VALID, description: 'a'.repeat(501) }).description).toBe(
      serviceStrings.descriptionTooLong,
    );
  });

  it('checks each price, and that the maximum is not under the minimum', () => {
    expect(validateService({ ...VALID, priceMin: 'x' }).priceMin).toBe(serviceStrings.priceInvalid);
    expect(validateService({ ...VALID, priceMax: '0' }).priceMax).toBe(
      serviceStrings.pricePositive,
    );
    expect(validateService({ ...VALID, priceMin: '80', priceMax: '40' }).priceMax).toBe(
      serviceStrings.priceMaxBelowMin,
    );
    expect(validateService({ ...VALID, priceMin: '40', priceMax: '40' })).toEqual({});
    expect(validateService({ ...VALID, priceMin: '40' })).toEqual({});
    expect(validateService({ ...VALID, priceMax: '80' })).toEqual({});
  });

  it('wants a whole number of minutes above 0', () => {
    for (const duration of ['0', '1,5', '-3', 'abc', '2147483648']) {
      expect(validateService({ ...VALID, duration }).duration).toBe(serviceStrings.durationInvalid);
    }
    expect(validateService({ ...VALID, duration: '90' })).toEqual({});
  });
});

describe('buildServiceBody', () => {
  it('sends only the category and the title when the rest is empty', () => {
    expect(buildServiceBody({ ...VALID, title: '  Fuite  ' })).toEqual({
      categoryId: 'c1',
      title: 'Fuite',
    });
  });

  it('sends the prices and the duration as numbers', () => {
    const body = buildServiceBody({
      ...VALID,
      description: ' Sous évier ',
      priceMin: '40,5',
      priceMax: '80',
      duration: '90',
    });
    expect(body).toEqual({
      categoryId: 'c1',
      title: 'Réparation de fuite',
      description: 'Sous évier',
      priceMin: 40.5,
      priceMax: 80,
      durationMin: 90,
    });
  });

  it('never sends a provider id', () => {
    expect(Object.keys(buildServiceBody(valuesFromService(SERVICE))).sort()).toEqual([
      'categoryId',
      'description',
      'durationMin',
      'priceMax',
      'priceMin',
      'title',
    ]);
  });

  it('starts an edit from the service, with a comma for the decimals', () => {
    expect(valuesFromService(SERVICE)).toEqual({
      categoryId: 'c1',
      title: 'Réparation de fuite',
      description: 'Fuite sous évier.',
      priceMin: '40',
      priceMax: '80,5',
      duration: '60',
    });
    expect(valuesFromService({ ...SERVICE, priceMin: null, durationMin: null }).priceMin).toBe('');
    expect(EMPTY_VALUES.categoryId).toBeNull();
  });
});

// The prices use no-break spaces (lib/format.ts): plain spaces here, to read the tests easily.
const plain = (text: string | null) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ');

describe('texts of the list', () => {
  it('writes the price range', () => {
    expect(plain(priceRangeText({ priceMin: 40, priceMax: 80 }))).toBe('40 – 80 DT');
    expect(plain(priceRangeText({ priceMin: 40, priceMax: 80.5 }))).toBe('40 – 80,5 DT');
    expect(plain(priceRangeText({ priceMin: 60, priceMax: 60 }))).toBe('60 DT');
    expect(plain(priceRangeText({ priceMin: 40, priceMax: null }))).toBe('À partir de 40 DT');
    expect(plain(priceRangeText({ priceMin: null, priceMax: 80 }))).toBe("Jusqu'à 80 DT");
    expect(priceRangeText({ priceMin: null, priceMax: null })).toBe(serviceStrings.noPrice);
  });

  it('writes the price range in English and Arabic', () => {
    expect(plain(priceRangeText({ priceMin: 40, priceMax: 80.5 }, 'en'))).toBe('40 – 80.5 DT');
    expect(plain(priceRangeText({ priceMin: 40, priceMax: null }, 'en'))).toBe('From 40 DT');
    expect(plain(priceRangeText({ priceMin: null, priceMax: null }, 'en'))).toBe(
      'Price on request',
    );
    expect(plain(priceRangeText({ priceMin: null, priceMax: 80 }, 'ar'))).toMatch(/^حتى .*د\.ت$/);
  });

  it('writes the duration in English and Arabic', () => {
    expect(durationText({ durationMin: 90 }, 'en')).toBe('1 h 30');
    expect(durationText({ durationMin: 45 }, 'ar')).toBe('45 د');
    expect(durationText({ durationMin: 90 }, 'ar')).toBe('1 س 30 د');
  });

  it('writes the delete confirmation with the title of the service', () => {
    expect(confirmDeleteMessage('Fuite', 'fr')).toBe(
      '« Fuite » sera supprimé. Les réservations déjà faites sont conservées.',
    );
    expect(confirmDeleteMessage('Leak', 'en')).toContain('“Leak”');
  });

  it('writes the duration', () => {
    expect(durationText({ durationMin: null })).toBeNull();
    expect(durationText({ durationMin: 45 })).toBe('45 min');
    expect(durationText({ durationMin: 120 })).toBe('2 h');
    expect(durationText({ durationMin: 90 })).toBe('1 h 30');
    expect(durationText({ durationMin: 65 })).toBe('1 h 05');
  });
});

describe('errors', () => {
  it('turns the fields of the API into French texts', () => {
    const failure = describeServiceFailure(
      apiError('VALIDATION_ERROR', {
        categoryId: 'Unknown category: x',
        title: 'Must be at least 3 characters',
        description: 'too long',
        priceMin: 'Must be greater than 0',
        priceMax: 'Must be at least priceMin',
        durationMin: 'Must be a whole number',
      }),
    );
    expect(failure.form).toBeNull();
    expect(failure.fields).toEqual({
      categoryId: serviceStrings.categoryUnknown,
      title: serviceStrings.titleLength,
      description: serviceStrings.descriptionTooLong,
      priceMin: serviceStrings.priceInvalid,
      priceMax: serviceStrings.priceMaxBelowMin,
      duration: serviceStrings.durationInvalid,
    });
  });

  it('has a text for not found, forbidden, the network and a wrong error', () => {
    expect(describeServiceFailure(apiError('NOT_FOUND')).form).toBe(serviceStrings.notFound);
    expect(describeServiceFailure(apiError('FORBIDDEN')).form).toBe(serviceStrings.forbidden);
    expect(describeServiceFailure(apiError('NETWORK_ERROR')).form).toEqual(expect.any(String));
    expect(describeServiceFailure(new Error('boom')).form).toEqual(expect.any(String));
    expect(describeServiceFailure(apiError('VALIDATION_ERROR', { body: 'x' })).form).toEqual(
      expect.any(String),
    );
  });

  it('never shows the English message of the API', () => {
    expect(describeServiceFailure(apiError('SERVER_ERROR')).form).not.toContain('English');
    expect(listErrorMessage(apiError('NOT_FOUND'))).toBe(serviceStrings.profileNotFound);
    expect(deleteErrorMessage(apiError('NOT_FOUND'))).toBe(serviceStrings.notFound);
    expect(deleteErrorMessage(apiError('SERVER_ERROR'))).not.toContain('English');
  });
});

describe('requests', () => {
  it('checks the service object', () => {
    expect(isProviderService(SERVICE)).toBe(true);
    expect(isProviderService({ ...SERVICE, priceMin: '40.000' })).toBe(false);
    expect(isProviderService({ ...SERVICE, id: 1 })).toBe(false);
    expect(isProviderService(null)).toBe(false);
  });

  it('GETs the list', async () => {
    answer(200, { services: [SERVICE] });
    await expect(fetchServices()).resolves.toEqual([SERVICE]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/provider/services`);
    expect(init.method).toBe('GET');
  });

  it('refuses a wrong list', async () => {
    answer(200, { services: [{ id: 1 }] });
    await expect(fetchServices()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('POSTs a new service', async () => {
    answer(201, { service: SERVICE });
    await expect(createService({ categoryId: 'c1', title: 'Fuite' })).resolves.toEqual(SERVICE);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/provider/services`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ categoryId: 'c1', title: 'Fuite' });
  });

  it('PUTs an edited service on its id', async () => {
    answer(200, { service: SERVICE });
    await updateService('sv 1', { categoryId: 'c1', title: 'Fuite' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/provider/services/sv%201`);
    expect(init.method).toBe('PUT');
  });

  it('DELETEs a service without a body', async () => {
    answer(200, { service: SERVICE });
    await deleteService('sv1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/provider/services/sv1`);
    expect(init.method).toBe('DELETE');
    expect(init.body).toBeUndefined();
  });

  it('throws the error of the API with its fields', async () => {
    answer(400, {
      error: { code: 'VALIDATION_ERROR', message: 'Invalid', fields: { title: 'bad' } },
    });
    await expect(createService({ categoryId: 'c1', title: 'x' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      fields: { title: 'bad' },
    });
  });

  it('throws NOT_FOUND on a delete of a service that is gone', async () => {
    answer(404, { error: { code: 'NOT_FOUND', message: 'Service not found.' } });
    await expect(deleteService('gone')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses an answer without a service', async () => {
    answer(200, { nope: true });
    await expect(createService({ categoryId: 'c1', title: 'Fuite' })).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });
});
