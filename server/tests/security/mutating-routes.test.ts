import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

// The rule of docs/security.md: every handler that changes data (POST, PUT, PATCH, DELETE) starts with
// the login check, and every such route is in the table of docs/security.md. The test reads the source
// of every route.ts, so a route added later (by anyone) can not be left open or undocumented by mistake.

const SERVER = fileURLToPath(new URL('../..', import.meta.url));
const API = join(SERVER, 'app', 'api');
const DOC = join(SERVER, '..', 'docs', 'security.md');

const MUTATING = ['POST', 'PUT', 'PATCH', 'DELETE'];

// The only routes that change data without a token: nobody is logged in yet.
const PUBLIC = new Set(['POST /api/auth/login', 'POST /api/auth/register']);

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return entry.name === 'route.ts' ? [path] : [];
  });
}

function urlOf(file: string): string {
  const folder = relative(SERVER, file).split(sep).slice(0, -1).join('/');
  return `/${folder.replace(/^app\//, '')}`;
}

type Handler = { route: string; code: string; started: boolean; declaredOk: boolean };

// One entry per exported mutating handler. `started` is true when the first statement of the handler
// is the login check; `declaredOk` is false for a handler written in a way that can not be checked.
export function mutatingHandlers(source: string, url: string): Handler[] {
  const code = stripComments(source);
  const found: Handler[] = [];
  for (const method of MUTATING) {
    const route = `${method} ${url}`;
    const declaration = new RegExp(
      `export\\s+async\\s+function\\s+${method}\\s*\\([^)]*\\)[^{]*\\{`,
    );
    const match = declaration.exec(code);
    if (match === null) {
      const other = new RegExp(
        `export\\s+(?:const|let|var|function)\\s+${method}\\b|export\\s*\\{[^}]*\\b${method}\\b`,
      );
      if (other.test(code)) found.push({ route, code, started: false, declaredOk: false });
      continue;
    }
    const body = code.slice(match.index + match[0].length).trimStart();
    const started = /^const\s+auth\s*=\s*await\s+require(?:Role|User)\s*\(\s*request\b/.test(body);
    found.push({ route, code, started, declaredOk: true });
  }
  return found;
}

const handlers = routeFiles(API).flatMap((file) =>
  mutatingHandlers(readFileSync(file, 'utf8'), urlOf(file)),
);

// `[id]` and `[providerId]` are the same thing for the table: a path parameter.
function normalise(route: string): string {
  return route.replace(/\[[^\]]+\]/g, '[id]');
}

const documented = [
  ...readFileSync(DOC, 'utf8').matchAll(/^\|\s*`((?:POST|PUT|PATCH|DELETE) [^`]+)`/gm),
].map((match) => match[1] ?? '');

describe('mutating routes', () => {
  it('finds the routes (the scan itself works)', () => {
    expect(handlers.length).toBeGreaterThanOrEqual(20);
  });

  it('writes every handler as "export async function" so it can be checked', () => {
    expect(handlers.filter((h) => !h.declaredOk).map((h) => h.route)).toEqual([]);
  });

  it('starts every handler with the login check, except login and register', () => {
    const open = handlers
      .filter((h) => h.declaredOk && !PUBLIC.has(h.route) && !h.started)
      .map((h) => h.route);
    expect(open).toEqual([]);
  });

  it('does not check a login in the public routes by mistake: there are only two', () => {
    const publicFound = handlers.filter((h) => PUBLIC.has(h.route)).map((h) => h.route);
    expect(publicFound.sort()).toEqual([...PUBLIC].sort());
  });

  it('lists every route that changes data in docs/security.md', () => {
    const table = new Set(documented.map(normalise));
    const missing = handlers.map((h) => normalise(h.route)).filter((route) => !table.has(route));
    expect(missing).toEqual([]);
  });

  it('does not list a route that does not exist in docs/security.md', () => {
    const real = new Set(handlers.map((h) => normalise(h.route)));
    expect(documented.map(normalise).filter((route) => !real.has(route))).toEqual([]);
  });
});

describe('the scan catches a route that is left open', () => {
  const open = `export async function POST(request: Request) {
    const body = await request.json();
    return Response.json(body);
  }`;
  const guarded = `export async function DELETE(request: Request) {
    // a comment
    const auth = await requireRole(request, 'CLIENT');
    if (auth instanceof Response) return auth;
  }`;

  it('sees a handler without the login check', () => {
    expect(mutatingHandlers(open, '/api/x')[0]?.started).toBe(false);
  });

  it('sees a handler with the login check, even after a comment', () => {
    expect(mutatingHandlers(guarded, '/api/x')[0]?.started).toBe(true);
  });

  it('does not accept a commented-out check, or a handler that is not a function declaration', () => {
    const commented = `export async function PUT(request: Request) {
      // const auth = await requireRole(request, 'CLIENT');
      return Response.json({});
    }`;
    expect(mutatingHandlers(commented, '/api/x')[0]?.started).toBe(false);
    expect(mutatingHandlers('export const PATCH = async () => {};', '/api/x')[0]?.declaredOk).toBe(
      false,
    );
  });
});
