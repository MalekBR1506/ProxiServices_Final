# Privacy policy

> **Draft, to be checked, this is not legal advice.**
> This text describes what the code of the app does today. Passages marked "[To complete]" are not decided yet.

Last updated: [To complete]

## 1. Who we are

Depanini is a mobile app that connects clients with home-service providers (plumbers, electricians, air-conditioning technicians, painters, cleaners…) in Greater Tunis.

Data controller: [To complete: name or company, address].
Contact for any question about your data: [To complete: email address].

## 2. The data we collect

| Data                                                                                                                                    | Who gives it          | When                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------- |
| Name, email address, Tunisian phone number (8 digits), password                                                                         | Client or provider    | At sign-up. The password is never stored in clear: only a hash is.                                        |
| Role (client or provider)                                                                                                               | You                   | At sign-up                                                                                                |
| Provider profile: description, work phone, delegation, map position of the work area, categories, services, indicative prices, duration | Provider              | When the provider completes the profile                                                                   |
| Profile photo                                                                                                                           | You                   | If you add one                                                                                            |
| Booking: date and time, address of the job, description of the problem, status of the booking                                           | Client                | When booking                                                                                              |
| Messages exchanged in a booking (text, time sent, time read)                                                                            | Client and provider   | In the chat of a booking                                                                                  |
| Messages sent to the assistant (text) and the assistant's answers                                                                       | Client                | When using the assistant                                                                                  |
| Review: rating from 1 to 5, comment, optional photos                                                                                    | Client                | After a completed job                                                                                     |
| Job photos (before / after) and portfolio posts                                                                                         | Provider              | If the provider adds them                                                                                 |
| Report: reason and description                                                                                                          | Client or provider    | When reporting a problem                                                                                  |
| Favourites                                                                                                                              | Client                | When adding a provider to favourites                                                                      |
| Notifications (type, title, text)                                                                                                       | Created by the app    | When a booking, a message or a review concerns you                                                        |
| Position of the device                                                                                                                  | You                   | Only if you tap "My position", search "near me" or use the assistant, and after you allow it on the phone |
| Technical error reports                                                                                                                 | Created automatically | When the app or the server crashes (see section 5)                                                        |

We do not collect payment data: payment does not go through the app.

## 3. Why we use this data

- to create and protect your account and log you in;
- to find providers near you, rank them and show their profile;
- to manage bookings (request, acceptance, progress, cancellation) and tell the other person with a notification;
- to allow the chat between the client and the provider of a booking;
- to help find the right service category with the assistant;
- to publish reviews and handle reports;
- to check providers before they are shown, and to suspend a provider when there is a problem;
- to fix errors in the app and to limit abuse (number of requests per minute).

We do not use your data for advertising and we do not sell it.

## 4. Who can see what

**Everyone (even without an account)** sees the public profile of an approved provider: name, description, delegation, map position of the work area, categories, services and indicative prices, average rating, reviews and published photos. Phone numbers, email addresses and passwords are not in these answers.

**The client** sees: their own data, bookings, messages and notifications. The provider's phone is shown in an accepted booking.

**The provider** sees: their own data, the bookings addressed to them with the client's name, the address of the job and the description of the problem, and the client's phone once the booking is accepted.

**The two people of a booking** are the only ones who read the messages of that booking and see its job photos (unless the provider makes one public).

**The administrator** sees: for each provider, their name, email, phone, categories and status (pending, approved, suspended); the reports (reason, description, names of the people, booking concerned); the log of what administrators did. The administrator does not read the messages of a booking chat. [To complete: decide whether the team may read a reported message.]

## 5. Where the data is stored

- **Database** (accounts, bookings, messages, reviews, reports, notifications): [To complete: host and country].
- **App server**: [To complete: host; Vercel is planned].
- **Photos** (profile, reviews, jobs, portfolio): on Vercel Blob. Each file has a random name. Its address is only shown to authorised people, but anyone who knew the exact address could open the file. [To complete: decide whether private storage is needed.]
- **On your phone**: the login key is kept in the phone's secure storage and the language choice is saved. Alerts are local notifications created by the app: we do not use an external notification service.
- **Assistant**: the text of the current message and of the latest messages of the conversation is sent to an artificial-intelligence service: first Google (Gemini), and Groq if Google does not answer. Before sending, phone numbers and email addresses are removed from the text. We never send your name, phone, email, address, identifier or position. With Google's free plan, messages may be used to improve its products: do not type personal data in the assistant. If these services do not answer, the app answers with simple rules and sends no data.
- **Error reports**: sent to Sentry. Before sending, we remove email addresses, phone numbers, login keys, passwords, the "user" object and the content of requests. A report that cannot be cleaned is not sent.

Some of these services (Google, Groq, Sentry, Vercel) are abroad: your data may therefore be transferred outside Tunisia. [To complete: authorisation of the transfer by the INPDP, if required.]

## 6. How long we keep the data

- Active account: as long as the account exists.
- Deleted account: see section 7. Personal data is erased or anonymised at the time of deletion.
- Assistant messages: deleted with the account. [To complete: retention time for an active account.]
- Error reports (Sentry): [To complete: duration].
- Bookings, reviews, reports: [To complete: duration]; they are kept after an account is deleted, under the name "Deleted user" (section 7).
- Database backups: [To complete].

## 7. Deleting your account

In the app: Profile (client) or Account (provider), then "Delete my account". You confirm with your password. At the time of deletion:

- your upcoming bookings (pending or accepted) are cancelled;
- your conversations with the assistant, your notifications and your favourites are deleted;
- if you are a provider, your profile is hidden from search, your description and work phone are erased, and the position of your work area is erased;
- your account is made anonymous: the name becomes "Deleted user", the email is replaced by an unusable address, the phone is erased and the password can no longer log in. The account cannot be reopened.

**What is kept**: past bookings and reviews, because the other person needs them; they are shown under the name "Deleted user". The messages exchanged in a booking are also kept for the other person, under the same name. The address of the job of a past booking stays in the booking.

## 8. Your rights

Tunisian Organic Law no. 2004-63 of 27 July 2004 on the protection of personal data gives you in particular the right:

- to access your data;
- to have it corrected;
- to object to its processing for legitimate reasons;
- to complain to the National Authority for the Protection of Personal Data (INPDP) if you think your rights are not respected.

[To complete: check the exact list of rights with a lawyer.]

How to use them: you can edit your profile in the app and delete your account (section 7). For an access request or any other request, write to [To complete: email address]. We answer within [To complete].

Declaration or authorisation of the processing with the INPDP: [To complete].

## 9. Security

Passwords are stored as a hash. Exchanges with the server must use HTTPS in production [To complete: confirm at launch]. Access is limited by role (client, provider, administrator). No system is perfect: if a data leak concerns you, we will tell you [To complete: procedure].

## 10. Children

The app is not meant for people under [To complete] years old.

## 11. Changes

If this text changes, the date at the top changes and, for an important change, we show it to you in the app [To complete].
