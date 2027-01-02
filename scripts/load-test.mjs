#!/usr/bin/env node
// A small load test for the API. Plain Node (fetch), no package. Virtual users call, in a loop with a
// short pause like a person would: the search (without and with a position), the page of a provider,
// the login, and the chatbot (the keyword fallback: start the server with LLM_API_KEY and GROQ_API_KEY
// empty, so no real model is called and no key is used).
//
//   node scripts/load-test.mjs --base http://localhost:3000 --users 50 --duration 30
//
// Options:
//   --base      URL of the server (default http://localhost:3000). Only localhost is accepted unless
//               --allow-remote is given: the load accounts must never be used on a real server.
//   --users     number of users at the same time (default 10)
//   --duration  seconds of measure (default 30)
//   --warmup    seconds before the measure starts, not counted (default 3)
//   --think     average pause of a user between two calls, in ms (default 250)
//   --timeout   a call that lasts longer than this many ms is an error (default 10000)
//   --json      print the result as JSON too
//
// The accounts come from `npm run seed:load-test` in server/ (the test database only):
// load-client-0001@load.test ... , password Load1234. Prints, for each route: calls, average time, p95,
// p99 and the errors. An error is a network failure, a timeout or a 5xx. A 429 is counted apart
// ("limited"): it is the rate limit working, not a failure.
import { pathToFileURL } from 'node:url';

export const CLIENT_EMAIL = (n) => `load-client-${String(n).padStart(4, '0')}@load.test`;
export const PASSWORD = 'Load1234';
const CLIENTS = 300;

export function parseArgs(argv) {
  const options = {
    base: 'http://localhost:3000',
    users: 10,
    duration: 30,
    warmup: 3,
    think: 250,
    timeout: 10000,
    json: false,
    allowRemote: false,
  };
  const numbers = new Set(['users', 'duration', 'warmup', 'think', 'timeout']);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--allow-remote') options.allowRemote = true;
    else if (arg.startsWith('--') && (arg.slice(2) === 'base' || numbers.has(arg.slice(2)))) {
      const name = arg.slice(2);
      const value = argv[(i += 1)];
      if (value === undefined) throw new Error(`${arg} needs a value`);
      if (numbers.has(name)) {
        const number = Number(value);
        if (!Number.isFinite(number) || number < 0) throw new Error(`${arg} must be a number`);
        options[name] = number;
      } else options.base = value.replace(/\/+$/, '');
    } else throw new Error(`Unknown option ${arg}`);
  }
  if (options.users < 1 || !Number.isInteger(options.users))
    throw new Error('--users must be a whole number of 1 or more');
  if (options.duration <= 0) throw new Error('--duration must be more than 0');
  const host = new URL(options.base).hostname;
  if (!options.allowRemote && !['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
    throw new Error(
      `Refusing to load ${host}: only localhost is accepted (use --allow-remote to override).`,
    );
  }
  return options;
}

// The value under which `p` percent of the (sorted) numbers are, nearest-rank method.
export function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

export function summarize(samples) {
  const times = samples
    .filter((s) => !s.error && !s.limited)
    .map((s) => s.ms)
    .sort((a, b) => a - b);
  const sum = times.reduce((total, ms) => total + ms, 0);
  return {
    calls: samples.length,
    avg: times.length ? sum / times.length : 0,
    p95: percentile(times, 95),
    p99: percentile(times, 99),
    errors: samples.filter((s) => s.error).length,
    limited: samples.filter((s) => s.limited).length,
  };
}

const MESSAGES = [
  "J'ai une fuite sous mon évier",
  'My AC is not cooling anymore',
  'Il me faut un électricien pour une prise',
  'نحب صباغ للبيوت',
  'n7eb plombier ysal7li el robinet',
  'Bonjour',
  'Je cherche un déménageur pour samedi',
];
const CATEGORIES = ['plumbing', 'electricity', 'ac-repair', 'carpentry', 'painting', 'cleaning'];
const rand = (n) => Math.floor(Math.random() * n);
const pick = (list) => list[rand(list.length)];
// A point around Tunis, within about 10 km.
const point = () => ({
  lat: (36.8 + (Math.random() - 0.5) * 0.2).toFixed(5),
  lng: (10.18 + (Math.random() - 0.5) * 0.2).toFixed(5),
});

async function call(base, timeout, route, path, init) {
  const started = performance.now();
  try {
    const response = await fetch(base + path, { ...init, signal: AbortSignal.timeout(timeout) });
    const body = await response.text();
    const ms = performance.now() - started;
    return {
      route,
      ms,
      status: response.status,
      body,
      error: response.status >= 500,
      limited: response.status === 429,
    };
  } catch {
    return {
      route,
      ms: performance.now() - started,
      status: 0,
      body: '',
      error: true,
      limited: false,
    };
  }
}

