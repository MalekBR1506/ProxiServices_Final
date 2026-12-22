import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

import { getToken } from '../config.js';
import { BAD_TOKEN_MESSAGE, FORBIDDEN_MESSAGE, NO_TOKEN_MESSAGE } from '../tools/list-bookings.js';
import { connect, fakeApi, textOf } from './fake-api.js';

// A made-up value for the tests only: it is not a real token and is valid nowhere.
const FAKE_TOKEN = 'fake-test-token';

// The shape of docs/api-contract.md, "List my bookings".
const bookings = {
  status: 200,
  body: {
    items: [
      {
        id: 'cm4bk0001',
        status: 'ACCEPTED',
        scheduledAt: '2026-12-08T09:30:00.000Z',
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        createdAt: '2026-12-01T08:43:00.000Z',
        updatedAt: '2026-12-01T08:43:00.000Z',
        acceptedAt: '2026-12-01T09:00:00.000Z',
        startedAt: null,
        completedAt: null,
        client: { id: 'cm4us0001', name: 'Leila Karoui', phone: '+21620000001' },
        provider: {
          id: 'cm4pp0001',
          name: 'Sami Trabelsi',
          phone: '+21620000002',
          ratingAvg: 4.9,
          ratingCount: 32,
        },
        service: {
          id: 'cm4sv0001',
          title: 'Réparation chauffe-eau',
          priceMin: '40.000',
          priceMax: '90.000',
        },
        review: null,
      },
    ],
    page: 1,
    limit: 20,
    total: 1,
  },
};

async function listBookings(
  routes: Parameters<typeof fakeApi>[0],
  token: string | null,
  args: Record<string, unknown> = {},
) {
  const { api, calls } = fakeApi(routes);
  const client = await connect(api, token);
  const result = (await client.callTool({
    name: 'list_bookings',
    arguments: args,
  })) as CallToolResult;
  return { result, calls };
}

describe('list_bookings', () => {
  it('answers a short message, without calling the API, when there is no token', async () => {
    const { result, calls } = await listBookings({ '/api/bookings': bookings }, null);

    assert.equal(result.isError, true);
    assert.equal(textOf(result), NO_TOKEN_MESSAGE);
    assert.equal(calls.length, 0);
  });

  it('sends the token as a Bearer header with a GET, and the status filter', async () => {
    const { result, calls } = await listBookings({ '/api/bookings': bookings }, FAKE_TOKEN, {
      status: 'ACCEPTED',
      page: 2,
    });

    assert.equal(result.isError, undefined);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.method, 'GET');
    assert.equal(calls[0]?.headers.Authorization, `Bearer ${FAKE_TOKEN}`);
    assert.equal(calls[0]?.url.searchParams.get('status'), 'ACCEPTED');
    assert.equal(calls[0]?.url.searchParams.get('page'), '2');
    // The token only travels in the header, never in the URL.
    assert.equal(calls[0]?.url.toString().includes(FAKE_TOKEN), false);
  });

  it('answers short bookings: no phone, no address, no description, no token', async () => {
    const { result } = await listBookings({ '/api/bookings': bookings }, FAKE_TOKEN);
    const text = textOf(result);

    assert.deepEqual(JSON.parse(text), {
      status: 'ALL',
      page: 1,
      limit: 20,
      total: 1,
      bookings: [
        {
          id: 'cm4bk0001',
          status: 'ACCEPTED',
          scheduledAt: '2026-12-08T09:30:00.000Z',
          service: 'Réparation chauffe-eau',
          client: 'Leila Karoui',
          provider: 'Sami Trabelsi',
          reviewed: false,
        },
      ],
    });
    for (const hidden of ['+216', 'Rue de la République', 'chauffe-eau. Vanne', FAKE_TOKEN]) {
      assert.equal(text.includes(hidden), false, hidden);
    }
  });

  it('refuses a status that is not one of the six, before calling the API', async () => {
    const { result, calls } = await listBookings({ '/api/bookings': bookings }, FAKE_TOKEN, {
      status: 'DONE',
    });

    assert.equal(result.isError, true);
    assert.equal(calls.length, 0);
  });

  it('answers a short message for an invalid or expired token, without showing it', async () => {
    const { result } = await listBookings(
      {
        '/api/bookings': {
          status: 401,
          body: { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } },
        },
      },
      FAKE_TOKEN,
    );

    assert.equal(result.isError, true);
    assert.equal(textOf(result), BAD_TOKEN_MESSAGE);
    assert.equal(textOf(result).includes(FAKE_TOKEN), false);
  });

  it('answers a short message for an admin token', async () => {
    const { result } = await listBookings(
      {
        '/api/bookings': {
          status: 403,
          body: { error: { code: 'FORBIDDEN', message: 'Forbidden.' } },
        },
      },
      FAKE_TOKEN,
    );

    assert.equal(result.isError, true);
    assert.equal(textOf(result), FORBIDDEN_MESSAGE);
  });

  it('answers a clear message when the API is down', async () => {
    const { result } = await listBookings({ '/api/bookings': 'network-error' }, FAKE_TOKEN);

    assert.equal(result.isError, true);
    assert.match(textOf(result), /Could not reach the ProxiService API/);
  });
});

describe('the server', () => {
  it('has exactly the three read-only tools', async () => {
    const client = await connect(fakeApi({}).api);

    const { tools } = await client.listTools();

    assert.deepEqual(tools.map((tool) => tool.name).sort(), [
      'get_provider',
      'list_bookings',
      'search_providers',
    ]);
    for (const tool of tools) {
      assert.equal(tool.annotations?.readOnlyHint, true, tool.name);
      assert.equal(tool.annotations?.destructiveHint, false, tool.name);
    }
  });
});

describe('getToken', () => {
  it('reads PROXISERVICE_TOKEN, or null when it is missing or empty', () => {
    assert.equal(getToken({ PROXISERVICE_TOKEN: ` ${FAKE_TOKEN} ` }), FAKE_TOKEN);
    assert.equal(getToken({ PROXISERVICE_TOKEN: '  ' }), null);
    assert.equal(getToken({}), null);
  });
});
