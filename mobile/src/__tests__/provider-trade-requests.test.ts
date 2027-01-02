import i18n from '@/i18n';
import {
  createTradeRequest,
  fetchTradeRequests,
  isTradeRequest,
  loadErrorMessage,
  MAX_PENDING_TRADE_REQUESTS,
  sendErrorMessage,
  statusLabels,
  statusVariants,
  tradeRequestStrings,
  validateTradeText,
} from '@/components/provider/trade-requests';
import { ApiError, configureApi } from '@/lib/api';

// The trade requests of a provider: the check of the text, the labels, the requests and the errors.

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

const REQUEST = {
  id: 'tr1',
  text: 'Pisciniste',
  status: 'PENDING',
  reason: null,
  createdAt: '2026-12-18T10:00:00.000Z',
  decidedAt: null,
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

describe('validateTradeText', () => {
  it('accepts 3 to 60 characters, trimmed', () => {
    expect(validateTradeText('abc')).toBeNull();
    expect(validateTradeText('  pisciniste  ')).toBeNull();
    expect(validateTradeText('x'.repeat(60))).toBeNull();
  });

  it('refuses a text that is too short or too long once trimmed', () => {
    for (const text of ['', '  ', 'ab', '  ab  ', 'x'.repeat(61)]) {
      expect(validateTradeText(text)).toBe(tradeRequestStrings.textLength);
    }
  });
});

describe('labels', () => {
  it('has a French label and a badge colour for each status', () => {
    expect(statusLabels).toEqual({
      PENDING: 'En attente',
      ACCEPTED: 'Acceptée',
      REFUSED: 'Refusée',
    });
    expect(statusVariants).toEqual({ PENDING: 'warning', ACCEPTED: 'good', REFUSED: 'critical' });
  });
});

describe('requests', () => {
  it('lists the requests', async () => {
    answer(200, { tradeRequests: [REQUEST] });
    await expect(fetchTradeRequests()).resolves.toEqual([REQUEST]);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/provider/trade-requests`);
  });

  it('refuses an answer that is not a list of requests', async () => {
    answer(200, { tradeRequests: [{ id: 'x' }] });
    await expect(fetchTradeRequests()).rejects.toBeInstanceOf(ApiError);
    answer(200, {});
    await expect(fetchTradeRequests()).rejects.toBeInstanceOf(ApiError);
  });

  it('sends the trimmed text with POST and returns the request', async () => {
    answer(201, { tradeRequest: REQUEST });
    await expect(createTradeRequest('  Pisciniste ')).resolves.toEqual(REQUEST);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/provider/trade-requests`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ text: 'Pisciniste' });
  });
});

describe('guard', () => {
  it('accepts the three statuses and a reason, and refuses the rest', () => {
    expect(isTradeRequest(REQUEST)).toBe(true);
    expect(isTradeRequest({ ...REQUEST, status: 'REFUSED', reason: 'Non', decidedAt: 'x' })).toBe(
      true,
    );
    expect(isTradeRequest({ ...REQUEST, status: 'DONE' })).toBe(false);
    expect(isTradeRequest({ ...REQUEST, reason: 3 })).toBe(false);
    expect(isTradeRequest(null)).toBe(false);
  });
});

describe('error messages', () => {
  afterEach(async () => {
    await i18n.changeLanguage('fr');
  });

  it('tells the provider to pick a trade that is already in the list (its own code)', () => {
    expect(sendErrorMessage(apiError('TRADE_ALREADY_LISTED'))).toBe(
      tradeRequestStrings.alreadyInList,
    );
  });

  it('does not read any validation error on the text as "already in the list"', () => {
    expect(sendErrorMessage(apiError('VALIDATION_ERROR', { text: 'x' }))).toBe(
      tradeRequestStrings.textLength,
    );
  });

  it('tells the provider how many requests can wait, in the language of the app', async () => {
    await i18n.changeLanguage('fr');
    const fr = sendErrorMessage(apiError('TOO_MANY_TRADE_REQUESTS'));
    expect(fr).toContain(String(MAX_PENDING_TRADE_REQUESTS));
    expect(fr).toContain('en attente');

    await i18n.changeLanguage('ar');
    const ar = sendErrorMessage(apiError('TOO_MANY_TRADE_REQUESTS'));
    expect(ar).toMatch(/[\u0600-\u06FF]/);
    expect(ar).toContain(String(MAX_PENDING_TRADE_REQUESTS));

    await i18n.changeLanguage('en');
    expect(sendErrorMessage(apiError('TOO_MANY_TRADE_REQUESTS'))).toContain('pending requests');
  });

  it('tells the provider that a request is already waiting', () => {
    expect(sendErrorMessage(apiError('TRADE_REQUEST_EXISTS'))).toBe(
      tradeRequestStrings.alreadyPending,
    );
  });

  it('gives a French message for anything else', () => {
    expect(sendErrorMessage(new Error('boom'))).toBe(loadErrorMessage(new Error('boom')));
    expect(loadErrorMessage(apiError('SERVER_ERROR'))).not.toBe('');
  });
});
