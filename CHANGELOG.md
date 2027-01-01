# Changelog

All notable changes to ProxiService are written here, newest version first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Each line ends with the number of its pull
request.

## [Unreleased]

Changes that are written in an open pull request and not yet merged into `develop`.

### Added

- Deployment: the API runs on Vercel, with a guide and manual deploy workflows (#139).
- Dispute rules for the admin: warnings with automatic steps (a warning, a 3 month ranking penalty date,
  a 7 day suspension, a suspension until lifted), and the booking evidence for a report (#155).
- A new provider is guided by a set-up wizard (trades, zone, weekly hours, photo and bio, services and
  prices), with a profile checklist and an empty state for each step (#156).
- Proprietary license, all rights reserved (#157).

### Changed

- The mobile preview and production builds use the live API (#139).

## [0.1.0] - unreleased

First version of the app, built in phase 1: a mobile app (Expo) and an API (Next.js, Prisma, MariaDB)
for local services in Greater Tunis.

### Added

- Monorepo with the Expo app and the API server (#1).
- Database schema v1 with Prisma, and seed data with demo accounts and sample providers (#5, #6).
- Atelier design: mobile screens, design system, UI kit, theme and tab navigation (#2, #60).
- Login, register and sign-in flow: JWT tokens, password hashing, `register`, `login` and `me` routes,
  role guards (client, provider, admin) and the login and register screens (#61, #62, #65, #67).
- Provider search API with filters, and the home and search screens (#59, #64).
- Provider profile and services API, the public provider page, and the screens where a provider edits
  their profile and services (#88, #89, #94).
- Languages: French, Arabic (right to left) and English, with a language picker (#90).
- Bookings: the API spec and contract, the booking validation, the status workflow (accept, decline,
  start, complete, cancel), the booking request screen, and the client and provider booking screens
  (#4, #70, #74, #95, #96, #100).
- Reviews: the reviews API and the review screens (#97, #111).
- In-app notifications and the in-app chat between a client and a provider (#98, #99).
- Reports: a client or a provider can report a problem with a booking (#93).
- Favourite providers (#101).
- Admin: the admin role, guards and provider validation API, and the admin action log (#68, #72).
- Account deletion: a user can delete their account (#91).
- Error reporting with Sentry, without personal data (#102).
- Screen states (loading, empty, error) and an offline banner (#76).
- AI chatbot design: how the assistant understands the problem and finds the trade (#63).
- CI for the app and the server, commit rules, pull request templates and the project skills (#3).
- Interactive provider map: providers on a map next to the list (#104).
- Provider availability: weekly hours, days off, an agenda and free slots for booking (#120).
- AI chatbot API: the assistant finds the trade and suggests providers (#69).
- Smart ranking of providers in the search (#82).
- Loading skeletons and smoother transitions on the main lists (#87).
- Optional TLS and connection pool size for the hosted database (#158).
- Tests: authentication, provider and search routes, bookings and reviews (#73, #103, #112).

### Changed

- The admin history uses the shared loading, empty and error states (#83).
- The client phone number is hidden until the provider accepts, and a job cannot be started early (#105).
- CI: new Expo patch versions no longer fail the build, utf8mb4 and Prisma generate are set up in CI, and
  the project runs on Node 24 (#78, #80, #86, #92).

### Fixed

- The last card of a list was hidden under the tab bar (#107).
