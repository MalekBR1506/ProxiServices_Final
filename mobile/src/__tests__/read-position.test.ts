import { readPositionOnce } from '@/components/bookings/readPosition';

// The position of the provider is read once, when they tap "Je suis en route". The location module is
// replaced by a fake one: the test checks what the helper gives back, never a real position.
const mockRequest = jest.fn();
const mockPosition = jest.fn();
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: () => mockRequest(),
  getCurrentPositionAsync: () => mockPosition(),
}));

beforeEach(() => {
  jest.useFakeTimers();
  mockRequest.mockReset();
  mockPosition.mockReset();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('readPositionOnce', () => {
  it('gives the position, rounded, once the permission is granted', async () => {
    mockRequest.mockResolvedValue({ granted: true, canAskAgain: true });
    mockPosition.mockResolvedValue({
      coords: { latitude: 36.80651234567, longitude: 10.18151234567 },
    });

    await expect(readPositionOnce()).resolves.toEqual({
      latitude: 36.806512,
      longitude: 10.181512,
    });
    expect(mockPosition).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    'gives null when the permission is refused (can ask again: %s)',
    async (again) => {
      mockRequest.mockResolvedValue({ granted: false, canAskAgain: again });

      await expect(readPositionOnce()).resolves.toBeNull();
      expect(mockPosition).not.toHaveBeenCalled();
    },
  );

  it('gives null when the position cannot be read', async () => {
    mockRequest.mockResolvedValue({ granted: true, canAskAgain: true });
    mockPosition.mockRejectedValue(new Error('no signal'));

    await expect(readPositionOnce()).resolves.toBeNull();
  });

  it('gives null, and does not block the provider, when the phone does not answer in 10 seconds', async () => {
    mockRequest.mockResolvedValue({ granted: true, canAskAgain: true });
    mockPosition.mockReturnValue(new Promise(() => undefined));

    const result = readPositionOnce();
    await jest.advanceTimersByTimeAsync(10000);

    await expect(result).resolves.toBeNull();
  });

  it('gives null for a position that is not on the map', async () => {
    mockRequest.mockResolvedValue({ granted: true, canAskAgain: true });
    mockPosition.mockResolvedValue({ coords: { latitude: 95, longitude: 10 } });

    await expect(readPositionOnce()).resolves.toBeNull();
  });
});
