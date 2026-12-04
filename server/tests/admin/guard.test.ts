import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

// The rule for every route in server/app/api/admin/ (docs/api-contract.md, "Admin"): the handler
// starts with the admin guard, before it reads the body, the database or anything else:
//
//   export async function GET(request: Request) {
//     const auth = await requireRole(request, 'ADMIN');
//     if (auth instanceof Response) return auth;
//     ...
//   }
//
// There is no middleware: the guard is written in each route. This test reads the source of every
// route.ts in that folder and fails when one does not start like that, so a route added later (by
// anyone: M15 steps 4 and 5, the reports of I18) can not be left open by mistake.

const HANDLERS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'HEAD', 'OPTIONS'];

// Comments are removed first, so a commented-out guard does not count and a comment before the guard
// does not matter. (Good enough for a route file: it does not try to parse strings.)
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

// The problems of one route file: an empty list when every handler starts with the admin guard.
export function checkAdminRoute(source: string): string[] {
  const code = stripComments(source);
  const problems: string[] = [];
  let handlerCount = 0;

  for (const name of HANDLERS) {
    // Handlers written in another way can not be checked, so they are refused.
    if (new RegExp(`export\\s+(?:const|let|var)\\s+${name}\\b`).test(code)) {
      problems.push(`${name}: write it as "export async function ${name}(request: Request)"`);
      handlerCount += 1;
      continue;
    }
    if (new RegExp(`export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`).test(code)) {
      problems.push(`${name}: do not re-export a handler, write it in this file`);
      handlerCount += 1;
      continue;
    }
    if (new RegExp(`export\\s+function\\s+${name}\\b`).test(code)) {
      problems.push(`${name}: must be async, to await the guard`);
      handlerCount += 1;
      continue;
    }

    const declaration = new RegExp(
      `export\\s+async\\s+function\\s+${name}\\s*\\(\\s*(\\w+)\\s*(?::[^,)]*)?(?:,[^)]*)?\\)\\s*(?::[^{]*)?\\{`,
    ).exec(code);
    if (!declaration) continue;
    handlerCount += 1;

    const requestName = declaration[1];
    const body = code.slice(declaration.index + declaration[0].length);
    const guard = new RegExp(
      `^\\s*const\\s+auth\\s*=\\s*await\\s+requireRole\\(\\s*${requestName}\\s*,\\s*['"]ADMIN['"]\\s*\\)\\s*;` +
        `\\s*if\\s*\\(\\s*auth\\s+instanceof\\s+Response\\s*\\)\\s*(?:\\{\\s*)?return\\s+auth\\s*;?`,
    );
    if (!guard.test(body)) {
      problems.push(
        `${name}: the first two statements must be "const auth = await requireRole(${requestName}, 'ADMIN');" and "if (auth instanceof Response) return auth;"`,
      );
    }
  }

  if (handlerCount === 0) {
    problems.push('no handler found: a route file must export GET, POST, PATCH, PUT or DELETE');
  }
  return problems;
}

// Every route.ts under `folder`, with the problems of each one.
export function checkAdminFolder(folder: string): Record<string, string[]> {
  if (!existsSync(folder)) return {};
  const result: Record<string, string[]> = {};
  const entries = readdirSync(folder, { recursive: true, encoding: 'utf8' });
  for (const entry of entries) {
    const normalized = entry.replaceAll('\\', '/');
    if (normalized !== 'route.ts' && !normalized.endsWith('/route.ts')) continue;
    const problems = checkAdminRoute(readFileSync(join(folder, entry), 'utf8'));
    if (problems.length > 0) result[normalized] = problems;
  }
  return result;
}

const GOOD = `
import { requireRole } from '@/lib/auth';

export async function GET(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;
  return Response.json({ ok: true });
}
`;

describe('checkAdminRoute: what a guarded admin route looks like', () => {
  it('accepts the guard as the first two statements', () => {
    expect(checkAdminRoute(GOOD)).toEqual([]);
  });

  it('accepts braces around the return, double quotes, another name for the request, a type for the result', () => {
    const source = `
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const auth = await requireRole(req, "ADMIN");
  if (auth instanceof Response) {
    return auth;
  }
  return Response.json({});
}`;

    expect(checkAdminRoute(source)).toEqual([]);
  });

  it('accepts comments before the guard, and handlers that are all guarded', () => {
    const source = `
export async function GET(request: Request) {
  // Only an admin.
  /* the role is read from the database */
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;
  return Response.json({});
}

export async function DELETE(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;
  return new Response(null, { status: 204 });
}`;

    expect(checkAdminRoute(source)).toEqual([]);
  });
});

