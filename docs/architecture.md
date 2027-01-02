# Architecture

How ProxiService is built, on `develop`. Things that are in an open pull request but not merged yet are
marked **(PR #n)**: they are not in the code you have after `git pull`.

## 1. The big picture

One repository with two apps that never share code: a phone app and an API.

```mermaid
flowchart LR
    subgraph Phone["Phone (Expo Go)"]
        App["mobile/<br/>Expo SDK 58, Expo Router,<br/>TypeScript"]
    end
    subgraph Host["Server"]
        API["server/<br/>Next.js 16, API only<br/>app/api/**/route.ts"]
        Lib["server/lib/<br/>auth, booking, search, validation"]
    end
    DB[("MariaDB<br/>via Prisma 7")]
    LLM["Gemini, then Groq<br/>(chatbot, PR #69)"]
    Sentry["Sentry<br/>(errors only, if a DSN is set)"]

    App -- "HTTPS + JSON<br/>Bearer token (JWT)" --> API
    API --> Lib --> DB
    API -.-> LLM
    App -.-> Sentry
    API -.-> Sentry
```

| Part          | Folder            | Role                                                          |
| ------------- | ----------------- | ------------------------------------------------------------- |
| Mobile app    | `mobile/`         | Screens for clients, providers and the admin                  |
| API           | `server/app/api/` | One `route.ts` per URL; thin, it calls `server/lib/`          |
| Business code | `server/lib/`     | Auth, bookings, chat, search, notifications, validation       |
| Database      | `server/prisma/`  | `schema.prisma` and migrations; the client is generated       |
| Docs          | `docs/`           | `api-contract.md`, `database.md`, `bookings.md`, `chatbot.md` |

## 2. Mobile app

- **Routes** are files in `mobile/src/app/`. A folder in parentheses is a group and adds nothing to the
  URL, so file names must be unique across groups.

```mermaid
flowchart TD
    Root["_layout.tsx<br/>providers: theme, auth, language, toasts"]
    Root --> Auth["(auth)<br/>login, register"]
    Root --> Client["(client) tabs<br/>home, search, bookings,<br/>notifications, profile"]
    Root --> Provider["(provider) tabs<br/>requests, agenda, services,<br/>alerts, account"]
    Root --> Admin["(admin) tabs<br/>overview, providers, reports"]
    Root --> Shared["(app) screens without tabs<br/>provider/[id], booking, chat,<br/>review, report, favourites,<br/>profile-edit, delete-account"]
```

- `src/components/ui/` is the shared kit; `src/components/<area>/` holds the feature components and
  hooks; `src/lib/` holds the theme, the API client (`api.ts`), the session (`auth.tsx`, `session.ts`)
  and pure helpers. Tests are in `src/__tests__/`.
- **Data:** every call goes through `lib/api.ts`, which adds the token from `expo-secure-store`.
- **Languages and themes:** French, Arabic (right to left) and English, light and dark. The i18n
  dictionaries are `src/i18n/*.json`.
- **Notifications:** the server stores them (table `notifications`); the app reads them with the API
  and shows local alerts while it is open (`lib/local-notifications.ts`). Remote push is out of scope
  in Expo Go.

## 3. Server

```mermaid
flowchart LR
    Req["Request"] --> Route["app/api/.../route.ts"]
    Route --> Guard["lib/auth<br/>requireUser / requireRole"]
    Guard --> Zod["lib/validation<br/>Zod"]
    Zod --> Logic["lib/booking, lib/providers,<br/>lib/chat, lib/notification..."]
    Logic --> Prisma["lib/prisma.ts"] --> DB[("MariaDB")]
    Logic --> Res["JSON answer<br/>or { error: { code, message } }"]
```

- Roles: `CLIENT`, `PROVIDER`, `ADMIN` (nobody registers as admin; the demo admin comes from the seed).
- Passwords are hashed with `bcrypt`; sessions are JWT signed with `jose`.
- Every answer has the shapes in `docs/api-contract.md`. Errors never contain a stack trace.
- Tests: Vitest; unit tests mock `@/lib/prisma`, integration tests use a real `*_test` database.

## 4. Database

The tables on `develop` (`server/prisma/schema.prisma`; details in `docs/database.md`):

```mermaid
erDiagram
    User ||--o| ProviderProfile : "has (providers)"
    User ||--o{ Booking : "books (client)"
    ProviderProfile ||--o{ Booking : "receives"
    ProviderProfile ||--o{ Service : "offers"
    Category ||--o{ Service : "groups"
    Service |o--o{ Booking : "chosen in"
    Booking ||--o{ BookingMessage : "has chat"
    User ||--o{ BookingMessage : "sends"
    Booking ||--o| Review : "gets one"
    Booking ||--o{ Report : "can be reported"
    User ||--o{ Review : "writes"
    ProviderProfile ||--o{ Review : "is rated by"
    User ||--o{ Favourite : "saves"
    ProviderProfile ||--o{ Favourite : "is saved"
    User ||--o{ Notification : "receives"
    User ||--o{ ChatConversation : "talks to the bot"
    ChatConversation ||--o{ ChatMessage : "contains"
    User ||--o{ AdminAction : "admin logs"
    User ||--o{ Report : "reports"
```

Added by open PRs (names may change before they merge): the provider set-up and tips (PR #133), trade
requests (PR #131), unmet needs (PR #137), flags on chatbot answers (PR #138), portfolio posts with photos,
likes and comments (PR #142), provider availability (PR #120). Every schema change comes with a migration that
Rania reviews.

## 5. Booking life cycle

The full rules are in `docs/bookings.md`.

```mermaid
stateDiagram-v2
    [*] --> PENDING: client books
    PENDING --> ACCEPTED: provider accepts
    PENDING --> DECLINED: provider declines
    PENDING --> CANCELLED: client cancels
    ACCEPTED --> IN_PROGRESS: provider starts
    ACCEPTED --> CANCELLED: client cancels
    IN_PROGRESS --> COMPLETED: provider finishes
    COMPLETED --> [*]
```

Each change writes a notification for the other person (`BOOKING_REQUESTED`, `BOOKING_ACCEPTED`...).
A review is allowed only after `COMPLETED`.

## 6. Notifications

```mermaid
sequenceDiagram
    participant A as Person A (app)
    participant S as API
    participant D as Database
    participant B as Person B (app)
    A->>S: change a booking, send a message
    S->>D: save the change and a notification for B (one transaction)
    B->>S: GET /api/notifications (when the app is open)
    S-->>B: the list, with the type
    B->>B: translate the text from the type, show a local alert
```

## 7. Chatbot (PR #69, not merged yet)

Described in `docs/chatbot.md`. The flow of a message:

```mermaid
flowchart TD
    M["Client message"] --> Auth["Logged in? Rate limit: 20 per 10 min"]
    Auth --> Mask["Remove phones and e-mails"]
    Mask --> Save["Save the message"]
    Save --> G["Gemini"]
    G -- "fails" --> Q["Groq"]
    Q -- "fails" --> K["Keyword fallback<br/>(fr, en, Arabic, derja)"]
    G --> V["Validate the JSON reply (Zod)"]
    Q --> V
    K --> V
    V --> P["Category found?<br/>search the best providers near the client"]
    P --> R["Reply + quick replies + providers"]
```

The model only finds the trade and a short answer; the providers always come from the database.

## 8. Deployment (PR #139, not merged yet)

```mermaid
flowchart LR
    Dev["Developer<br/>git push, Pull Request"] --> CI["GitHub Actions<br/>server, mobile, no-ai-coauthors"]
    CI --> Dev2["Merge into develop"]
    Dev2 --> Vercel["Vercel<br/>server/ (Next.js API)"]
    Dev2 --> EAS["EAS Update<br/>mobile/ JS bundle"]
    Vercel --> Maria[("Production MariaDB<br/>(to be created)")]
    EAS --> Phones["Phones with Expo Go"]
```

Today (without PR #139) CI runs on every pull request and the API runs locally with
`npx next dev -H 0.0.0.0`.

See `docs/deployment.md` in PR #139 for the steps.
