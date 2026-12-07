---
name: proxiservice-screen
description: Use when building a new screen or route in the ProxiService Expo app (Expo Router, mobile/src/app). Gives the file structure, data loading, and the required loading, empty, error and offline states.
---

# Building a ProxiService screen

## 1. Plan (tell the user before coding)

- Which design PNG in `docs/design/screens/` it matches, and which route group: `(auth)`, `(client)`,
  `(provider)`, `(admin)`.
- Which API endpoints it calls (check `docs/api-contract.md`), and which UI kit components it uses.
- The states it must show (see section 3).

## 2. Structure

```
mobile/src/app/(client)/bookings.tsx          ← the route: thin, no business logic
mobile/src/components/bookings/               ← hooks, API calls, small feature components
  useBookings.ts
  BookingCard.tsx
mobile/src/components/ui/                     ← shared UI kit only
```

- **File names are unique across route groups** (groups add nothing to the URL): `(client)/profile.tsx` and
  `(provider)/account.tsx`, never two `profile.tsx`. Never create `mobile/src/features/`.
- The route file composes: `<Screen>` + feature components. Keep it under ~150 lines.
- Wrap tab screens in `<Screen tabBar>` (room for the floating tab bar, hides it on scroll). A screen with a
  hero uses `<Screen hero={...}>`: the sand content panel overlaps the hero by 28.
- Data: one hook per resource (`useBookings`) using the shared API client (`mobile/src/lib/api.ts`, planned:
  ask before writing your own fetch), returning `{ data, error, loading, refresh }`.
- **Hooks:** React Compiler is on: call every hook on its own line at the top level; never inside an object,
  array, callback, `if`, loop or after an early return; lint doesn't catch it (`{ a: useRef(null) }` crashes).
- Navigation: `router.push` / `router.replace` from `expo-router`; typed params; no magic strings for routes.
- Text: every visible string through i18n (`t('bookings.empty.title')`), never hard-coded French. See
  `proxiservice-a11y-i18n`.

## 3. Required states (every data screen)

| State | What to show |
|---|---|
| Loading | skeleton of the real layout (not a spinner in the middle) |
| Empty | short title + one sentence + the action that fixes it ("Aucune réservation" → "Trouver un artisan") |
| Error | what went wrong + "Réessayer" button; keep any data already shown |
| Offline | the shared offline banner (M12); disable actions that need the network |
| Success | the design |

Pull to refresh on lists. Never leave a blank screen.

## 4. Forms

- `TextField` with label, error under the field (the `error` colour with an alert icon), keyboard "next" moves
  to the next field, "done" submits.
- Validate on blur and on submit with the same rules as the server (zod schema shared or mirrored, see M6 rules).
- Show server field errors (`{ error: { code, message, fields } }`, see `docs/api-contract.md`) under each
  field; general errors in a toast (`useToast().show(message, 'error')`).
- Disable the submit button while sending; show loading on it (`Button loading`).

## 5. Done when

- It matches the PNG (run `proxiservice-ui-review`).
- It works in Expo Go on a real phone, light and dark.
- `npx expo lint` and `npx tsc --noEmit` pass; any logic has a jest test in `mobile/src/__tests__/`.
