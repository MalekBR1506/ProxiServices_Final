import type { User } from './session';

// Who may open which part of the app. Used by the root layout (app/_layout.tsx) to guard the route
// groups, and by the index route (app/index.tsx) to choose the first screen.
//
// The route groups of mobile/src/app (the folders in parentheses do not change the URL):
//   (auth)      the screens for someone who is logged out: login, register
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
] as const;
export type RouteGroup = (typeof ROUTE_GROUPS)[number];

export function canOpenGroup(user: User | null, group: RouteGroup): boolean {
  switch (group) {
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
export function homeHref(user: User | null): '/login' | '/home' | '/requests' | '/overview' {
  if (user === null) return '/login';
  switch (user.role) {
    case 'ADMIN':
      return '/overview';
    case 'PROVIDER':
      return '/requests';
    case 'CLIENT':
      return '/home';
  }
}
