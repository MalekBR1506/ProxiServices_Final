# Bookings

How a booking moves from the client's request to the finished job, and who can change it.

## Statuses

| Status        | Meaning                                                         | Final |
| ------------- | --------------------------------------------------------------- | ----- |
| `PENDING`     | The client sent the request; the provider has not answered yet. | No    |
| `ACCEPTED`    | The provider accepted the request.                              | No    |
| `ON_THE_WAY`  | The provider left for the client's address.                     | No    |
| `DECLINED`    | The provider refused the request.                               | Yes   |
| `IN_PROGRESS` | The provider started the work.                                  | No    |
| `COMPLETED`   | The provider finished the work.                                 | Yes   |
| `CANCELLED`   | The client cancelled the booking.                               | Yes   |
| `EXPIRED`     | The provider did not answer in time.                            | Yes   |

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING: client creates the booking

    PENDING --> ACCEPTED: provider accepts
    PENDING --> DECLINED: provider declines
    PENDING --> CANCELLED: client cancels
    PENDING --> EXPIRED: no answer in time

    ACCEPTED --> ON_THE_WAY: provider leaves
    ACCEPTED --> IN_PROGRESS: provider starts the work
    ACCEPTED --> CANCELLED: client cancels

    ON_THE_WAY --> IN_PROGRESS: provider starts the work
    ON_THE_WAY --> CANCELLED: client cancels

    IN_PROGRESS --> COMPLETED: provider completes the work

    DECLINED --> [*]
    CANCELLED --> [*]
    EXPIRED --> [*]
    COMPLETED --> [*]
```

## Who can do each change

"Client" means the client who created the booking. "Provider" means the provider the booking was
sent to.

| From          | To            | Who      | Action                |
| ------------- | ------------- | -------- | --------------------- |
| (new booking) | `PENDING`     | Client   | Creates the booking   |
| `PENDING`     | `ACCEPTED`    | Provider | Accepts the request   |
| `PENDING`     | `DECLINED`    | Provider | Declines the request  |
| `PENDING`     | `CANCELLED`   | Client   | Cancels the request   |
| `ACCEPTED`    | `ON_THE_WAY`  | Provider | Leaves for the client |
| `ACCEPTED`    | `IN_PROGRESS` | Provider | Starts the work       |
| `ACCEPTED`    | `CANCELLED`   | Client   | Cancels the booking   |
| `ON_THE_WAY`  | `IN_PROGRESS` | Provider | Starts the work       |
| `ON_THE_WAY`  | `CANCELLED`   | Client   | Cancels the booking   |
| `IN_PROGRESS` | `COMPLETED`   | Provider | Marks the work done   |

## Rules

1. A new booking always starts as `PENDING`.
2. Only the changes in the table above are allowed. Any other change is rejected, for example
   `PENDING` to `COMPLETED`.
3. Only the booking's own client or provider can change it. Nobody else can.
4. `DECLINED`, `CANCELLED`, `COMPLETED` and `EXPIRED` are final: the status never changes again.
5. The provider cannot cancel a booking. Before accepting, they can decline it.
6. Nobody can cancel a booking once it is `IN_PROGRESS`.
7. A review is allowed only after the booking is `COMPLETED`.
8. A booking has no duration, so it is counted in two ways:
   - `POST /api/bookings` refuses a booking only when the provider already has an active booking
     (`PENDING`, `ACCEPTED`, `ON_THE_WAY` or `IN_PROGRESS`) at exactly the same `scheduledAt`: a booking at 09:30 and
     another at 09:45 are both accepted.
   - `GET /api/providers/{id}/slots` counts an active booking as taking the whole 30-minute slot that
     contains its `scheduledAt`: the 09:30 slot is `busy` when a booking is at 09:45. The weekly hours and
     the time off of the provider are not checked by `POST /api/bookings` yet.
9. The provider can leave (`ON_THE_WAY`) or start a job (`IN_PROGRESS`) from 00:00 of the day of the booking, Tunisia time
   (UTC+1), not before. The API answers `409 BOOKING_TOO_EARLY`.
10. The provider sees the client's phone number only after accepting the request.
11. `POST /api/bookings` accepts a time from today to 28 days ahead, from 07:00 to 20:00 (both
    included), every 30 minutes, at least 2 hours from now, in Tunisia time. The free slots of the
    calendar (`GET /api/providers/{id}/slots`) use the same 30-minute step, cut from the weekly hours
    of the provider.
12. `POST /api/bookings` does not check the weekly hours or the days off of the provider yet: a
    follow-up. When it does, urgent requests must skip the weekly hours check. The weekly hours have
    one interval per weekday, so there is no lunch break for now.

## Expiry

A `PENDING` request expires 24 h after it was sent, or 2 h before the visit, whichever comes first.
A request sent less than 2 h before the visit stays open until the time of the visit. There is no
scheduled job: the server expires the due requests when bookings or notifications are read, when the
taken times of a provider are read, and when a booking is created or answered, and sends the client a `BOOKING_EXPIRED` notification. Answering an expired request gives
`409 REQUEST_EXPIRED`. An expired request no longer holds its time slot.

A scheduled job will come later, so that a client is told even when nobody opens the app.

## Tracking screen

The booking tracking wireframe (screen 7 of the client designs) shows a timeline whose steps do not
match the statuses one to one. They are labels in the app, not new statuses.

| Timeline step (French) | Booking status |
| ---------------------- | -------------- |
| Demande envoyée        | `PENDING`      |
| Acceptée               | `ACCEPTED`     |
| En route               | `ON_THE_WAY`   |
| Sur place              | `IN_PROGRESS`  |
| Terminé                | `COMPLETED`    |

## On the way

The provider taps "Je suis en route" on an accepted booking. The app reads their position once, at
that moment (there is no location in the background: Expo Go does not allow it), and sends it with
the status. `ON_THE_WAY` is optional: a provider can still go from `ACCEPTED` straight to
`IN_PROGRESS`.

The arrival time is `etaMinutes`, computed by the server and stored with the booking:

- the distance is the straight line (haversine, the same code as the search) between the position of
  the provider and the point of the client, which the client picked on the map when booking
  (`latitude` and `longitude` of the booking);
- the average speed is 25 km/h, which includes the traffic of Greater Tunis;
- the time is rounded up to the minute and is never less than 1 minute.

If the position of the provider is refused, or the booking has no point (an address that was not
picked on the map), the status still changes and `etaMinutes` is `null`: the client is told "en route"
without a time. The time is not updated afterwards; the client sees the minutes at the moment the
provider left.
