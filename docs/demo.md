# Demo script

One story, under 5 minutes: a client has a leak, asks the assistant, books a plumber; the plumber
accepts, they chat, the job is done, the client reviews it; the admin checks what happened.

Parts of the app are not on `develop` yet. Each step says what it needs:

| Mark              | Meaning                                                |
| ----------------- | ------------------------------------------------------ |
| **Today**         | Works on `develop`                                     |
| **Needs #number** | Works once that pull request is merged                 |
| **Not built**     | Nobody has built it yet: say so, do not try to show it |

Update the marks as pull requests are merged.

## Accounts

The password of every demo account is `Demo1234`.

| Who      | Name               | Email                      |
| -------- | ------------------ | -------------------------- |
| Client   | Amine Gharbi       | `client@proxiservice.tn`   |
| Provider | Sami Trabelsi      | `provider@proxiservice.tn` |
| Admin    | Admin ProxiService | `admin@proxiservice.tn`    |

## Before the demo

1. Set up the project once: see [Set up from zero](../README.md#set-up-from-zero). Run the demo data
   seed: `npx prisma db seed` in `server/`.
2. Start MySQL (XAMPP), then the API (`npx next dev -H 0.0.0.0` in `server/`).
3. Check the laptop's Wi-Fi IP, set it in `mobile/.env`, then `npx expo start -c` in `mobile/`.
4. Use **two phones** if you can: one logged in as the client, one as the provider. With one phone,
   log out from **Profil** and log in with the other account.
5. Set the phones to French: the labels below are the French ones.
6. Give a time: run the demo before 18:00, so that a booking for later today is still possible.

To start again from clean data, follow [Reset the database](database.md#reset-the-database).

## The story

To stay under 5 minutes: have both phones already logged in (and the admin account ready on the one
you finish with), say only the **Say** line of each step, and do not wait for a notification: move on
and show it when it arrives.

| Step                    | Time     |
| ----------------------- | -------- |
| 1. The client arrives   | 0:20     |
| 2. The assistant        | 0:45     |
| 3. The booking          | 1:00     |
| 4. The provider accepts | 0:25     |
| 5. The chat             | 0:40     |
| 6. The job              | 0:30     |
| 7. The review           | 0:45     |
| 8. The admin            | 0:20     |
| **Total**               | **4:45** |

### 1. The client arrives (Today)

- **Account:** client. Log in with **Se connecter**.
- **Show:** the **Accueil** tab: the headline, the trades and the trust figures.
- **Say:** "ProxiService finds a checked local craftsman in Greater Tunis. Amine has a leak under the
  kitchen sink."

### 2. The client asks the assistant (Needs #69 and #84)

- **Account:** client. Open **Profil**, then **Assistant (dev)**.
- **Do:** type `j'ai une fuite sous l'évier de la cuisine`.
- **Expected:** an answer that finds plumbing and suggests providers.
- **Say:** "The assistant understands French, Arabic, derja and English, and suggests the best-ranked
  providers."
- **Before the demo:** `LLM_API_KEY` must be set in `server/.env`.
- **Without it:** open **Chercher**, pick the plumbing trade and show the results sorted by rating.
  (**Today**)

### 3. The client books (**Today**)

- **Account:** client. In **Chercher**, open **Sami Trabelsi**, then tap **Réserver**.
- **Do:** choose a service, **today** and a later time, give an address, describe the problem, tap
  **Continuer**, check the summary and tap **Confirmer**.
- **Expected:** "Demande envoyée", and the booking in **Réservations** with the status pending.
- **Say:** "Amine picks a time. A time already taken is refused."
- **Without it:** show Sami's page (services, prices, reviews), then use the request already in the
  demo data for step 4. (**Today**)

### 4. The provider accepts (Today)

- **Account:** provider. Open the **Demandes** tab, under **Nouvelles demandes**.
- **Do:** tap **Accepter** on Amine's request.
- **Expected:** "Demande acceptée.", and the job moves to **Travaux en cours**.
- **Say:** "Sami is told in the app, and only Sami can answer this request."
- **Then on the client's phone:** open **Alertes**: "Réservation acceptée" arrives within 30
  seconds. Do not wait for it.

### 5. They chat (**Today**)

- **Account:** client. Tap **Message** on the accepted booking, and send `Je serai là à partir de 17 h`.
- **Account:** provider. Tap **Message** on the same job and answer `Très bien, à tout à l'heure`.
- **Say:** "They agree on the details without sharing anything outside the app."

### 6. The provider does the job (Today)

- **Account:** provider, **Demandes**, **Travaux en cours**.
- **Do:** tap **Démarrer** and confirm, then **Terminer** and confirm.
- **Expected:** "Travail démarré.", then "Travail terminé.".
- **Note:** **Démarrer** works only on the day of the visit. This is why step 3 books for today.
- **Without step 3:** the demo data already has a job in progress: tap **Terminer** on it.

### 7. The client reviews (Today, without photos)

- **Account:** client. **Réservations**, **Terminées**, pull down to refresh, then **Laisser un avis**.
- **Do:** choose 5 stars, write `Rapide et propre, merci`, tap **Publier mon avis**.
- **Expected:** "Merci pour votre avis.". Then open Sami's page: the review and the new average show.
- **Say:** "Only a finished booking can be reviewed, and only once."
- **Photos on a review: Not built** (task I17).

### 8. The admin checks (Today: history only)

- **Account:** admin. On **Résumé**, tap **Historique des actions**.
- **Say:** "Admins approve or suspend providers, and every action is logged."
- **Screens to approve providers and read the statistics: Not built** (task R13). The server routes
  exist.
- **Reports of a problem (**Today**)** for the client side: **Signaler un problème** on a booking.

## End

Say what comes next: deployment (Vercel and EAS Update), so that anyone can open the app by scanning a
QR code.

## If something fails

| Problem                         | What to do                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| The app cannot reach the server | Check the IP in `mobile/.env`, restart with `npx expo start -c`, and see the [README](../README.md#run-the-app-with-expo-go). |
| Nothing new on the other phone  | Pull down to refresh, or change tab and come back.                                                                            |
| **Démarrer** is greyed out      | The visit is not today: use the job already in progress.                                                                      |
| No **Laisser un avis** button   | The job is not finished, or it already has a review.                                                                          |
