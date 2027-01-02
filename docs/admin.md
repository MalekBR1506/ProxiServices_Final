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
