// The register screen is on top of the login. It has to close before the sign in: (auth) closes then,
// and with a screen still on top of it Expo Router showed an empty screen.
//
// router.dismissAll() only queues the action, which runs at the next render. Without the wait, the
// sign in closed (auth) in that same render and no navigator was left to handle it ("The action
// POP_TO_TOP was not handled by any navigator").
export async function closeRegister(router: {
  canDismiss: () => boolean;
  dismissAll: () => void;
}): Promise<void> {
  if (!router.canDismiss()) return;
  router.dismissAll();
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}