const json = (body, token) => ({
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  },
  body: JSON.stringify(body),
});

// Not measured: the tokens used by the chat, the ids of providers to open.
async function prepare(options) {
  const { base, timeout, users } = options;
  const wanted = Math.min(CLIENTS, Math.max(50, users * 2));
  const tokens = [];
  for (let n = 1; n <= wanted; n += 1) {
    const r = await call(
      base,
      timeout,
      'setup',
      '/api/auth/login',
      json({ email: CLIENT_EMAIL(n), password: PASSWORD }),
    );
    if (r.status === 200) tokens.push(JSON.parse(r.body).token);
  }
  if (tokens.length === 0) {
    throw new Error(
      'No login worked. Is the server up, and did you run `npm run seed:load-test` in server/?',
    );
  }
  const ids = [];
  for (let page = 1; page <= 3; page += 1) {
    const r = await call(base, timeout, 'setup', `/api/providers?page=${page}`, {});
    if (r.status !== 200) continue;
    const parsed = JSON.parse(r.body);
    const list = Array.isArray(parsed)
      ? parsed
      : (parsed.providers ?? parsed.items ?? parsed.results ?? []);
    for (const item of list) if (item.id) ids.push(item.id);
  }
  if (ids.length === 0)
    throw new Error('The search returned no provider: the database has no data.');
  return { tokens, ids };
}

const ROUTES = [
  { name: 'search', weight: 30, run: (c) => ['/api/providers?category=' + pick(CATEGORIES), {}] },
  {
    name: 'search (position)',
    weight: 25,
    run: () => {
      const p = point();
      return [`/api/providers?lat=${p.lat}&lng=${p.lng}&radius=10&sort=distance`, {}];
    },
  },
  { name: 'provider page', weight: 20, run: (c) => [`/api/providers/${pick(c.ids)}`, {}] },
  {
    name: 'login',
    weight: 10,
    run: () => [
      '/api/auth/login',
      json({ email: CLIENT_EMAIL(1 + rand(CLIENTS)), password: PASSWORD }),
    ],
  },
  {
    name: 'chatbot',
    weight: 15,
    run: (c) => ['/api/chat', json({ message: pick(MESSAGES) }, pick(c.tokens))],
  },
];

function chooseRoute() {
  const total = ROUTES.reduce((sum, route) => sum + route.weight, 0);
  let roll = Math.random() * total;
  for (const route of ROUTES) {
    roll -= route.weight;
    if (roll < 0) return route;
  }
  return ROUTES[0];
}

export async function runLoad(options) {
  const context = await prepare(options);
  const samples = [];
  const warmEnd = Date.now() + options.warmup * 1000;
  const end = warmEnd + options.duration * 1000;
  const user = async () => {
    while (Date.now() < end) {
      const route = chooseRoute();
      const [path, init] = route.run(context);
      const result = await call(options.base, options.timeout, route.name, path, init);
      if (Date.now() >= warmEnd) samples.push(result);
      if (options.think > 0)
        await new Promise((resolve) => setTimeout(resolve, options.think * (0.5 + Math.random())));
    }
  };
  await Promise.all(Array.from({ length: options.users }, user));
  return samples;
}

export function report(samples, options) {
  const rows = ROUTES.map((route) => ({
    route: route.name,
    ...summarize(samples.filter((s) => s.route === route.name)),
  }));
  const all = { route: 'all', ...summarize(samples) };
  const ms = (n) => `${n.toFixed(0)} ms`;
  const lines = [
    `| Route | Calls | Average | p95 | p99 | Errors | Limited (429) |`,
    `| --- | ---: | ---: | ---: | ---: | ---: | ---: |`,
    ...[...rows, all].map(
      (r) =>
        `| ${r.route} | ${r.calls} | ${ms(r.avg)} | ${ms(r.p95)} | ${ms(r.p99)} | ${r.errors} | ${r.limited} |`,
    ),
  ];
  const perSecond = samples.length / options.duration;
  return { table: lines.join('\n'), rows: [...rows, all], perSecond };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  console.log(
    `Load test: ${options.users} users, ${options.duration} s (+${options.warmup} s warm-up), ${options.base}`,
  );
  const samples = await runLoad(options);
  const result = report(samples, options);
  console.log(`\n${result.table}\n\n${result.perSecond.toFixed(1)} calls per second.`);
  if (options.json)
    console.log(
      JSON.stringify({ options, perSecond: result.perSecond, rows: result.rows }, null, 2),
    );
  return result.rows.at(-1).errors > 0 ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(error.message);
      process.exit(2);
    },
  );
}
