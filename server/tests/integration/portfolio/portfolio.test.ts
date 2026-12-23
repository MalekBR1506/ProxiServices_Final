import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DELETE as deleteComment } from '@/app/api/portfolio/posts/[id]/comments/[commentId]/route';
import {
  GET as listCommentsRoute,
  POST as addCommentRoute,
} from '@/app/api/portfolio/posts/[id]/comments/route';
import {
  DELETE as unlikeRoute,
  POST as likeRoute,
} from '@/app/api/portfolio/posts/[id]/like/route';
import {
  DELETE as deletePostRoute,
  GET as getPostRoute,
} from '@/app/api/portfolio/posts/[id]/route';
import { GET as listPostsRoute, POST as createPostRoute } from '@/app/api/portfolio/posts/route';
import type { Role } from '@/app/generated/prisma/client';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The portfolio (posts, likes, comments) against the real test database. The photos are written in a
// temporary folder (UPLOADS_DIR), never in server/.uploads.

beforeAll(() => {
  process.env.UPLOADS_DIR = mkdtempSync(path.join(tmpdir(), 'portfolio-test-'));
});
beforeEach(resetDb);
afterAll(disconnectDb);

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 2, 3, 4]);

async function person(role: Role, status: 'APPROVED' | 'PENDING' = 'APPROVED') {
  const { user } = await createUser({ role });
  const token = await signToken({ userId: user.id, role });
  const profile =
    role === 'PROVIDER'
      ? await prisma.providerProfile.create({
          data: {
            userId: user.id,
            bio: 'Plombier.',
            phone: '+21698765432',
            delegation: 'Ben Arous',
            status,
          },
        })
      : null;
  return { user, token, profile };
}

const auth = (token: string | null): Record<string, string> =>
  token ? { Authorization: `Bearer ${token}` } : {};
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const ctx2 = (id: string, commentId: string) => ({ params: Promise.resolve({ id, commentId }) });
const url = 'http://localhost/api/portfolio/posts';

function postForm(fields: { text?: string; bookingId?: string; photos?: Uint8Array[] }) {
  const form = new FormData();
  if (fields.text !== undefined) form.set('text', fields.text);
  if (fields.bookingId !== undefined) form.set('bookingId', fields.bookingId);
  for (const bytes of fields.photos ?? [JPEG]) {
    form.append(
      'photo',
      new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'image/jpeg' }),
      'p.jpg',
    );
  }
  return form;
}

const create = (token: string | null, fields: Parameters<typeof postForm>[0]) =>
  createPostRoute(
    new Request(url, { method: 'POST', headers: auth(token), body: postForm(fields) }),
  );

