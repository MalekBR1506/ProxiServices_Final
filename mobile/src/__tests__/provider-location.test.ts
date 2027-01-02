import {
  coordinatesOf,
  formatCoordinates,
  fromParams,
  GREATER_TUNIS,
  isValidCoordinates,
  locateFailureMessage,
  locateMe,
  locationStrings,
  regionFor,
  roundCoordinates,
  startingPoint,
  toParams,
  type LocationApi,
} from '@/components/provider/location';
import {
  buildUpdateBody,
  describeUpdateFailure,
  validateEdit,
  valuesFromProfile,
} from '@/components/provider/profile-edit';
import type { ProviderProfile } from '@/components/provider/profile';
import { ApiError } from '@/lib/api';
import { delegationCentre } from '@/lib/delegations';

// The logic of the location picker: validation, where the map starts, the body of the save and
// "Ma position" (granted, refused, blocked, failure).

describe('isValidCoordinates', () => {
  it('accepts points inside the limits, borders included', () => {
    expect(isValidCoordinates({ latitude: 36.8, longitude: 10.18 })).toBe(true);
    expect(isValidCoordinates({ latitude: -90, longitude: -180 })).toBe(true);
    expect(isValidCoordinates({ latitude: 90, longitude: 180 })).toBe(true);
  });

  it('refuses points outside the limits', () => {
    expect(isValidCoordinates({ latitude: 90.1, longitude: 0 })).toBe(false);
    expect(isValidCoordinates({ latitude: -90.1, longitude: 0 })).toBe(false);
    expect(isValidCoordinates({ latitude: 0, longitude: 180.1 })).toBe(false);
    expect(isValidCoordinates({ latitude: 0, longitude: -180.1 })).toBe(false);
  });

  it('refuses anything that is not two finite numbers', () => {
    expect(isValidCoordinates(null)).toBe(false);
    expect(isValidCoordinates({ latitude: 1 })).toBe(false);
    expect(isValidCoordinates({ latitude: '36', longitude: '10' })).toBe(false);
    expect(isValidCoordinates({ latitude: Number.NaN, longitude: 10 })).toBe(false);
    expect(isValidCoordinates({ latitude: Infinity, longitude: 10 })).toBe(false);
  });
});

describe('points', () => {
  it('rounds to 6 digits', () => {
    expect(roundCoordinates({ latitude: 36.800212345, longitude: 10.185849999 })).toEqual({
      latitude: 36.800212,
      longitude: 10.18585,
    });
  });

  it('takes the saved point of a profile only when both are there', () => {
    expect(coordinatesOf({ latitude: 36.8, longitude: 10.1 })).toEqual({
      latitude: 36.8,
      longitude: 10.1,
    });
    expect(coordinatesOf({ latitude: 36.8, longitude: null })).toBeNull();
    expect(coordinatesOf({ latitude: null, longitude: null })).toBeNull();
    expect(coordinatesOf({})).toBeNull();
  });

  it('writes the point for the text under the button', () => {
    expect(formatCoordinates({ latitude: 36.8002, longitude: 10.1858 })).toBe('36.80020, 10.18580');
  });

  it('goes through the route params and back', () => {
    const point = { latitude: 36.8002, longitude: 10.1858 };
    const { lat, lng } = toParams(point);
    expect(fromParams(lat, lng)).toEqual(point);
  });

  it('reads no point from missing, empty or wrong params', () => {
    expect(fromParams(undefined, undefined)).toBeNull();
    expect(fromParams('', '')).toBeNull();
    expect(fromParams('abc', '10')).toBeNull();
    expect(fromParams('95', '10')).toBeNull();
    expect(fromParams(['36'], '10')).toBeNull();
  });
});

describe('where the map starts', () => {
  const point = { latitude: 36.9, longitude: 10.2 };

  it('starts at the chosen or saved point, close', () => {
    expect(startingPoint(point, 'La Marsa')).toEqual({ centre: point, zoomed: true });
  });

  it('else at the centre of the delegation, wide', () => {
    const start = startingPoint(null, 'La Marsa');
    expect(start.centre).toEqual(delegationCentre('La Marsa'));
    expect(start.zoomed).toBe(false);
  });

  it('else on Greater Tunis', () => {
    expect(startingPoint(null, null)).toEqual({ centre: GREATER_TUNIS, zoomed: false });
    expect(startingPoint(null, 'Sfax')).toEqual({ centre: GREATER_TUNIS, zoomed: false });
  });

  it('zooms closer on a point than on a delegation', () => {
    const close = regionFor({ centre: point, zoomed: true });
    const wide = regionFor({ centre: point, zoomed: false });
    expect(close.latitudeDelta).toBeLessThan(wide.latitudeDelta);
    expect(close.latitude).toBe(point.latitude);
  });
});

