import type { User } from './session';

// Who may open which part of the app. Used by the root layout (app/_layout.tsx) to guard the route
// groups, and by the index route (app/index.tsx) to choose the first screen.
//
// The route groups of mobile/src/app (the folders in parentheses do not change the URL):
//   (auth)      the screens for someone who is logged out: login, register
//   (verify)    the code screen, for a logged-in user whose email is not verified yet (nothing else)
//   (client)    the tabs of a client
//   (provider)  the tabs of a provider
//   (admin)     the tabs of an admin (the role ADMIN, M15)
//   (admin-screens)  the screens that open on top of the admin tabs (history of the actions...):
//               the role ADMIN only, like the admin tabs
//   (app)       every other screen: provider/[id], booking/new, chat, review/[bookingId], ui-kit...
//               open to any logged-in user, whatever the role, closed when logged out
//
// Rule for new screens: a screen that is not a tab goes in (app)/. A screen file directly in
// src/app/ would be open to everybody, so tests/auth-routes.test.ts fails if there is one.
export const ROUTE_GROUPS = [
  'auth',
  'client',
  'provider',
  'admin',
  'admin-screens',
  'app',
  'verify',
] as const;
export type RouteGroup = (typeof ROUTE_GROUPS)[number];

// True only when the server said the email is not verified. A user saved on the phone before this field
// existed has none: the refresh from the server fills it.
export function needsVerification(user: User | null): boolean {
  return user?.emailVerified === false;
}

export function canOpenGroup(user: User | null, group: RouteGroup): boolean {
  // Until the code of the email is typed, the code screen is the only one.
  if (needsVerification(user)) return group === 'verify';
  switch (group) {
    case 'verify':
      return false;
    case 'auth':
      return user === null;
    case 'client':
      return user?.role === 'CLIENT';
    case 'provider':
      return user?.role === 'PROVIDER';
    case 'admin':
    case 'admin-screens':
      return user?.role === 'ADMIN';
    case 'app':
      return user !== null;
  }
}

// The first screen after the app opens, and after a login or a logout.
export function homeHref(
  user: User | null,
): '/login' | '/verify-email' | '/home' | '/requests' | '/overview' {
  if (user === null) return '/login';
  if (needsVerification(user)) return '/verify-email';
  switch (user.role) {
    case 'ADMIN':
      return '/overview';
    case 'PROVIDER':
      return '/requests';
    case 'CLIENT':
      return '/home';
  }
}
