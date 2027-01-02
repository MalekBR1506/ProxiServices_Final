# Admin guide

How an admin works in the app. The routes are in [api-contract.md](api-contract.md) ("Admin"), the
database in [database.md](database.md).

## Provider validation criteria

A new provider is `PENDING`: they can log in and complete their profile, but the search does not list
them. An admin decides in the Providers tab. This is what the admin checks **before approving**. Every
point must be true.

| Check                     | What to look at                                                                                                                                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Real name                 | The name is a real person's name (or a real business name), not a nickname, a joke or a brand copied from someone else.                                                                                           |
| Working phone             | The phone is a Tunisian number of 8 digits (the server already checks the format). Call or message it once: a person answers and says the name of the provider.                                                   |
| Trade matches the profile | The categories and the services match the description (`bio`). A plumber who writes about painting is not approved until it is clear.                                                                             |
| Service zone in Tunisia   | The delegation is a real delegation of Greater Tunis (or another place in Tunisia where the provider says they work). The position of the zone, when it is set, is in Tunisia.                                    |
| Clear profile photo       | A photo of the person or of the business, where the face or the logo can be seen. [À compléter : the profile photo comes with the photo feature.]                                                                 |
| No copied photos          | The photos are the provider's own work. Run a reverse image search (for example Google Lens) on the profile photo and the first job photos. A photo found on another site or on someone else's page is a refusal. |
| At least one service      | The profile has at least one service with a title (a provider without a service is never listed, even when approved).                                                                                             |
| No duplicate              | The same person or phone number does not already have an approved account.                                                                                                                                        |

The admin does not need more data than this: the Providers tab shows the name, email, phone, delegation,
description, categories, number of services and rating (nothing else).

## What makes a refusal

A provider is **refused** when one of the checks above fails and the provider does not fix it. In the
app, a refusal is the action "Suspend" on a `PENDING` provider: the status becomes `SUSPENDED` (the
contract calls it "rejecting"). It is logged in the admin history like every approval and suspension.

Refuse for example when:

- the name or the phone is false, or nobody answers the phone after two tries on two different days;
- the trade does not match the services and the description;
- the photos are copied from somebody else;
- the zone is not in Tunisia;
- the profile contains an insult, an illegal service or a request to be paid outside the rules of the
  terms of use.

An admin can approve a refused provider again later (the action "Approve" works on `SUSPENDED`), for
example after the provider corrected the profile and wrote to the team.

## What makes a suspension

An **approved** provider is suspended when:

- **Repeated reports**: several reports about the same provider from different clients, handled by an
  admin and found true (the reports are in the Reports tab; reasons: no-show, quality, price, behaviour,
  other). [À compléter : the number of reports that triggers a suspension.]
- **No-shows**: the provider accepts a booking and does not come, again and again, without warning the
  client.
- **Fake reviews**: the provider writes reviews about themselves, asks somebody to write them, or buys
  them.
- A false identity, copied photos found afterwards, an offence in a chat message or a report about
  their behaviour.

A suspended provider is not listed by the search, **cannot log in** (the app shows "account suspended"),
and the token they hold stops working at once. Their old bookings and reviews stay.

Write the reason in the note of the report that led to the suspension (the history shows it).

## How the provider is told

Today the provider **is not notified when the status changes**: the server sends no notification and
no email (see "What a status means for the provider" in the contract). What the provider sees:

- a `PENDING` provider sees that the profile is not listed yet;
- a `SUSPENDED` provider sees the message "account suspended" when they try to log in.

