import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

import { findCategory, normalize } from '../tools/search-providers.js';
import { connect, fakeApi, textOf } from './fake-api.js';

const categories = {
  status: 200,
  body: {
    items: [
      { slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing', icon: 'water' },
      {
        slug: 'electricity',
        nameFr: 'Électricité',
        nameAr: 'كهرباء',
        nameEn: 'Electricity',
        icon: 'flash',
      },
    ],
  },
};

const providers = {
  status: 200,
  body: {
    items: [
      {
        id: 'cm4pp0001',
        name: 'Sami Trabelsi',
        bio: 'Plombier depuis 10 ans.',
        delegation: 'Ben Arous',
        latitude: 36.7517,
        longitude: 10.2245,
        ratingAvg: 4.67,
        ratingCount: 3,
        categories: [
          { slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing' },
        ],
        services: [
          {
            id: 'cm4sv0001',
            title: 'Réparation de fuite',
            priceMin: 40,
            priceMax: 80,
            durationMin: 60,
          },
        ],
      },
    ],
    page: 1,
    total: 1,
    hasMore: false,
  },
};

async function search(routes: Parameters<typeof fakeApi>[0], args: Record<string, unknown>) {
  const { api, calls } = fakeApi(routes);
  const client = await connect(api);
  const result = (await client.callTool({
    name: 'search_providers',
    arguments: args,
  })) as CallToolResult;
  return { result, calls };
}

describe('search_providers', () => {
  it('is listed as a read-only tool', async () => {
    const client = await connect(fakeApi({}).api);

    const { tools } = await client.listTools();
    const tool = tools.find((item) => item.name === 'search_providers');

    assert.equal(tool?.annotations?.readOnlyHint, true);
    assert.equal(tool?.annotations?.destructiveHint, false);
  });

  it('finds plumbers near Ben Arous with the real route parameters', async () => {
    const { result, calls } = await search(
      { '/api/categories': categories, '/api/providers': providers },
      { category: 'plumbing', near: 'Ben Arous' },
    );

    assert.equal(result.isError, undefined);
    const request = calls.find((call) => call.url.pathname === '/api/providers');
    assert.equal(request?.url.searchParams.get('category'), 'plumbing');
    assert.equal(request?.url.searchParams.get('delegation'), 'Ben Arous');
    assert.deepEqual([...(request?.url.searchParams.keys() ?? [])].sort(), [
      'category',
      'delegation',
    ]);
    assert.ok(calls.every((call) => call.method === 'GET'));
    assert.ok(calls.every((call) => call.headers.Authorization === undefined));

    assert.deepEqual(JSON.parse(textOf(result)), {
      filters: { category: 'plumbing', delegation: 'Ben Arous' },
      page: 1,
      total: 1,
      hasMore: false,
      providers: [
        {
          id: 'cm4pp0001',
          name: 'Sami Trabelsi',
          delegation: 'Ben Arous',
          ratingAvg: 4.67,
          ratingCount: 3,
          categories: ['plumbing'],
          services: [{ title: 'Réparation de fuite', priceMin: 40, priceMax: 80 }],
        },
      ],
    });
  });

  it('accepts the French or English name of a trade', async () => {
    const { calls } = await search(
      { '/api/categories': categories, '/api/providers': providers },
      { category: 'electricite' },
    );

    const request = calls.find((call) => call.url.pathname === '/api/providers');
    assert.equal(request?.url.searchParams.get('category'), 'electricity');
    assert.equal(request?.url.searchParams.has('delegation'), false);
  });

  it('answers the known categories for an unknown trade, without searching', async () => {
    const { result, calls } = await search(
      { '/api/categories': categories, '/api/providers': providers },
      { category: 'astronaut' },
    );

    assert.equal(result.isError, true);
    assert.equal(
      textOf(result),
      'Unknown category "astronaut". Known categories: plumbing, electricity.',
    );
    assert.equal(calls.filter((call) => call.url.pathname === '/api/providers').length, 0);
  });

  it('sends the page and keeps the distance when the API gives one', async () => {
    const item = { ...providers.body.items[0], distanceKm: 2.4 };
    const { result, calls } = await search(
      { '/api/providers': { status: 200, body: { ...providers.body, items: [item], page: 2 } } },
      { near: 'Radès', page: 2 },
    );

    assert.equal(calls[0]?.url.searchParams.get('page'), '2');
    assert.equal(JSON.parse(textOf(result)).providers[0].distanceKm, 2.4);
  });

  it('passes on the error message of the API', async () => {
    const { result } = await search(
      {
        '/api/providers': {
          status: 400,
          body: { error: { code: 'VALIDATION_ERROR', message: 'Invalid query.' } },
        },
      },
      { near: 'x' },
    );

    assert.equal(result.isError, true);
    assert.equal(textOf(result), 'Invalid query.');
  });

  it('answers a clear message when the API is down', async () => {
    const { result } = await search({ '/api/providers': 'network-error' }, {});

    assert.equal(result.isError, true);
    assert.match(textOf(result), /Could not reach the ProxiService API at http:\/\/api\.test/);
  });

  it('refuses a wrong argument before calling the API', async () => {
    const { result, calls } = await search({}, { page: 0 });

    assert.equal(result.isError, true);
    assert.equal(calls.length, 0);
  });
});

describe('category names', () => {
  it('ignores case, accents and spaces', () => {
    assert.equal(normalize('  Électricité '), 'electricite');
    assert.equal(findCategory(categories.body.items, 'PLOMBERIE'), 'plumbing');
    assert.equal(findCategory(categories.body.items, 'سباكة'), 'plumbing');
    assert.equal(findCategory(categories.body.items, 'roofing'), null);
  });
});
