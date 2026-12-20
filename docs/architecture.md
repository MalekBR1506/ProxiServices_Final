# Architecture

ProxiService has three parts: the app on the phone, an API, and a MariaDB database. The app never
talks to the database: everything goes through the API.

## Components

Solid lines work on `develop` today. Dashed lines are **planned**.

```mermaid
flowchart LR
    subgraph phone["Phone"]
        app["App: Expo + Expo Router<br/>opened with Expo Go<br/>(mobile/)"]
        store[("expo-secure-store<br/>login token")]
    end

    subgraph server["Server"]
        api["API: Next.js App Router<br/>app/api/**<br/>(server/)"]
    end

    db[("MariaDB<br/>XAMPP MySQL locally,<br/>container in CI")]
    llm["AI provider (LLM API)<br/>chatbot"]
    vercel["Vercel<br/>hosts the API"]
    eas["EAS Update<br/>QR code for Expo Go"]

    app <-->|"HTTP + JSON<br/>Authorization: Bearer token"| api
    app --- store
    api <-->|"Prisma"| db
    api -.->|"planned"| llm
    vercel -.->|"planned"| api
    eas -.->|"planned"| app
```

- **Login:** the API answers with a signed token (JWT, valid 7 days). The app keeps it in
  `expo-secure-store` and sends it with every request. Passwords are stored only as bcrypt hashes.
- **Permissions:** the API checks the token, the role (`CLIENT`, `PROVIDER`, `ADMIN`) and that the
  data belongs to the caller. Inputs are validated with Zod.
- **Notifications:** while the app is open, it asks the API for new ones every 30 seconds and shows
  them as local notifications. There is no remote push.
- **Locally:** the phone and the laptop are on the same Wi-Fi, and the app calls the laptop's IP on
  port 3000. See the [README](../README.md#run-the-app-with-expo-go).

The API routes are described in [api-contract.md](api-contract.md), the booking statuses in
[bookings.md](bookings.md) and the database setup in [database.md](database.md).

## Database

The source of truth is [`server/prisma/schema.prisma`](../server/prisma/schema.prisma). Update this
diagram when it changes. The main fields are shown, not all of them.

```mermaid
erDiagram
    users ||--o| provider_profiles : "has (providers)"
    users ||--o{ bookings : "books (client)"
    users ||--o{ reviews : writes
    users ||--o{ favourites : saves
    users ||--o{ notifications : receives
    users |o--o{ chat_conversations : starts
    users ||--o{ admin_actions : "logs (admin)"

    provider_profiles }o--o{ categories : "works in"
    provider_profiles ||--o{ services : offers
    provider_profiles ||--o{ bookings : receives
    provider_profiles ||--o{ reviews : gets
    provider_profiles ||--o{ favourites : "saved in"

    categories ||--o{ services : groups
    services |o--o{ bookings : "chosen in"
    bookings ||--o| reviews : "reviewed by"
    chat_conversations ||--o{ chat_messages : contains

    users {
        string id PK
        string name
        string email UK
        string phone
        string passwordHash
        enum role "CLIENT, PROVIDER, ADMIN"
    }
    provider_profiles {
        string id PK
        string userId FK,UK
        string bio
        string delegation
        float latitude
        float longitude
        float ratingAvg
        int ratingCount
        enum status "PENDING, APPROVED, SUSPENDED"
    }
    categories {
        string id PK
        string slug UK
        string nameFr
        string nameAr
        string nameEn
    }
    services {
        string id PK
        string providerId FK
        string categoryId FK
        string title
        decimal priceMin
        decimal priceMax
        int durationMin
    }
    bookings {
        string id PK
        string clientId FK
        string providerId FK
        string serviceId FK "optional"
        datetime scheduledAt
        string address
        string description
        enum status "see bookings.md"
    }
    reviews {
        string id PK
        string bookingId FK,UK "one review per booking"
        string clientId FK
        string providerId FK
        int rating "1 to 5"
        string comment
    }
    favourites {
        string id PK
        string userId FK
        string providerId FK
    }
    notifications {
        string id PK
        string userId FK
        string type
        string title
        datetime readAt
    }
    chat_conversations {
        string id PK
        string userId FK "optional"
    }
    chat_messages {
        string id PK
        string conversationId FK
        enum role "USER, ASSISTANT"
        string content
    }
    admin_actions {
        string id PK
        string adminId FK
        enum action
        enum targetType
        string targetId "no foreign key"
    }
```

A provider and its categories are linked through a join table that Prisma creates and manages.