So the admin must also tell the provider with the phone number or the email they gave, in French or
Arabic, in one or two sentences: what was wrong and what to do to be approved again. [À compléter :
notifications `PROVIDER_APPROVED` and `PROVIDER_SUSPENDED` and a short written reason shown in the app
are not built yet; decide the team's contact address for appeals.]

## Dispute resolution guide

A client or a provider opens a report on a booking (reasons: no-show, quality, price, behaviour, other).
The admin decides **from evidence, not from who writes best**. For each case: open the report, take
the evidence below, ask the other side for its version (a short written answer, in the app chat or by
phone), then decide and write the decision in the note of the report. Every decision is in the admin
history.

**Evidence the admin can use, and where it exists today**

| Evidence                                                                                             | Where it is                                                                                                                                 | Status                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The timeline of the booking with its dates: sent, accepted, started, completed, cancelled            | `createdAt`, `acceptedAt`, `startedAt`, `completedAt` of the booking (`GET /api/bookings/{id}`)                                             | in develop                                                                                                                                                                                                                                      |
| The chat messages of the booking and their times                                                     | booking messages (`/api/bookings/{id}/messages`)                                                                                            | in develop. The admin reads them through the evidence panel of the Reports tab (task R33, Rania), which calls `GET /api/admin/bookings/{id}/evidence` (this pull request; the timeline, chat, reports and history of both people in one answer) |
| The before / after photos of the job                                                                 | job photos of the provider                                                                                                                  | branch `feature/job-photos` (Rania, no PR yet; it is the base of #142)                                                                                                                                                                          |
| The estimate and the final price, and the reason for a final price more than 20 % above the estimate | estimate (`estimateStatus`, min / max) and `finalPriceMillimes`, `finalPriceReason`                                                         | #135 (final price) and #153 (estimate)                                                                                                                                                                                                          |
| "En route" and the arrival time                                                                      | **not built**: nothing records that the provider left or arrived. Today the only dates are accepted and started (`acceptedAt`, `startedAt`) | not in any open PR. [À compléter: an "En route" button with its time; until it exists, use `startedAt` as the arrival time and the chat messages as proof of contact.]                                                                          |
| The history of both people: bookings, cancellations, reports about them, warnings                    | reports (Reports tab), `GET /api/admin/users/{id}/warnings`                                                                                 | reports in develop; warnings in this pull request (M37)                                                                                                                                                                                         |
| The version of the other side                                                                        | the answer to the admin's question, written in the note of the report                                                                       | by hand                                                                                                                                                                                                                                         |

### Provider did not come (reason: no-show, reported by the client)

- **Evidence:** the timeline (accepted, never started), the chat (did the provider write or answer?),
  "En route" when it exists, the history of the provider.
- **Provider at fault** when the provider never tapped "En route" (today: the booking was accepted and
  never started) and there is no message from the provider at all.
- **Client at fault** when the provider was "En route" and the client did not answer a message sent at
  the door (see the next case).
- **Admin does:** provider at fault: resolve the report, give the provider a warning (see the steps
  below), and tell the client. Not enough proof: see the last case.

### Client absent (reason: no-show, reported by the provider)

- **Evidence:** "En route" and its time, the arrival time, the messages the provider sent at the door
  and whether the client answered, the history of the client.
- **Client at fault** when the provider was "En route" and wrote to the client at the door and the
  message stayed unanswered. **Provider at fault** when there is no "En route" and no message.
- **Admin does:** client at fault: resolve the report, give the client a warning. Three client no-shows
  make the app ask the client to confirm every new booking (flag on the user, see the steps below).

### Price dispute (reason: price)

- **Evidence:** the estimate (minimum and maximum) against the final price, the reason written for the
  final price, the chat messages where a price was agreed.
- **Provider right** when the final price is inside the estimate. **Provider at fault** when the final
  price is more than 20 % above the top of the estimate and no reason was written (the server already
  refuses such a price without a reason: a case here means the rule was bypassed or the estimate was
  accepted under pressure).
- **Admin does:** provider at fault: ask the provider to bring the price back to the estimate, resolve
  the report with a warning if the provider refuses. Provider right: reject the report and explain it to
  the client.

### Bad work (reason: quality)

- **Evidence:** the before / after photos decide. Then the review of the client and the history of the
  provider for the same trade.
- **Admin does:** first ask the provider for a **free return** to correct the work. If the provider
  refuses or the second visit fails, the provider is at fault: warning, and the client may leave a
  review. If the photos show correct work, reject the report.

### Behaviour (reason: behaviour: insults, threats, harassment)

- **Evidence:** the chat decides, with its times. Copy the offending messages in the note.
- **Admin does:** the author of the insults or threats is at fault, whoever reported. A threat or
  violence is a **serious warning** (the account is suspended until an admin lifts it). Ordinary
  insults are a normal warning.

### Not enough proof

- No timeline gap, no photos, no messages, or two versions that nothing can separate.
- **Nobody is at fault and nobody gets a penalty.** Resolve the report with the note "not enough proof"
  and **keep the case**: it stays in the history of both people and counts if the same person is
  reported again for the same kind of problem.

### Warnings and what they do (M37)

The admin gives a warning from a report (`POST /api/admin/users/{id}/warnings`, always linked to a
report). The server then applies the steps by itself, counting the warnings of the last 3 months:

| Warnings in 3 months                                       | What happens                                                                                                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1st                                                        | The user is warned (the warning is kept in the history).                                                                                         |
| 2nd                                                        | A warning, and a provider goes down in the ranking for the following 3 months (`rankingPenaltyUntil` on the profile, that the ranking can read). |
| 3rd                                                        | The user is suspended for 7 days (they cannot log in, their token stops working). The suspension ends by itself.                                 |
| A **serious** warning at any time                          | The user is suspended until an admin lifts it (`DELETE /api/admin/users/{id}/suspension`).                                                       |
| 3 client no-shows (warnings of reason no-show on a client) | `confirmEachBooking` is set on the client: the app must ask them to confirm each new booking.                                                    |

Every warning, suspension and lifted suspension is written in the admin history.

### The case file and the decision (M37)

Before deciding a report, the admin opens its **case file** (`GET /api/admin/bookings/{id}/evidence?reportId=`): the timeline of
the booking with the exact times and who cancelled, the chat of that booking only (read-only), the review if there is one, the
history of both people (past reports, cancellations, warnings, rating) and the version of the person the report is about.

- Only an admin can open it, only for a booking that has that report, and **every opening is written in the admin history**
  (`REPORT_OPENED`: who, when, which report).
- The person the report is about is told at once ("a report was made about your booking, give your version") and can answer
  **once, within 48 hours of the creation of the report**, with a text and up to 3 photos. After 48 hours, or once the report is
  closed, the case file shows "no answer".
- The admin then picks **one outcome with a short reason** (`POST /api/admin/reports/{id}/decision`): no action, a warning (the
  steps above apply), a **geste commercial** (only recorded, nothing is refunded by the app) or a suspension (a serious warning).
  Both people are told the outcome and the reason, and the decision is final.