describe('locateMe', () => {
  const position = { coords: { latitude: 36.800212345, longitude: 10.1858 } };

  function fake(permission: { granted: boolean; canAskAgain: boolean }): {
    api: LocationApi;
    read: jest.Mock;
  } {
    const read = jest.fn().mockResolvedValue(position);
    return {
      read,
      api: {
        requestForegroundPermissionsAsync: jest.fn().mockResolvedValue(permission),
        getCurrentPositionAsync: read,
      },
    };
  }

  it('gives the rounded position when the permission is granted', async () => {
    const { api } = fake({ granted: true, canAskAgain: true });
    await expect(locateMe(api)).resolves.toEqual({
      ok: true,
      point: { latitude: 36.800212, longitude: 10.1858 },
    });
  });

  // Lets the background refinement finish (real timers).
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const granted = { granted: true, canAskAgain: true };
  const precise = { coords: { latitude: 36.8011, longitude: 10.1866 } };

  it('answers with the last known position at once, then refines it in the background', async () => {
    const api: LocationApi = {
      requestForegroundPermissionsAsync: jest.fn().mockResolvedValue(granted),
      getLastKnownPositionAsync: jest
        .fn()
        .mockResolvedValue({ coords: { latitude: 36.8, longitude: 10.18 } }),
      getCurrentPositionAsync: jest.fn().mockResolvedValue(precise),
    };
    const onRefine = jest.fn();

    await expect(locateMe(api, { accuracy: 4, onRefine })).resolves.toEqual({
      ok: true,
      point: { latitude: 36.8, longitude: 10.18 },
    });
    expect(api.getLastKnownPositionAsync).toHaveBeenCalledWith({
      maxAge: 120000,
      requiredAccuracy: 150,
    });
    // Only the refinement reads the GPS, with the accuracy that was asked.
    expect(api.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
    expect(api.getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 4 });
    await flush();
    expect(onRefine).toHaveBeenCalledWith({ latitude: 36.8011, longitude: 10.1866 });
  });

  it('reads a balanced position first when there is no recent one, then refines', async () => {
    for (const last of [
      jest.fn().mockResolvedValue(null),
      jest.fn().mockRejectedValue(new Error('x')),
    ]) {
      const read = jest
        .fn()
        .mockImplementation(async ({ accuracy }: { accuracy: number }) =>
          accuracy === 3 ? position : precise,
        );
      const api: LocationApi = {
        requestForegroundPermissionsAsync: jest.fn().mockResolvedValue(granted),
        getLastKnownPositionAsync: last,
        getCurrentPositionAsync: read,
      };
      const onRefine = jest.fn();
      await expect(locateMe(api, { accuracy: 4, onRefine })).resolves.toEqual({
        ok: true,
        point: { latitude: 36.800212, longitude: 10.1858 },
      });
      expect(read).toHaveBeenNthCalledWith(1, { accuracy: 3 });
      expect(read).toHaveBeenNthCalledWith(2, { accuracy: 4 });
      await flush();
      expect(onRefine).toHaveBeenCalledWith({ latitude: 36.8011, longitude: 10.1866 });
    }
  });

  it('does not wait for the precise position: the answer comes with the first one', async () => {
    const never = new Promise<never>(() => undefined);
    const read = jest
      .fn()
      .mockImplementation(({ accuracy }: { accuracy: number }) =>
        accuracy === 3 ? Promise.resolve(position) : never,
      );
    const api: LocationApi = {
      requestForegroundPermissionsAsync: jest.fn().mockResolvedValue(granted),
      getCurrentPositionAsync: read,
    };
    const onRefine = jest.fn();
    await expect(locateMe(api, { accuracy: 4, onRefine })).resolves.toMatchObject({ ok: true });
    expect(onRefine).not.toHaveBeenCalled();
  });

  it('gives up on the precise position after its time limit, without an error', async () => {
    jest.useFakeTimers();
    try {
      const read = jest
        .fn()
        .mockImplementation(({ accuracy }: { accuracy: number }) =>
          accuracy === 3 ? Promise.resolve(position) : new Promise<never>(() => undefined),
        );
      const api: LocationApi = {
        requestForegroundPermissionsAsync: jest.fn().mockResolvedValue(granted),
        getCurrentPositionAsync: read,
      };
      const onRefine = jest.fn();
      const result = await locateMe(api, { accuracy: 4, onRefine, refineTimeoutMs: 1000 });
      expect(result).toMatchObject({ ok: true });
      await jest.advanceTimersByTimeAsync(1500);
      expect(onRefine).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('says failed when the first position takes longer than the time limit', async () => {
    jest.useFakeTimers();
    try {
      const api: LocationApi = {
        requestForegroundPermissionsAsync: jest.fn().mockResolvedValue(granted),
        getCurrentPositionAsync: jest.fn().mockReturnValue(new Promise<never>(() => undefined)),
      };
      const pending = locateMe(api, { accuracy: 4, onRefine: jest.fn(), firstTimeoutMs: 8000 });
      await jest.advanceTimersByTimeAsync(8001);
      await expect(pending).resolves.toEqual({ ok: false, reason: 'failed' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not refine when no accuracy or no callback is given', async () => {
    const { api, read } = fake({ granted: true, canAskAgain: true });
    await locateMe(api);
    await locateMe(api, { accuracy: 4 });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('says denied, and does not read the position, when the user refuses', async () => {
    const { api, read } = fake({ granted: false, canAskAgain: true });
    await expect(locateMe(api)).resolves.toEqual({ ok: false, reason: 'denied' });
    expect(read).not.toHaveBeenCalled();
  });

  it('says blocked when the phone will not ask again', async () => {
    const { api } = fake({ granted: false, canAskAgain: false });
    await expect(locateMe(api)).resolves.toEqual({ ok: false, reason: 'blocked' });
  });

  it('says services when the Location Services of the phone are off, even if the permission is fine', async () => {
    const { api, read } = fake({ granted: true, canAskAgain: true });
    const off: LocationApi = {
      ...api,
      hasServicesEnabledAsync: jest.fn().mockResolvedValue(false),
    };
    await expect(locateMe(off)).resolves.toEqual({ ok: false, reason: 'services' });
    expect(read).not.toHaveBeenCalled();
    expect(locateFailureMessage('services')).toMatch(/localisation/);
  });

  it('goes on when the Location Services are on', async () => {
    const { api } = fake({ granted: true, canAskAgain: true });
    const on: LocationApi = { ...api, hasServicesEnabledAsync: jest.fn().mockResolvedValue(true) };
    await expect(locateMe(on)).resolves.toMatchObject({ ok: true });
  });

  it('says failed, without throwing, when the position cannot be read', async () => {
    const api: LocationApi = {
      requestForegroundPermissionsAsync: jest
        .fn()
        .mockResolvedValue({ granted: true, canAskAgain: true }),
      getCurrentPositionAsync: jest.fn().mockRejectedValue(new Error('Location unavailable')),
    };
    await expect(locateMe(api)).resolves.toEqual({ ok: false, reason: 'failed' });
  });

  it('says failed when the permission request itself throws', async () => {
    const api: LocationApi = {
      requestForegroundPermissionsAsync: jest.fn().mockRejectedValue(new Error('boom')),
      getCurrentPositionAsync: jest.fn(),
    };
    await expect(locateMe(api)).resolves.toEqual({ ok: false, reason: 'failed' });
  });

  it('says failed for a position outside the limits', async () => {
    const api: LocationApi = {
      requestForegroundPermissionsAsync: jest
        .fn()
        .mockResolvedValue({ granted: true, canAskAgain: true }),
      getCurrentPositionAsync: jest
        .fn()
        .mockResolvedValue({ coords: { latitude: 120, longitude: 10 } }),
    };
    await expect(locateMe(api)).resolves.toEqual({ ok: false, reason: 'failed' });
  });

  it('has a French message for each failure', () => {
    expect(locateFailureMessage('denied')).toBe(locationStrings.denied);
    expect(locateFailureMessage('blocked')).toBe(locationStrings.blocked);
    expect(locateFailureMessage('failed')).toBe(locationStrings.failed);
  });
});

describe('the location in the edit form', () => {
  const PROFILE: ProviderProfile = {
    id: 'p1',
    name: 'Sami',
    email: 's@x.tn',
    phone: '+21698765432',
    delegation: 'Ben Arous',
    bio: '',
    latitude: null,
    longitude: null,
    ratingAvg: 0,
    ratingCount: 0,
    status: 'APPROVED',
    categories: [],
  };
  const initial = valuesFromProfile({
    ...PROFILE,
    categories: [{ id: 'c1', slug: 'a', nameFr: 'A', nameAr: 'A', nameEn: 'A', icon: 'tool' }],
  });

  it('sends both coordinates when a point is picked', () => {
    const body = buildUpdateBody(initial, {
      ...initial,
      location: { latitude: 36.8, longitude: 10.1 },
    });
    expect(body).toEqual({ latitude: 36.8, longitude: 10.1 });
  });

  it('sends nothing when the point is the saved one', () => {
    const saved = valuesFromProfile({ ...PROFILE, latitude: 36.8, longitude: 10.1 });
    expect(buildUpdateBody(saved, { ...saved })).toEqual({});
  });

  it('refuses a point outside the limits', () => {
    const errors = validateEdit(initial, { ...initial, location: { latitude: 95, longitude: 10 } });
    expect(errors.location).toBe(locationStrings.invalid);
  });

  it('shows the error of the API on the location', () => {
    const failure = describeUpdateFailure(
      new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid',
        fields: { latitude: 'Latitude and longitude must be sent together' },
      }),
    );
    expect(failure.fields.location).toBe(locationStrings.invalid);
  });
});
