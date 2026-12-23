import { ApiError, api } from '@/lib/api';
import {
  COMMENT_TEXT_MAX,
  POST_PHOTOS_MAX,
  POST_TEXT_MAX,
  commentsPath,
  createPost,
  likePath,
  newPostForm,
  newPostProblem,
  photosLeft,
  portfolioErrorKey,
  postPath,
  postsPath,
  readComments,
  readPost,
  readPosts,
  setLike,
  shortText,
  toggledLike,
  totalLikes,
  viewState,
  withLike,
} from '@/lib/portfolio';

jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api');
  return {
    ...actual,
    api: { post: jest.fn(), delete: jest.fn(), get: jest.fn() },
  };
});

const RAW = {
  id: 'p1',
  text: 'Chauffe-eau remplacé.',
  bookingId: null,
  createdAt: '2026-12-23T10:00:00.000Z',
  provider: { id: 'pr1', name: 'Sami Trabelsi', avatarUrl: null },
  photos: [
    { id: 'f1', url: 'https://x/1.jpg' },
    { id: 'f2', url: 'https://x/2.jpg' },
  ],
  likeCount: 3,
  commentCount: 2,
  likedByMe: false,
};

describe('reading the API', () => {
  it('reads a post', () => {
    expect(readPost(RAW)).toMatchObject({ id: 'p1', likeCount: 3, likedByMe: false });
    expect(readPost(RAW)?.photos).toHaveLength(2);
  });

  it('drops a post that is not well formed or has no photo', () => {
    expect(readPost(null)).toBeNull();
    expect(readPost({ ...RAW, id: 3 })).toBeNull();
    expect(readPost({ ...RAW, photos: [] })).toBeNull();
    expect(readPost({ ...RAW, provider: undefined })).toBeNull();
    expect(readPosts([RAW, { id: 'bad' }, RAW])).toHaveLength(2);
    expect(readPosts('nope')).toEqual([]);
  });

  it('never shows a negative or fractional count', () => {
    expect(readPost({ ...RAW, likeCount: -4, commentCount: 2.7 })).toMatchObject({
      likeCount: 0,
      commentCount: 2,
    });
  });

  it('reads the comments and keeps canDelete only when it is true', () => {
    const comments = readComments([
      {
        id: 'c1',
        text: 'Bravo',
        createdAt: '2026-12-23T10:00:00.000Z',
        author: { id: 'u1', name: 'Nour', avatarUrl: null },
        canDelete: true,
      },
      { id: 'c2', text: 'x', author: { id: 'u2', name: 'A' }, canDelete: 'yes' },
      { id: 'bad' },
    ]);
    expect(comments.map((c) => [c.id, c.canDelete])).toEqual([
      ['c1', true],
      ['c2', false],
    ]);
  });
});

describe('paths', () => {
  it('encode the ids', () => {
    expect(postsPath('a b', 2, 10)).toBe('/api/portfolio/posts?providerId=a%20b&page=2&limit=10');
    expect(postPath('x/y')).toBe('/api/portfolio/posts/x%2Fy');
    expect(likePath('p1')).toBe('/api/portfolio/posts/p1/like');
    expect(commentsPath('p1')).toBe('/api/portfolio/posts/p1/comments?page=1&limit=30');
  });
});

describe('the state of a list screen', () => {
  it('is loading, error, empty or ready', () => {
    expect(viewState(null, false, true)).toBe('loading');
    expect(viewState(null, true, false)).toBe('error');
    expect(viewState(null, true, true)).toBe('error');
    expect(viewState({ items: [] }, false, false)).toBe('empty');
    expect(viewState({ items: [1] }, false, false)).toBe('ready');
    // A failed retry keeps the list that was already there.
    expect(viewState({ items: [1] }, true, false)).toBe('ready');
  });
});