describe('checkAdminRoute: what it refuses', () => {
  it.each([
    [
      'a route with no guard at all',
      `export async function GET(request: Request) {\n  return Response.json({ secret: 1 });\n}`,
    ],
    ['a guard for another role', GOOD.replace("'ADMIN'", "'PROVIDER'")],
    ['a guard that also lets another role in', GOOD.replace("'ADMIN')", "'ADMIN', 'PROVIDER')")],
    [
      'requireUser instead of requireRole (any logged-in user would pass)',
      GOOD.replace("requireRole(request, 'ADMIN')", 'requireUser(request)'),
    ],
    [
      'a guard whose answer is not returned',
      GOOD.replace('if (auth instanceof Response) return auth;', ''),
    ],
    [
      'a guard that is checked but not returned',
      GOOD.replace('return auth;', 'console.log(auth);'),
    ],
    [
      'the body read before the guard',
      GOOD.replace('  const auth', '  const body = await request.json();\n  const auth'),
    ],
    [
      'the database read before the guard',
      GOOD.replace('  const auth', '  const users = await prisma.user.findMany();\n  const auth'),
    ],
    [
      'the guard called with another request',
      GOOD.replace(
        "requireRole(request, 'ADMIN')",
        "requireRole(new Request('http://x'), 'ADMIN')",
      ),
    ],
    [
      'a guard that is commented out',
      GOOD.replace(
        "  const auth = await requireRole(request, 'ADMIN');\n  if (auth instanceof Response) return auth;",
        "  // const auth = await requireRole(request, 'ADMIN');\n  // if (auth instanceof Response) return auth;",
      ),
    ],
    [
      'a handler that is not async',
      GOOD.replace('export async function GET', 'export function GET'),
    ],
    [
      'a handler written as a constant',
      `export const GET = async (request: Request) => {\n  const auth = await requireRole(request, 'ADMIN');\n  if (auth instanceof Response) return auth;\n  return Response.json({});\n};`,
    ],
    [
      'a handler that is re-exported from another file',
      `import { GET as handler } from './other';\nexport { handler as GET };`,
    ],
    ['a file with no handler', `export const dynamic = 'force-dynamic';`],
    [
      'one guarded handler and one that is not',
      `${GOOD}\nexport async function POST(request: Request) {\n  const body = await request.json();\n  return Response.json(body);\n}`,
    ],
  ])('refuses %s', (_label, source) => {
    expect(checkAdminRoute(source).length).toBeGreaterThan(0);
  });

  it('says which handler is wrong', () => {
    const source = `${GOOD}\nexport async function POST(request: Request) {\n  return Response.json({});\n}`;

    const problems = checkAdminRoute(source);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^POST:/);
  });
});

describe('checkAdminFolder: the files it looks at', () => {
  const root = mkdtempSync(join(tmpdir(), 'admin-routes-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  function write(path: string, content: string) {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, content);
  }

  it('finds route.ts files at any depth, and ignores other files', () => {
    write('stats/route.ts', GOOD);
    write('providers/route.ts', GOOD);
    write(
      'providers/[id]/route.ts',
      `export async function PATCH(request: Request) {\n  return Response.json({});\n}`,
    );
    write('helpers.ts', 'export const nothing = 1;'); // not a route: not checked

    const result = checkAdminFolder(root);

    expect(Object.keys(result)).toEqual(['providers/[id]/route.ts']);
    expect(result['providers/[id]/route.ts'][0]).toMatch(/^PATCH:/);
  });

  it('gives an empty result for a folder that does not exist (no admin route yet)', () => {
    expect(checkAdminFolder(join(root, 'does-not-exist'))).toEqual({});
  });
});

describe('the real routes of app/api/admin/', () => {
  const folder = new URL('../../app/api/admin/', import.meta.url);

  it('every handler starts with requireRole(request, "ADMIN") and returns its answer', () => {
    const problems = checkAdminFolder(fileURLToPath(folder));

    expect(problems).toEqual({});
  });
});
