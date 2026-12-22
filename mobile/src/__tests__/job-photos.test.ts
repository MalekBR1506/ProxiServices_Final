import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import { ApiError } from '@/lib/api';
import {
  fitInside,
  JOB_PHOTO_SIDE,
  jobPhotoErrorKey,
  jobPhotoForm,
  kindLabelKey,
  MAX_JOB_PHOTOS,
  photosLeft,
  readJobPhotos,
  readPortfolio,
} from '@/lib/job-photos';

// The helpers of the before / after photos of a job (lib/job-photos.ts).

const photo = (over: Record<string, unknown> = {}) => ({
  id: 'p-1',
  url: 'https://example.test/jobs/p-1.jpg',
  kind: 'AFTER',
  isPublic: false,
  createdAt: '2026-12-22T15:00:00.000Z',
  ...over,
});

describe('readJobPhotos', () => {
  it('keeps the well-formed photos', () => {
    expect(readJobPhotos([photo(), photo({ id: 'p-2', kind: 'BEFORE', isPublic: true })])).toEqual([
      photo(),
      photo({ id: 'p-2', kind: 'BEFORE', isPublic: true }),
    ]);
  });

  it('leaves out anything that is not a photo, and gives [] without a list', () => {
    expect(readJobPhotos([null, photo({ kind: 'DURING' }), photo({ url: 3 })])).toEqual([]);
    expect(readJobPhotos(undefined)).toEqual([]);
  });

  it('takes a photo without a clear "isPublic: true" as private', () => {
    expect(readJobPhotos([photo({ isPublic: 'yes' })])[0].isPublic).toBe(false);
  });
});

describe('readPortfolio', () => {
  it('keeps the public photos, without anything else', () => {
    const { isPublic: _public, createdAt: _date, ...rest } = photo({ isPublic: true });
    expect(readPortfolio([photo({ isPublic: true })])).toEqual([rest]);
  });

  it('never shows a photo that says it is private', () => {
    expect(readPortfolio([photo({ isPublic: false })])).toEqual([]);
  });

  it('takes the items of the public page (which have no isPublic) as public', () => {
    const { isPublic: _public, ...item } = photo();
    expect(readPortfolio([item])).toHaveLength(1);
  });

  it('gives [] for no portfolio (an older server): no empty section', () => {
    expect(readPortfolio(undefined)).toEqual([]);
    expect(readPortfolio([])).toEqual([]);
  });
});

describe('how many and how big', () => {
  it('counts the photos left, never below 0', () => {
    expect(photosLeft(0)).toBe(MAX_JOB_PHOTOS);
    expect(photosLeft(2)).toBe(1);
    expect(photosLeft(5)).toBe(0);
  });

  it('makes the longest side at most 1280 px, keeping the shape', () => {
    expect(fitInside({ width: 4000, height: 3000 })).toEqual({
      width: JOB_PHOTO_SIDE,
      height: 960,
    });
    expect(fitInside({ width: 3000, height: 4000 })).toEqual({
      width: 960,
      height: JOB_PHOTO_SIDE,
    });
  });

  it('never makes a small photo bigger', () => {
    expect(fitInside({ width: 800, height: 600 })).toEqual({ width: 800, height: 600 });
  });
});

describe('jobPhotoForm', () => {
  it('sends the file as "photo" and the kind as "kind"', () => {
    const append = jest.spyOn(FormData.prototype, 'append');

    jobPhotoForm('file:///cache/job.jpg', 'BEFORE');

    expect(append).toHaveBeenCalledWith('photo', {
      uri: 'file:///cache/job.jpg',
      name: 'job.jpg',
      type: 'image/jpeg',
    });
    expect(append).toHaveBeenCalledWith('kind', 'BEFORE');
    append.mockRestore();
  });
});

describe('texts', () => {
  const error = (code: string) => new ApiError({ status: 409, code, message: code });

  it('says why a photo was refused', () => {
    expect(jobPhotoErrorKey(error('TOO_MANY_PHOTOS'))).toBe('jobPhotos.tooMany');
    expect(jobPhotoErrorKey(error('PHOTOS_NOT_ALLOWED'))).toBe('jobPhotos.notAllowed');
    expect(jobPhotoErrorKey(error('FILE_TOO_LARGE'))).toBe('photo.tooLarge');
    expect(jobPhotoErrorKey(error('UNSUPPORTED_FILE_TYPE'))).toBe('photo.badType');
    expect(jobPhotoErrorKey(new Error('boom'))).toBe('jobPhotos.failed');
  });

  it('every key used exists in the three languages', () => {
    const keys = [
      kindLabelKey('BEFORE'),
      kindLabelKey('AFTER'),
      'jobPhotos.tooMany',
      'jobPhotos.notAllowed',
      'jobPhotos.failed',
      'photo.tooLarge',
      'photo.badType',
    ];
    for (const dictionary of [fr, ar, en]) {
      for (const key of keys) {
        const text = key
          .split('.')
          .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], dictionary);
        expect(text).toEqual(expect.any(String));
      }
    }
  });
});
