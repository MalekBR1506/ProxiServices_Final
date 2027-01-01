import { closeRegister } from '@/components/auth/close-register';

describe('closeRegister', () => {
  it('waits for the dismiss to run before it resolves', async () => {
    const order: string[] = [];
    const router = {
      canDismiss: () => true,
      // Like Expo Router: the action is queued and runs at the next frame.
      dismissAll: () => {
        requestAnimationFrame(() => order.push('dismissed'));
      },
    };

    await closeRegister(router);
    order.push('sign in');

    expect(order).toEqual(['dismissed', 'sign in']);
  });

  it('does nothing when there is no screen to close', async () => {
    const dismissAll = jest.fn();

    await closeRegister({ canDismiss: () => false, dismissAll });

    expect(dismissAll).not.toHaveBeenCalled();
  });
});
