# End-to-end tests (Maestro)

[Maestro](https://maestro.mobile.dev) taps through the app in Expo Go like a person, with the demo data
of the seed. It runs **on your laptop only** (no emulator in CI) and needs an Android emulator or an
Android phone on USB. Maestro cannot drive Expo Go on a real iPhone (iOS is simulators on a Mac only).

What a full run does, in this order (`config.yaml`):

1. `login-client`, `login-provider`, `login-admin`: each demo account logs in and sees its home screen.
2. `client-book`: the client searches "Sami", opens the provider and books a visit.
3. `provider-accept`: the provider accepts that request and, if the visit is today, starts and completes it.
4. `client-review`: the client leaves 5 stars and a comment on a completed booking.

## Run it

Once (step 0), then 5 steps each time. Use the separate database `proxiservice_e2e`: the reset deletes it.

**0. Install, once**

- **Java 17 or 21** (`java -version`; Maestro fails with old versions, and this project's laptops may have Java 10).
- **Maestro:** download `maestro.zip` from <https://github.com/mobile-dev-inc/maestro/releases/latest>, extract it
  to `C:\maestro` and add `C:\maestro\bin` to your `PATH` (macOS and Linux: `curl -fsSL "https://get.maestro.mobile.dev" | bash`).
  Open a new terminal and run `maestro --version`.
- **Android:** `adb` from the Android platform tools, and either an emulator (Android Studio) or a phone with
  USB debugging on. `adb devices` must list it. Install **Expo Go** on it (on an emulator, pressing `a` in
  `npx expo start` installs it).

**1. Reset the database** (XAMPP MySQL must be running), from the repo root, in PowerShell:

```powershell
.\e2e\reset-db.ps1
```

It drops and creates `proxiservice_e2e`, applies the migrations and adds the demo data. It refuses a
database whose name does not end with `_e2e`.

**2. Start the API on that database** (leave it running):

```powershell
cd server
$env:DATABASE_URL = "mysql://root:@localhost:3306/proxiservice_e2e"
npx next dev -H 0.0.0.0
```

**3. Start the app** (leave it running). `mobile/.env` must point at the API
(`EXPO_PUBLIC_API_URL="http://<laptop IP>:3000"`, see the README), and `npx expo start -c` after a change:

```powershell
cd mobile
npx expo start
```

Note the address it prints: `exp://<laptop IP>:8081`.

**4. Run the flows**, from the repo root:

```powershell
maestro test e2e -e EXPO_URL=exp://<laptop IP>:8081
```

One flow alone: `maestro test e2e/flows/login-client.yaml -e EXPO_URL=exp://<laptop IP>:8081`. The
flows depend on each other's data: `provider-accept` needs `client-book` first, and `client-book` can
book a day and hour only once, so **run step 1 again before every full run**.

## How it is written

- `config.yaml`: the flows and their order. Files starting with `_` are helpers (`_open-app.yaml` starts
  Expo Go on a clean state and opens the app, `_login.yaml` fills the login form).
- `scripts/booking-day.js`: picks the day and the hour of the booking: today at the first half hour
  that fits the hours of the demo provider (so the job can be started the same day), otherwise the first
  weekday 3 days ahead at 10:00. In that case `provider-accept` accepts the request but skips the start
  and the end, because a job cannot be started before the day of the visit.
- The flows find elements by **`testID`** (for example `login-email`, `book-button`, `accept-booking`,
  `star-5`), which is the same in every language. A test, `mobile/src/__tests__/e2e-ids.test.ts`, fails
  when a flow uses an id that no screen has, so rename a `testID` together with its flow.
- A few steps still use a **French text** because the screen has no other handle: the filter "Terminées",
  the buttons of the native confirmation ("Démarrer", "Terminer") and the address "Rue Maestro 12" that
  finds the request. If those texts change or are translated, update the flows.

## When it fails

- `maestro` is not found or crashes at once: check `java -version` (17 or 21) and the `PATH`.
- No device: `adb devices` is empty. Start the emulator, or enable USB debugging and accept the prompt.
- The login screen never shows: the first bundle takes a while (the flow waits 2 minutes); check that the phone
  reaches `exp://<laptop IP>:8081` and the API (`http://<laptop IP>:3000/api/health`), same Wi-Fi, Windows
  Firewall allowing ports 8081 and 3000.
- `client-book` fails on the time: the slot was already booked, run step 1 again.
- A flow cannot find an id: run `maestro studio` to look at the screen and its ids.

These flows were written from the code and were not run on a device when they were added: the first
real run may need small fixes (selectors, waits).
