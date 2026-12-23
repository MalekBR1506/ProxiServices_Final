import { api, ApiError } from './api';

// The social portfolio ("Réalisations", M24): posts with photos, likes and comments
// (docs/api-contract.md, "Portfolio posts"). Without React, so the rules are tested in
// __tests__/portfolio.test.ts.

export const POST_PHOTOS_MAX = 6;
export const POST_TEXT_MAX = 500;
export const COMMENT_TEXT_MAX = 300;
// The name of the app in the share texts ("{{app}}"): one place to change when the app is renamed.
export const APP_NAME = 'ProxiService';

export type PostPhoto = Readonly<{ id: string; url: string }>;

export type Post = Readonly<{
  id: string;
  text: string;
  bookingId: string | null;
  createdAt: string;
  provider: Readonly<{ id: string; name: string; avatarUrl: string | null }>;
  photos: readonly PostPhoto[];
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
}>;

export type PostComment = Readonly<{
  id: string;
  text: string;
  createdAt: string;
  author: Readonly<{ id: string; name: string; avatarUrl: string | null }>;
  canDelete: boolean;
}>;

export type Page<T> = Readonly<{ items: readonly T[]; page: number; limit: number; total: number }>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const count = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

// One post of an answer, or null when it is not well formed (a post without id or without photo is
// never shown).
export function readPost(value: unknown): Post | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !isRecord(value.provider)) return null;
  const photos = Array.isArray(value.photos)
    ? value.photos.flatMap((photo: unknown): PostPhoto[] =>
        isRecord(photo) && typeof photo.id === 'string' && typeof photo.url === 'string'
          ? [{ id: photo.id, url: photo.url }]
          : [],
      )
    : [];
  if (photos.length === 0) return null;
  return {
    id: value.id,
    text: text(value.text),
    bookingId: typeof value.bookingId === 'string' ? value.bookingId : null,
    createdAt: text(value.createdAt),
    provider: {
      id: text(value.provider.id),
      name: text(value.provider.name),
      avatarUrl: typeof value.provider.avatarUrl === 'string' ? value.provider.avatarUrl : null,
    },
    photos,
    likeCount: count(value.likeCount),
    commentCount: count(value.commentCount),
    likedByMe: value.likedByMe === true,
  };
}

export function readPosts(value: unknown): Post[] {
  return Array.isArray(value) ? value.flatMap((item) => readPost(item) ?? []) : [];
}

export function readComments(value: unknown): PostComment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown): PostComment[] => {
    if (!isRecord(item) || typeof item.id !== 'string' || !isRecord(item.author)) return [];
    return [
      {
        id: item.id,
        text: text(item.text),
        createdAt: text(item.createdAt),
        author: {
          id: text(item.author.id),
          name: text(item.author.name),
          avatarUrl: typeof item.author.avatarUrl === 'string' ? item.author.avatarUrl : null,
        },
        canDelete: item.canDelete === true,
      },
    ];
  });
}

// ---------- Paths ----------

const enc = encodeURIComponent;
export const postsPath = (providerId: string, page = 1, limit = 30) =>
  `/api/portfolio/posts?providerId=${enc(providerId)}&page=${page}&limit=${limit}`;
export const postPath = (id: string) => `/api/portfolio/posts/${enc(id)}`;
export const likePath = (id: string) => `${postPath(id)}/like`;
export const commentsPath = (id: string, page = 1, limit = 30) =>
  `${postPath(id)}/comments?page=${page}&limit=${limit}`;

// ---------- Screens states ----------

export type ViewState = 'loading' | 'error' | 'empty' | 'ready';

// What a list screen shows, from the state of its request: the skeleton while nothing is loaded, the
// error with "Réessayer" when there is nothing to show, the empty state, or the list.
export function viewState(
  data: Readonly<{ items: readonly unknown[] }> | null,
  error: boolean,
  loading: boolean,
): ViewState {
  if (data === null) return error || !loading ? 'error' : 'loading';
  return data.items.length === 0 ? 'empty' : 'ready';
}

// ---------- Counts of the profile header ----------

export function totalLikes(posts: readonly Post[]): number {
  return posts.reduce((sum, post) => sum + post.likeCount, 0);
}

// ---------- Likes ----------

// The post as it should look right after a tap on the heart, before the server answers.
export function toggledLike(post: Post): Post {
  const likedByMe = !post.likedByMe;
  return { ...post, likedByMe, likeCount: Math.max(0, post.likeCount + (likedByMe ? 1 : -1)) };
}

// The post with the truth of the server (`liked`, `likeCount` of the answer).
export function withLike(
  post: Post,
  answer: Readonly<{ liked: boolean; likeCount: number }>,
): Post {
  return { ...post, likedByMe: answer.liked, likeCount: count(answer.likeCount) };
}

export async function setLike(id: string, liked: boolean) {
  const path = likePath(id);
  const answer = await (liked ? api.post<unknown>(path) : api.delete<unknown>(path));
  const record = isRecord(answer) ? answer : {};
  return { liked: record.liked === true, likeCount: count(record.likeCount) };
}

// ---------- Creating a post ----------

// The picture that is sent: React Native sends a file from its local uri.
export function newPostForm(
  textValue: string,
  uris: readonly string[],
  bookingId: string | null,
): FormData {
  const form = new FormData();
  form.append('text', textValue.trim());
  if (bookingId !== null) form.append('bookingId', bookingId);
  uris.forEach((uri, index) => {
    form.append('photo', { uri, name: `post-${index}.jpg`, type: 'image/jpeg' } as unknown as Blob);
  });
  return form;
}

// Why the "Publier" button is refused, as an i18n key, or null when the post can be sent.
export function newPostProblem(textValue: string, photoCount: number): string | null {
  if (photoCount < 1) return 'portfolio.new.needPhoto';
  if (textValue.trim().length === 0) return 'portfolio.new.needText';
  return null;
}

// How many photos can still be added.
export function photosLeft(count: number): number {
  return Math.max(0, POST_PHOTOS_MAX - count);
}

export async function createPost(
  textValue: string,
  uris: readonly string[],
  bookingId: string | null,
): Promise<Post | null> {
  const answer = await api.post<unknown>(
    '/api/portfolio/posts',
    newPostForm(textValue, uris, bookingId),
  );
  return readPost(isRecord(answer) ? answer.post : null);
}

// The i18n key of the message to show when publishing, commenting or deleting failed.
export function portfolioErrorKey(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'RATE_LIMITED':
        return 'portfolio.comment.tooMany';
      case 'FILE_TOO_LARGE':
        return 'photo.tooLarge';
      case 'UNSUPPORTED_FILE_TYPE':
        return 'photo.badType';
      case 'NETWORK_ERROR':
        return 'errors.network';
    }
  }
  return fallback;
}

// ---------- Sharing ----------

export const profileSharePath = (providerId: string) => `/portfolio/${enc(providerId)}`;
export const postSharePath = (id: string) => `/portfolio/post/${enc(id)}`;

// The first words of the post for the share text: at most `max` characters, cut at a space.
export function shortText(value: string, max = 80): string {
  const clean = value.trim().replaceAll(/\s+/g, ' ');
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