describe('the like', () => {
  const post = readPost(RAW)!;

  it('toggles at once: +1 when liked, -1 when unliked, never below 0', () => {
    const liked = toggledLike(post);
    expect(liked).toMatchObject({ likedByMe: true, likeCount: 4 });
    expect(toggledLike(liked)).toMatchObject({ likedByMe: false, likeCount: 3 });
    expect(toggledLike({ ...post, likedByMe: true, likeCount: 0 }).likeCount).toBe(0);
  });

  it('takes the truth of the server', () => {
    expect(withLike(toggledLike(post), { liked: true, likeCount: 9 })).toMatchObject({
      likedByMe: true,
      likeCount: 9,
    });
  });

  it('sends POST to like and DELETE to unlike, and reads the answer', async () => {
    jest.mocked(api.post).mockResolvedValueOnce({ liked: true, likeCount: 4 });
    jest.mocked(api.delete).mockResolvedValueOnce({ liked: false, likeCount: 3 });

    expect(await setLike('p1', true)).toEqual({ liked: true, likeCount: 4 });
    expect(await setLike('p1', false)).toEqual({ liked: false, likeCount: 3 });
    expect(api.post).toHaveBeenCalledWith('/api/portfolio/posts/p1/like');
    expect(api.delete).toHaveBeenCalledWith('/api/portfolio/posts/p1/like');
  });

  it('adds up the likes of the loaded posts', () => {
    expect(totalLikes(readPosts([RAW, { ...RAW, id: 'p2', likeCount: 5 }]))).toBe(8);
    expect(totalLikes([])).toBe(0);
  });
});

describe('creating a post', () => {
  it('needs a photo and a text', () => {
    expect(newPostProblem('Salle de bain', 0)).toBe('portfolio.new.needPhoto');
    expect(newPostProblem('   ', 2)).toBe('portfolio.new.needText');
    expect(newPostProblem('Salle de bain', 1)).toBeNull();
    expect(POST_PHOTOS_MAX).toBe(6);
    expect(POST_TEXT_MAX).toBe(500);
    expect(COMMENT_TEXT_MAX).toBe(300);
  });

  it('counts the photos that can still be added', () => {
    expect(photosLeft(0)).toBe(6);
    expect(photosLeft(4)).toBe(2);
    expect(photosLeft(9)).toBe(0);
  });

  it('builds a multipart body: text, optional job and one "photo" per picture', () => {
    const form = newPostForm('  Salle de bain  ', ['file:///a.jpg', 'file:///b.jpg'], 'b1');

    expect(form.get('text')).toBe('Salle de bain');
    expect(form.get('bookingId')).toBe('b1');
    expect(form.getAll('photo')).toHaveLength(2);
    expect(newPostForm('x', ['file:///a.jpg'], null).get('bookingId')).toBeNull();
  });

  it('sends it and returns the post', async () => {
    jest.mocked(api.post).mockResolvedValueOnce({ post: RAW });

    const post = await createPost('Salle de bain', ['file:///a.jpg'], null);

    expect(post?.id).toBe('p1');
    expect(api.post).toHaveBeenLastCalledWith('/api/portfolio/posts', expect.any(FormData));
  });
});

describe('error messages', () => {
  it('chooses the key from the code of the error', () => {
    const error = (code: string) => new ApiError({ status: 400, code, message: 'x' });
    expect(portfolioErrorKey(error('RATE_LIMITED'), 'f')).toBe('portfolio.comment.tooMany');
    expect(portfolioErrorKey(error('FILE_TOO_LARGE'), 'f')).toBe('photo.tooLarge');
    expect(portfolioErrorKey(error('UNSUPPORTED_FILE_TYPE'), 'f')).toBe('photo.badType');
    expect(portfolioErrorKey(error('NETWORK_ERROR'), 'f')).toBe('errors.network');
    expect(portfolioErrorKey(error('OTHER'), 'portfolio.new.failed')).toBe('portfolio.new.failed');
    expect(portfolioErrorKey(new Error('boom'), 'fallback')).toBe('fallback');
  });
});

describe('the text of a share', () => {
  it('keeps a short text as it is and cuts a long one at a space', () => {
    expect(shortText('  Salle   de bain ')).toBe('Salle de bain');
    const long = 'mot '.repeat(40);
    const cut = shortText(long, 30);
    expect(cut.length).toBeLessThanOrEqual(31);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut).not.toMatch(/mo…$/);
  });
});