const json = (token: string | null, method: string, body?: unknown) =>
  new Request(url, {
    method,
    headers: { ...auth(token), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function publishedPost() {
  const owner = await person('PROVIDER');
  const response = await create(owner.token, { text: 'Chauffe-eau remplacé.' });
  const { post } = await response.json();
  return { owner, post: post as { id: string } };
}

describe('POST /api/portfolio/posts', () => {
  it('lets an approved provider publish 1 to 6 photos, in order', async () => {
    const { token } = await person('PROVIDER');

    const response = await create(token, { text: ' Salle de bain ', photos: [JPEG, JPEG, JPEG] });
    const { post } = await response.json();

    expect(response.status).toBe(201);
    expect(post.text).toBe('Salle de bain');
    expect(post.photos).toHaveLength(3);
    expect(post).toMatchObject({ likeCount: 0, commentCount: 0, likedByMe: false });
    expect(await prisma.postPhoto.count()).toBe(3);
  });

  it('refuses 0 photos, 7 photos, a missing or long text, and a file that is not an image', async () => {
    const { token } = await person('PROVIDER');
    const refused = [
      { text: 'ok', photos: [] },
      { text: 'ok', photos: Array(7).fill(JPEG) },
      { photos: [JPEG] },
      { text: 'a'.repeat(501) },
    ];
    for (const fields of refused) {
      const response = await create(token, fields);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    }
    expect((await create(token, { text: 'ok', photos: [GIF] })).status).toBe(415);
    expect(await prisma.portfolioPost.count()).toBe(0);
  });

  it('refuses a client (403), a visitor (401) and a provider who is not approved (403)', async () => {
    const client = await person('CLIENT');
    const pending = await person('PROVIDER', 'PENDING');

    expect((await create(client.token, { text: 'x' })).status).toBe(403);
    expect((await create(null, { text: 'x' })).status).toBe(401);
    expect((await create(pending.token, { text: 'x' })).status).toBe(403);
    expect(await prisma.portfolioPost.count()).toBe(0);
  });

  it('links a COMPLETED booking of the provider, and only that', async () => {
    const owner = await person('PROVIDER');
    const other = await person('PROVIDER');
    const client = await person('CLIENT');
    const booking = (providerId: string, status: 'COMPLETED' | 'PENDING') =>
      prisma.booking.create({
        data: {
          clientId: client.user.id,
          providerId,
          scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
          address: 'Rue de la République, Ben Arous',
          description: 'Fuite chauffe-eau.',
          status,
        },
      });
    const mine = await booking(owner.profile!.id, 'COMPLETED');
    const notFinished = await booking(owner.profile!.id, 'PENDING');
    const theirs = await booking(other.profile!.id, 'COMPLETED');

    const ok = await create(owner.token, { text: 'x', bookingId: mine.id });
    expect(ok.status).toBe(201);
    expect((await ok.json()).post.bookingId).toBe(mine.id);
    for (const id of [notFinished.id, theirs.id, 'nope']) {
      const response = await create(owner.token, { text: 'x', bookingId: id });
      expect(response.status).toBe(400);
      expect((await response.json()).error.fields.bookingId).toBeDefined();
    }
  });
});

describe('GET /api/portfolio/posts and /{id}', () => {
  it('lists the posts of a provider, newest first, paged', async () => {
    const owner = await person('PROVIDER');
    const viewer = await person('CLIENT');
    for (const text of ['one', 'two', 'three']) {
      await create(owner.token, { text });
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const list = (query: string, token: string | null) =>
      listPostsRoute(new Request(`${url}?${query}`, { headers: auth(token) }));

    const first = await (
      await list(`providerId=${owner.profile!.id}&limit=2`, viewer.token)
    ).json();
    const second = await (
      await list(`providerId=${owner.profile!.id}&limit=2&page=2`, viewer.token)
    ).json();

    expect(first.items.map((p: { text: string }) => p.text)).toEqual(['three', 'two']);
    expect(second.items.map((p: { text: string }) => p.text)).toEqual(['one']);
    expect(first.total).toBe(3);
    expect((await list('', viewer.token)).status).toBe(400);
    expect((await list(`providerId=${owner.profile!.id}`, null)).status).toBe(401);
    expect((await list('providerId=unknown', viewer.token)).status).toBe(404);
  });

  it('hides the posts of a provider who is not approved from others, not from the owner', async () => {
    const owner = await person('PROVIDER');
    const { post } = await (await create(owner.token, { text: 'x' })).json();
    await prisma.providerProfile.update({
      where: { id: owner.profile!.id },
      data: { status: 'PENDING' },
    });
    const viewer = await person('CLIENT');
    const get = (token: string) =>
      getPostRoute(new Request(`${url}/${post.id}`, { headers: auth(token) }), ctx(post.id));

    expect((await get(viewer.token)).status).toBe(404);
    expect((await get(owner.token)).status).toBe(200);
  });

  it('answers 404 for an unknown post and 401 without a token', async () => {
    const viewer = await person('CLIENT');
    const { post } = await publishedPost();

    expect(
      (await getPostRoute(new Request(url, { headers: auth(viewer.token) }), ctx('nope'))).status,
    ).toBe(404);
    expect((await getPostRoute(new Request(url), ctx(post.id))).status).toBe(401);
  });
});

describe('DELETE /api/portfolio/posts/{id}', () => {
  it('lets only the owner delete, with its photos, likes and comments', async () => {
    const { owner, post } = await publishedPost();
    const other = await person('PROVIDER');
    const client = await person('CLIENT');
    await likeRoute(json(client.token, 'POST'), ctx(post.id));
    await addCommentRoute(json(client.token, 'POST', { text: 'Bravo' }), ctx(post.id));

    expect((await deletePostRoute(json(other.token, 'DELETE'), ctx(post.id))).status).toBe(403);
    expect((await deletePostRoute(json(client.token, 'DELETE'), ctx(post.id))).status).toBe(403);
    expect((await deletePostRoute(json(null, 'DELETE'), ctx(post.id))).status).toBe(401);
    expect(await prisma.portfolioPost.count()).toBe(1);

    expect((await deletePostRoute(json(owner.token, 'DELETE'), ctx(post.id))).status).toBe(200);
    expect(await prisma.portfolioPost.count()).toBe(0);
    expect(await prisma.postPhoto.count()).toBe(0);
    expect(await prisma.postLike.count()).toBe(0);
    expect(await prisma.postComment.count()).toBe(0);
    expect((await deletePostRoute(json(owner.token, 'DELETE'), ctx(post.id))).status).toBe(404);
  });
});

describe('likes', () => {
  it('one like per user, idempotent, with the counts returned', async () => {
    const { post } = await publishedPost();
    const a = await person('CLIENT');
    const b = await person('PROVIDER');

    const first = await (await likeRoute(json(a.token, 'POST'), ctx(post.id))).json();
    const again = await (await likeRoute(json(a.token, 'POST'), ctx(post.id))).json();
    const second = await (await likeRoute(json(b.token, 'POST'), ctx(post.id))).json();

    expect(first).toEqual({ liked: true, likeCount: 1 });
    expect(again).toEqual({ liked: true, likeCount: 1 });
    expect(second).toEqual({ liked: true, likeCount: 2 });
    expect(await prisma.postLike.count()).toBe(2);

    const seen = await (
      await getPostRoute(new Request(url, { headers: auth(a.token) }), ctx(post.id))
    ).json();
    expect(seen.post).toMatchObject({ likeCount: 2, likedByMe: true });
  });

  it('unlikes, also when there was no like, and survives two likes at the same moment', async () => {
    const { post } = await publishedPost();
    const a = await person('CLIENT');

    const results = await Promise.all([
      likeRoute(json(a.token, 'POST'), ctx(post.id)),
      likeRoute(json(a.token, 'POST'), ctx(post.id)),
      likeRoute(json(a.token, 'POST'), ctx(post.id)),
    ]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await prisma.postLike.count()).toBe(1);

    expect(await (await unlikeRoute(json(a.token, 'DELETE'), ctx(post.id))).json()).toEqual({
      liked: false,
      likeCount: 0,
    });
    expect(await (await unlikeRoute(json(a.token, 'DELETE'), ctx(post.id))).json()).toEqual({
      liked: false,
      likeCount: 0,
    });
  });

  it('401 without a token, 404 for an unknown post', async () => {
    const { post } = await publishedPost();
    const a = await person('CLIENT');

    expect((await likeRoute(json(null, 'POST'), ctx(post.id))).status).toBe(401);
    expect((await likeRoute(json(a.token, 'POST'), ctx('nope'))).status).toBe(404);
    expect((await unlikeRoute(json(a.token, 'DELETE'), ctx('nope'))).status).toBe(404);
  });
});

describe('comments', () => {
  it('adds a comment with the phone numbers and emails masked, and lists it newest first', async () => {
    const { post } = await publishedPost();
    const client = await person('CLIENT');

    const added = await addCommentRoute(
      json(client.token, 'POST', { text: 'Super ! Appelez-moi au 98 765 432 ou a@b.tn' }),
      ctx(post.id),
    );
    const { comment } = await added.json();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await addCommentRoute(json(client.token, 'POST', { text: 'Deuxième' }), ctx(post.id));

    expect(added.status).toBe(201);
    expect(comment.text).toBe('Super ! Appelez-moi au *** ou ***');
    expect(comment.canDelete).toBe(true);
    const stored = await prisma.postComment.findUniqueOrThrow({ where: { id: comment.id } });
    expect(stored.text).toBe('Super ! Appelez-moi au *** ou ***');

    const list = await (
      await listCommentsRoute(new Request(url, { headers: auth(client.token) }), ctx(post.id))
    ).json();
    expect(list.items.map((c: { text: string }) => c.text)).toEqual([
      'Deuxième',
      'Super ! Appelez-moi au *** ou ***',
    ]);
    expect(list.total).toBe(2);
  });

  it('refuses an empty or too long comment, and 401 / 404', async () => {
    const { post } = await publishedPost();
    const client = await person('CLIENT');

    for (const text of ['  ', 'a'.repeat(301)]) {
      expect(
        (await addCommentRoute(json(client.token, 'POST', { text }), ctx(post.id))).status,
      ).toBe(400);
    }
    expect((await addCommentRoute(json(null, 'POST', { text: 'x' }), ctx(post.id))).status).toBe(
      401,
    );
    expect(
      (await addCommentRoute(json(client.token, 'POST', { text: 'x' }), ctx('nope'))).status,
    ).toBe(404);
  });

  it('limits comments to 5 a minute per user (429), other users are not affected', async () => {
    const { post } = await publishedPost();
    const spammer = await person('CLIENT');
    const other = await person('CLIENT');

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push(
        (await addCommentRoute(json(spammer.token, 'POST', { text: `c${i}` }), ctx(post.id)))
          .status,
      );
    }
    const blocked = await addCommentRoute(
      json(spammer.token, 'POST', { text: 'again' }),
      ctx(post.id),
    );

    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
    expect((await blocked.json()).error.code).toBe('RATE_LIMITED');
    expect(blocked.headers.get('Retry-After')).toBe('60');
    expect(
      (await addCommentRoute(json(other.token, 'POST', { text: 'hi' }), ctx(post.id))).status,
    ).toBe(201);
  });

  it('the author removes their own comment, the post owner hides any, others get 403', async () => {
    const { owner, post } = await publishedPost();
    const author = await person('CLIENT');
    const stranger = await person('CLIENT');
    const add = async (token: string) =>
      (await (await addCommentRoute(json(token, 'POST', { text: 'hello' }), ctx(post.id))).json())
        .comment.id as string;
    const remove = (token: string | null, id: string) =>
      deleteComment(json(token, 'DELETE'), ctx2(post.id, id));

    const mine = await add(author.token);
    expect((await remove(stranger.token, mine)).status).toBe(403);
    expect((await remove(null, mine)).status).toBe(401);
    expect((await remove(author.token, mine)).status).toBe(200);
    expect((await remove(author.token, mine)).status).toBe(404);

    const hidden = await add(author.token);
    expect((await remove(owner.token, hidden)).status).toBe(200);
    const row = await prisma.postComment.findUniqueOrThrow({ where: { id: hidden } });
    expect(row.deletedAt).not.toBeNull();

    const list = await (
      await listCommentsRoute(new Request(url, { headers: auth(owner.token) }), ctx(post.id))
    ).json();
    expect(list.items).toHaveLength(0);
    const seen = await (
      await getPostRoute(new Request(url, { headers: auth(owner.token) }), ctx(post.id))
    ).json();
    expect(seen.post.commentCount).toBe(0);
    expect((await remove(owner.token, 'nope')).status).toBe(404);
  });

  it('the owner of the post sees canDelete on every comment, a reader only on their own', async () => {
    const { owner, post } = await publishedPost();
    const a = await person('CLIENT');
    const b = await person('CLIENT');
    await addCommentRoute(json(a.token, 'POST', { text: 'a' }), ctx(post.id));
    await addCommentRoute(json(b.token, 'POST', { text: 'b' }), ctx(post.id));
    const flags = async (token: string) =>
      (
        await (
          await listCommentsRoute(new Request(url, { headers: auth(token) }), ctx(post.id))
        ).json()
      ).items
        .map((c: { text: string; canDelete: boolean }) => `${c.text}:${c.canDelete}`)
        .sort();

    expect(await flags(owner.token)).toEqual(['a:true', 'b:true']);
    expect(await flags(a.token)).toEqual(['a:true', 'b:false']);
  });
});
