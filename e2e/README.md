# End-to-end tests (Maestro)

[Maestro](https://maestro.mobile.dev) taps through the app in Expo Go like a person. Local only: no
emulator in CI. The full how-to (install, emulator, a full run) comes in the last step of task I20.

```bash
# 1. a database with the demo data (use a separate one: the seed and the reset wipe data)
# 2. the API:   cd server && npx next dev -H 0.0.0.0
# 3. the app:   cd mobile && npx expo start        (note the address: exp://<laptop IP>:8081)
# 4. one flow:  maestro test e2e/flows/login-client.yaml -e EXPO_URL=exp://<laptop IP>:8081
```

- `flows/login-client.yaml`, `login-provider.yaml`, `login-admin.yaml`: log in with the demo account
  of the seed (`Demo1234`) and check the home screen of the role.
- `flows/client-book.yaml`: the client searches "Sami", opens the provider, books a weekday 10:00 (the
  day is computed by `scripts/booking-day.js`) and finds the request in "Réservations". The same day and
  hour can be booked once: reset the demo data before a second run.
- `flows/_open-app.yaml` and `flows/_login.yaml`: helpers called by the others.
- Flows find elements by `testID` (`login-email`, `login-password`, `login-submit`, `client-home`,
  `provider-requests`, `admin-overview`, `tab-search`, `search-input`, `provider-row`, `book-button`,
  `day-<date>`, `slot-<time>`, `booking-address`, `booking-description`, `booking-next`,
  `booking-confirm`, `open-<id>`), never by text, so they work in French, Arabic and English.
  A test in `mobile/src/__tests__/e2e-ids.test.ts` fails when a flow uses an id that no screen has.
