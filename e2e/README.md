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
- `flows/provider-accept.yaml`: the provider accepts that request (found by its address "Rue Maestro 12"). When
  the visit is today (the booking script picks today when it fits the hours), the provider also starts
  and completes the job; a job cannot be started before the day of the visit, so otherwise these two
  steps are skipped.
- `flows/client-review.yaml`: the client opens "Terminées" and reviews a completed booking (5 stars and a
  comment). With nothing to review it stops without a failure.
- `config.yaml` sets the order of a full run: login flows, book, accept, review.
- `flows/_open-app.yaml` and `flows/_login.yaml`: helpers called by the others.
- Flows find elements by `testID` (`login-email`, `login-password`, `login-submit`, `client-home`,
  `provider-requests`, `admin-overview`, `tab-search`, `search-input`, `provider-row`, `book-button`,
  `day-<date>`, `slot-<time>`, `booking-address`, `booking-description`, `booking-next`,
  `booking-confirm`, `open-<id>`, `accept-booking`, `decline-booking`, `job-action`, `star-<1 to 5>`,
  `review-<id>`, `review-comment`, `review-submit`), never by text, so they work in French, Arabic and English.
  A test in `mobile/src/__tests__/e2e-ids.test.ts` fails when a flow uses an id that no screen has.
