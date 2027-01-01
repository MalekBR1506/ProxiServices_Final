# Untranslated texts (R29)

Status: step 1 made the list. Step 2 translated the texts of Rania's files. Step 3 translated the report
screens of Imen (see "Progress"). The other files of Imen and Malek are in open PRs: they wait for them.

This file lists the texts a user can see in `mobile/src` that are not in the i18next dictionaries
(`mobile/src/i18n/{fr,en,ar}.json`), and that would stay in one language when the app is switched to
another. It was written from `origin/develop` after PR #90 (i18n) and PR #91 (delete account) were merged,
then counted again after step 2. The files of the open PRs #104 (map), #120 (Calendrier) and #121 (admin
screens) are not in `develop` yet, so they are not in this list.

## Progress

| Step  | Owner    | Files |   Texts | State                                               |
| ----- | -------- | ----: | ------: | --------------------------------------------------- |
| 1     | everyone |    29 |     354 | listed                                              |
| 2     | Rania    |     8 |     130 | done: in `fr.json`, `en.json` and `ar.json`         |
| 2     | Rania    |     1 | (table) | done: the provider page follows the language picker |
| 3     | Imen     |     6 |      73 | done: the report screens (see "Step 3")             |
| 4     | Rania    |    11 |     124 | done: the Calendrier tab of #120 (see "Step 4")     |
| later | Imen     |    14 |     146 | to do, each file is in an open PR (section 1)       |
| later | Malek    |     1 |       5 | to do, the file is in PR #120 (section 1)           |

Done in step 2, with the screens and components that show these texts:

| File                                | Texts |
| ----------------------------------- | ----: |
| components/provider/services.ts     |    41 |
| components/account/strings.ts       |    26 |
| components/provider/profile-edit.ts |    22 |
| components/provider/location.ts     |    14 |
| components/favourites/list.ts       |     9 |
| components/provider/profile.ts      |     8 |
| components/provider/refresh.ts      |     5 |
| lib/favourites.ts                   |     5 |

Also in step 2: the trade names on these screens follow the language (they were always French), the
service prices use `formatPrice` and `formatPriceRange` from `lib/format.ts`, and the durations have their
own units per language. What is left in these files is technical: "Unexpected answer of the server" (an
error for developers, never shown).

## Step 3: the report screens

Done in step 3, in the group `reports` of the dictionaries (keys `reports.*`). The texts that already
existed are reused: `buttons.back`, `buttons.close`, `errors.network`, `admin.history.loadErrors.network` and
`admin.history.targets.report`. The French wording is the same as before; a test checks it word for word.

| File                                   | Texts |
| -------------------------------------- | ----: |
| lib/reports.ts                         |    48 |
| components/reports/ReportForm.tsx      |    11 |
| components/reports/ReportSheet.tsx     |     7 |
| app/(app)/report/[bookingId].tsx       |     5 |
| components/reports/ReportRow.tsx       |     1 |
| components/reports/ReportsSkeleton.tsx |     1 |

Also in step 3: `components/reports/ReportButton.tsx` ("Signaler un problème" on a booking) was not in the
list, because it shows texts of `lib/reports.ts`. It now uses `reportLabel(t)` and `openReportLabel(t)`. The
average time to resolve uses `formatNumber` ("1,6 j", "1.6 d"), and the minimum and maximum lengths of the
form use the plural of each language.

The helpers of `lib/reports.ts` keep their names. Each one takes the `t` of `useTranslation()` as an optional
last argument; without it, it reads the current language. `REASONS`, `REPORT_FILTERS` and `ACTION_LABELS`
read their labels in the current language. `REPORT_LABEL`, `OPEN_REPORT_LABEL` and `RESOLUTION_GOAL_TEXT`
stay as French constants, so the code of the open PRs that imports them still builds.

### Skipped: files with an open PR

These files are changed by an open PR, so step 3 did not touch them (checked with `gh pr list` and the files
of each PR on 22 December 2026). Translate them after these PRs are merged.

| File                                             | Texts | Open PRs                                |
| ------------------------------------------------ | ----: | --------------------------------------- |
| app/(admin)/reports.tsx                          |     9 | #121                                    |
| app/(client)/bookings.tsx                        |     1 | #109 #110 #114 #118                     |
| app/(provider)/_layout.tsx                       |     5 | #120                                    |
| components/bookings/BookingRow.tsx               |     1 | #108 #109 #110 #114 #116 #117 #119      |
| components/chat/ChatScreen.tsx                   |     7 | #114 #116 #117 #118                     |
| components/notifications/NotificationsScreen.tsx |     8 | #110 #114 #116 #117 #118                |
| components/ui/TextField.tsx                      |     2 | #77                                     |
| lib/booking-detail.ts                            |    14 | #108 #109 #110 #114                     |
| lib/bookings.ts                                  |    34 | #108 #109 #110 #114 #119                |
| lib/chat.ts                                      |    11 | #84 #108 #110 #114 #116 #117 #118       |
| lib/local-notifications.ts                       |     1 | #110                                    |
| lib/notification-alerts.ts                       |     1 | #110                                    |
| lib/notifications.ts                             |    11 | #108 #109 #110 #114 #116 #117 #118 #119 |
| lib/provider-bookings.ts                         |    28 | #108 #109 #110 #114 #119                |
| lib/review.ts                                    |    18 | #109                                    |

The admin "Signalements" screen (`app/(admin)/reports.tsx`, PR #121): its filters ("Tous", "Ouverts",
"En cours", "Résolus"), the load errors and the average time already follow the language, because they come
from `lib/reports.ts`. Still French: "Administration", "Signalements", "Aucun signalement" and its text,
"Délai moyen de résolution", "Réessayer", "Chargement de la suite", and "objectif : moins de 2 jours"
(`RESOLUTION_GOAL_TEXT`). After #121 is merged: pass `t` to `chipLabel`, `loadErrorMessage` and
`resolutionValue`, and replace `RESOLUTION_GOAL_TEXT` with `resolutionGoalText(t)`.

### Arabic to be read by a native speaker

Every Arabic text of step 3 (the keys `reports.*` in `ar.json`) was written without a native speaker: all of
them need a read. Check these first:

- `reports.reasonsByRole.provider.NO_SHOW`: "العميل" for the client; Tunisian users may expect "الحريف".
- `reports.actions.IN_REVIEW` "التكفّل به" and `reports.actions.RESOLVED` "وضع علامة تمّ الحل": admin buttons.
- `reports.resolution.value` "{{value}} يوم" with a decimal ("1,6 يوم"), and the six forms of
  `reports.resolution.goal`.
- `reports.validation.descriptionTooShort` and `descriptionTooLong` (six plural forms each).
- `reports.form.counterSpoken` "{{length}} من أصل {{max}} حرف": read aloud by the screen reader.
- `reports.parties` "{{reporter}} ضد {{other}}" and `reports.bookingRef` "الحجز #{{ref}}".

## How it was made

- A script read every non-test `.ts` and `.tsx` file in `mobile/src` (without `i18n/`) with the TypeScript
  parser and listed JSX text, string literals and template strings that look like a sentence or a label.
  Then each list was read by hand.
- The language of a text comes from its characters and words. Arabic letters mean Arabic, the rest is French.
- The scanner finds texts written in code. It cannot find a text that is built from pieces at run time. A
  few strings may be missed, and a few technical strings may be listed by mistake: check the line.
- The owner of a file is the person with the most commits on it in `origin/develop` (the counts are in
  brackets when more than one person wrote it). Rania and Malek appear under two names in the history: they were merged.

## Summary

| Group                                                           | Files | Texts | Missing                              | Owner               |
| --------------------------------------------------------------- | ----: | ----: | ------------------------------------ | ------------------- |
| French only, outside the dictionaries (section 1)               |    15 |   151 | en, ar                               | Imen 146, Malek 5   |
| Per-screen tables fr/en/ar, not in the dictionaries (section 2) |     5 |   462 | nothing missing, but outside i18next | Imen 111, Rania 351 |
| Place names with no Arabic spelling (section 3)                 |     3 |    72 | ar                                   | see section 3       |
| Developer screen (section 4)                                    |     2 |   120 | not for users                        | none                |

### Count per owner (section 1)

| Owner | Files | Texts |
| ----- | ----: | ----: |
| Imen  |    14 |   146 |
| Malek |     1 |     5 |

### Files of section 1

| File                                             | Kind        | Texts | Owner                   | Open PRs                                |
| ------------------------------------------------ | ----------- | ----: | ----------------------- | --------------------------------------- |
| lib/bookings.ts                                  | logic (lib) |    34 | Imen                    | #108 #109 #110 #114 #119                |
| lib/provider-bookings.ts                         | logic (lib) |    28 | Imen                    | #108 #109 #110 #114 #119                |
| lib/review.ts                                    | logic (lib) |    18 | Imen                    | #109                                    |
| lib/booking-detail.ts                            | logic (lib) |    14 | Imen                    | #108 #109 #110 #114                     |
| lib/chat.ts                                      | logic (lib) |    11 | Imen                    | #84 #108 #110 #114 #116 #117 #118       |
| lib/notifications.ts                             | logic (lib) |    11 | Imen                    | #108 #109 #110 #114 #116 #117 #118 #119 |
| app/(admin)/reports.tsx                          | screen      |     9 | Imen (Imen 2, Malek 1)  | #121                                    |
| components/notifications/NotificationsScreen.tsx | component   |     8 | Imen                    | #110 #114 #116 #117 #118                |
| components/chat/ChatScreen.tsx                   | component   |     7 | Imen                    | #114 #116 #117 #118                     |
| app/(provider)/_layout.tsx                       | screen      |     5 | Malek (Malek 2, Imen 1) | #120                                    |
| components/ui/TextField.tsx                      | component   |     2 | Imen (Imen 2, Malek 1)  | #77                                     |
| app/(client)/bookings.tsx                        | screen      |     1 | Imen (Imen 8, Malek 1)  | #109 #110 #114 #118                     |
| components/bookings/BookingRow.tsx               | component   |     1 | Imen                    | #108 #109 #110 #114 #116 #117 #119      |
| lib/local-notifications.ts                       | logic (lib) |     1 | Imen                    | #110                                    |
| lib/notification-alerts.ts                       | logic (lib) |     1 | Imen                    | #110                                    |

## Two problems found on the way (not missing texts)

### The provider page did not follow the language picker (fixed in step 2)

`components/provider/strings.ts` chose its language with `getProviderLocale()`, which did not use
`getAppLocale()`: it gave Arabic when the layout was RTL, and otherwise the language of the phone. The public
provider page (`app/(app)/provider/[id].tsx`) and the booking form that reads the same table did **not**
follow the language picker. Step 2 made `getProviderLocale()` return `getAppLocale()`, and the provider page
passes the language of `useAppLocale()`, like the other four tables.

### A bare `useTranslation()` does not refresh texts read from a module object

React Compiler is on. A component that calls `useTranslation();` without using `t`, then shows
`strings.title` from a `liveTexts` object, keeps that text from its first render: the compiler sees no value
that changes and caches the element. After a change in the picker, the text stays in the old language until
the screen is opened again. This was checked by compiling a small component with the project's compiler.

Step 2 reads the texts with the `t` of `useTranslation()` (`textsWith(t, keys)` in `i18n/live.ts`) in every
file it changed. These files still use the bare form and were not changed here: `app/(auth)/login.tsx`,
`app/(auth)/register.tsx`, `components/auth/AccountSection.tsx`, `components/ui/OfflineBanner.tsx` and
`components/ui/RouteErrorBoundary.tsx`. Check them on a phone (change the language, look at the screen
without leaving it).

## 1. French only, outside the dictionaries

Each line is `file:line`, the text, and what is missing. All are French, so English and Arabic are missing.
The line numbers are those of step 1. The report files translated in step 3 are no longer listed here.
Month and weekday names (`lib/bookings.ts`, `lib/chat.ts`) are French abbreviations built by hand and should
use `formatDate` from `lib/format.ts`. The currency "DT" and the hours "h", "min" are also fixed French.

### app/(admin)/reports.tsx

Owner: Imen (Imen 2, Malek 1). Kind: screen.

- `app/(admin)/reports.tsx:42`: "Administration": French only: missing en, ar
- `app/(admin)/reports.tsx:44`: "Signalements": French only: missing en, ar
- `app/(admin)/reports.tsx:82`: "Réessayer": French only: missing en, ar
- `app/(admin)/reports.tsx:95`: "Aucun signalement": French only: missing en, ar
- `app/(admin)/reports.tsx:99`: "Les problèmes signalés par les clients et les artisans apparaîtront ici.": French only: missing en, ar
- `app/(admin)/reports.tsx:100`: "Aucun signalement dans cette catégorie.": French only: missing en, ar
- `app/(admin)/reports.tsx:114`: "Réessayer": French only: missing en, ar
- `app/(admin)/reports.tsx:118`: "Chargement de la suite": French only: missing en, ar
- `app/(admin)/reports.tsx:125`: "Délai moyen de résolution": French only: missing en, ar

### app/(client)/bookings.tsx

Owner: Imen (Imen 8, Malek 1). Kind: screen.

- `app/(client)/bookings.tsx:71`: "Réservations": French only: missing en, ar

### app/(provider)/_layout.tsx

Owner: Malek (Malek 2, Imen 1). Kind: screen.

- `app/(provider)/_layout.tsx:8`: "Demandes": French only: missing en, ar
- `app/(provider)/_layout.tsx:9`: "Agenda": French only: missing en, ar
- `app/(provider)/_layout.tsx:10`: "Services": French only: missing en, ar
- `app/(provider)/_layout.tsx:11`: "Alertes": French only: missing en, ar
- `app/(provider)/_layout.tsx:12`: "Profil": French only: missing en, ar

### components/bookings/BookingRow.tsx

Owner: Imen. Kind: component.

- `components/bookings/BookingRow.tsx:67`: "{…}. Voir le détail": French only: missing en, ar

### components/chat/ChatScreen.tsx

Owner: Imen. Kind: component.

- `components/chat/ChatScreen.tsx:65`: "Retour": French only: missing en, ar
- `components/chat/ChatScreen.tsx:94`: "Chargement de la discussion": French only: missing en, ar
- `components/chat/ChatScreen.tsx:102`: "Aucun message": French only: missing en, ar
- `components/chat/ChatScreen.tsx:103`: "Écrivez le premier message.": French only: missing en, ar
- `components/chat/ChatScreen.tsx:143`: "Votre message": French only: missing en, ar
- `components/chat/ChatScreen.tsx:144`: "Votre message": French only: missing en, ar
- `components/chat/ChatScreen.tsx:170`: "Envoyer": French only: missing en, ar

### components/notifications/NotificationsScreen.tsx

Owner: Imen. Kind: component.

- `components/notifications/NotificationsScreen.tsx:13`: "Impossible de marquer la notification comme lue. Réessayez.": French only: missing en, ar
- `components/notifications/NotificationsScreen.tsx:14`: "Impossible de tout marquer comme lu. Réessayez.": French only: missing en, ar
- `components/notifications/NotificationsScreen.tsx:51`: "Notifications": French only: missing en, ar
- `components/notifications/NotificationsScreen.tsx:55`: "Tout marquer comme lu": French only: missing en, ar
- `components/notifications/NotificationsScreen.tsx:67`: "Chargement des notifications": French only: missing en, ar
- `components/notifications/NotificationsScreen.tsx:74`: "Aucune notification": French only: missing en, ar
- `components/notifications/NotificationsScreen.tsx:75`: "Les nouvelles de vos réservations apparaîtront ici.": French only: missing en, ar
- `components/notifications/NotificationsScreen.tsx:83`: "Chargement de la suite": French only: missing en, ar

### components/ui/TextField.tsx

Owner: Imen (Imen 2, Malek 1). Kind: component.

- `components/ui/TextField.tsx:48`: "Afficher le mot de passe": French only: missing en, ar
- `components/ui/TextField.tsx:49`: "Masquer le mot de passe": French only: missing en, ar

### lib/booking-detail.ts

Owner: Imen. Kind: logic (lib).

- `lib/booking-detail.ts:54`: "Demande envoyée": French only: missing en, ar
- `lib/booking-detail.ts:55`: "Demande acceptée": French only: missing en, ar
- `lib/booking-detail.ts:56`: "Travail démarré": French only: missing en, ar
- `lib/booking-detail.ts:57`: "Travail terminé": French only: missing en, ar
- `lib/booking-detail.ts:65`: "Le numéro s’affiche après acceptation.": French only: missing en, ar
- `lib/booking-detail.ts:82`: "Demande refusée": French only: missing en, ar
- `lib/booking-detail.ts:82`: "Réservation annulée": French only: missing en, ar
- `lib/booking-detail.ts:124`: "Détail de la réservation": French only: missing en, ar
- `lib/booking-detail.ts:125`: "Chargement de la réservation": French only: missing en, ar
- `lib/booking-detail.ts:135`: "Ouvrir la carte": French only: missing en, ar
- `lib/booking-detail.ts:136`: "À venir": French only: missing en, ar
- `lib/booking-detail.ts:137`: "Impossible d'ouvrir cette application sur ce téléphone.": French only: missing en, ar
- `lib/booking-detail.ts:144`: "Voir le détail de la réservation de {…}": French only: missing en, ar
- `lib/booking-detail.ts:149`: "Cette réservation est introuvable.": French only: missing en, ar

### lib/bookings.ts

Owner: Imen. Kind: logic (lib).

- `lib/bookings.ts:56`: "En attente": French only: missing en, ar
- `lib/bookings.ts:57`: "Acceptée": French only: missing en, ar
- `lib/bookings.ts:58`: "En cours": French only: missing en, ar
- `lib/bookings.ts:59`: "Terminée": French only: missing en, ar
- `lib/bookings.ts:60`: "Refusée": French only: missing en, ar
- `lib/bookings.ts:61`: "Annulée": French only: missing en, ar
- `lib/bookings.ts:83`: "À venir": French only: missing en, ar
- `lib/bookings.ts:84`: "Terminées": French only: missing en, ar
- `lib/bookings.ts:85`: "Annulées": French only: missing en, ar
- `lib/bookings.ts:101`: "Aucune réservation à venir": French only: missing en, ar
- `lib/bookings.ts:102`: "Vos prochaines réservations apparaîtront ici.": French only: missing en, ar
- `lib/bookings.ts:105`: "Aucune réservation terminée": French only: missing en, ar
- `lib/bookings.ts:106`: "Les interventions terminées apparaîtront ici.": French only: missing en, ar
- `lib/bookings.ts:109`: "Aucune réservation annulée": French only: missing en, ar
- `lib/bookings.ts:110`: "Les réservations annulées ou refusées apparaîtront ici.": French only: missing en, ar
- `lib/bookings.ts:117`: "févr.": French only: missing en, ar
- `lib/bookings.ts:123`: "août": French only: missing en, ar
- `lib/bookings.ts:127`: "déc.": French only: missing en, ar
- `lib/bookings.ts:141`: "Service à préciser": French only: missing en, ar
- `lib/bookings.ts:152`: "{…} - {…} DT": French only: missing en, ar
- `lib/bookings.ts:153`: "{…} DT": French only: missing en, ar
- `lib/bookings.ts:178`: "Chargement des réservations": French only: missing en, ar
- `lib/bookings.ts:179`: "Filtrer les réservations": French only: missing en, ar
- `lib/bookings.ts:195`: "Annuler la réservation": French only: missing en, ar
- `lib/bookings.ts:196`: "Garder la réservation": French only: missing en, ar
- `lib/bookings.ts:197`: "Annuler cette réservation ?": French only: missing en, ar
- `lib/bookings.ts:198`: "Réservation annulée.": French only: missing en, ar
- `lib/bookings.ts:208`: "Cette réservation ne peut plus être annulée.": French only: missing en, ar
- `lib/bookings.ts:209`: "Réservation introuvable.": French only: missing en, ar
- `lib/bookings.ts:229`: "Laisser un avis": French only: missing en, ar
- `lib/bookings.ts:232`: "{…} pour {…}": French only: missing en, ar
- `lib/bookings.ts:238`: "Aucune réservation": French only: missing en, ar
- `lib/bookings.ts:239`: "Vos réservations apparaîtront ici.": French only: missing en, ar
- `lib/bookings.ts:240`: "Trouver un artisan": French only: missing en, ar

### lib/chat.ts

Owner: Imen. Kind: logic (lib).

- `lib/chat.ts:55`: "La discussion ouvrira quand la demande sera acceptée.": French only: missing en, ar
- `lib/chat.ts:57`: "Demande refusée. La discussion est en lecture seule.": French only: missing en, ar
- `lib/chat.ts:59`: "Réservation annulée. La discussion est en lecture seule.": French only: missing en, ar
- `lib/chat.ts:61`: "Intervention terminée. La discussion est en lecture seule.": French only: missing en, ar
- `lib/chat.ts:63`: "La discussion est en lecture seule.": French only: missing en, ar
- `lib/chat.ts:79`: "févr.": French only: missing en, ar
- `lib/chat.ts:85`: "août": French only: missing en, ar
- `lib/chat.ts:89`: "déc.": French only: missing en, ar
- `lib/chat.ts:184`: "Envoyer un message à {…}": French only: missing en, ar
- `lib/chat.ts:186`: "message non lu": French only: missing en, ar
- `lib/chat.ts:186`: "messages non lus": French only: missing en, ar

### lib/local-notifications.ts

Owner: Imen. Kind: logic (lib).

- `lib/local-notifications.ts:28`: "Réservations et avis": French only: missing en, ar

### lib/notification-alerts.ts

Owner: Imen. Kind: logic (lib).

- `lib/notification-alerts.ts:31`: "Vous avez {…} nouvelles notifications.": French only: missing en, ar

### lib/notifications.ts

Owner: Imen. Kind: logic (lib).

- `lib/notifications.ts:51`: "Nouvelle demande": French only: missing en, ar
- `lib/notifications.ts:52`: "Réservation acceptée": French only: missing en, ar
- `lib/notifications.ts:53`: "Réservation refusée": French only: missing en, ar
- `lib/notifications.ts:54`: "Intervention commencée": French only: missing en, ar
- `lib/notifications.ts:55`: "Intervention terminée": French only: missing en, ar
- `lib/notifications.ts:56`: "Réservation annulée": French only: missing en, ar
- `lib/notifications.ts:57`: "Nouvel avis": French only: missing en, ar
- `lib/notifications.ts:58`: "Nouveau message": French only: missing en, ar
- `lib/notifications.ts:104`: "non lue": French only: missing en, ar
- `lib/notifications.ts:104`: "non lues": French only: missing en, ar
- `lib/notifications.ts:160`: "Non lue.": French only: missing en, ar

### lib/provider-bookings.ts

Owner: Imen. Kind: logic (lib).

- `lib/provider-bookings.ts:84`: "Nouvelles demandes": French only: missing en, ar
- `lib/provider-bookings.ts:85`: "Travaux en cours": French only: missing en, ar
- `lib/provider-bookings.ts:87`: "Chargement des demandes": French only: missing en, ar
- `lib/provider-bookings.ts:89`: "Aucune demande pour le moment": French only: missing en, ar
- `lib/provider-bookings.ts:90`: "Les nouvelles demandes de vos clients apparaîtront ici.": French only: missing en, ar
- `lib/provider-bookings.ts:92`: "Aucune nouvelle demande.": French only: missing en, ar
- `lib/provider-bookings.ts:95`: "Où": French only: missing en, ar
- `lib/provider-bookings.ts:119`: "Demande acceptée.": French only: missing en, ar
- `lib/provider-bookings.ts:120`: "Demande refusée.": French only: missing en, ar
- `lib/provider-bookings.ts:121`: "Refuser cette demande ?": French only: missing en, ar
- `lib/provider-bookings.ts:122`: "Garder la demande": French only: missing en, ar
- `lib/provider-bookings.ts:125`: "{…} la demande de {…}": French only: missing en, ar
- `lib/provider-bookings.ts:129`: "{…} la demande de {…}": French only: missing en, ar
- `lib/provider-bookings.ts:140`: "Cette demande a déjà été traitée.": French only: missing en, ar
- `lib/provider-bookings.ts:141`: "Demande introuvable.": French only: missing en, ar
- `lib/provider-bookings.ts:170`: "Vous pourrez démarrer le jour du rendez-vous.": French only: missing en, ar
- `lib/provider-bookings.ts:176`: "Démarrer": French only: missing en, ar
- `lib/provider-bookings.ts:178`: "Travail démarré.": French only: missing en, ar
- `lib/provider-bookings.ts:179`: "Travail terminé.": French only: missing en, ar
- `lib/provider-bookings.ts:180`: "Démarrer ce travail ?": French only: missing en, ar
- `lib/provider-bookings.ts:181`: "Terminer ce travail ?": French only: missing en, ar
- `lib/provider-bookings.ts:182`: "Pas maintenant": French only: missing en, ar
- `lib/provider-bookings.ts:200`: "{…} le travail de {…}": French only: missing en, ar
- `lib/provider-bookings.ts:208`: "Ce travail a déjà changé de statut.": French only: missing en, ar
- `lib/provider-bookings.ts:209`: "Travail introuvable.": French only: missing en, ar
- `lib/provider-bookings.ts:242`: "En attente": French only: missing en, ar
- `lib/provider-bookings.ts:243`: "En cours": French only: missing en, ar
- `lib/provider-bookings.ts:244`: "Ce mois-ci": French only: missing en, ar

### lib/review.ts

Owner: Imen. Kind: logic (lib).

- `lib/review.ts:17`: "Laisser un avis": French only: missing en, ar
- `lib/review.ts:19`: "Chargement de la réservation": French only: missing en, ar
- `lib/review.ts:20`: "Votre note": French only: missing en, ar
- `lib/review.ts:21`: "Votre commentaire": French only: missing en, ar
- `lib/review.ts:22`: "Comment s’est passée l’intervention ?": French only: missing en, ar
- `lib/review.ts:23`: "Publier mon avis": French only: missing en, ar
- `lib/review.ts:24`: "Merci pour votre avis.": French only: missing en, ar
- `lib/review.ts:25`: "Choisissez une note de 1 à 5 étoiles.": French only: missing en, ar
- `lib/review.ts:26`: "Écrivez un commentaire.": French only: missing en, ar
- `lib/review.ts:27`: "{…} caractères au maximum.": French only: missing en, ar
- `lib/review.ts:28`: "Avis indisponible": French only: missing en, ar
- `lib/review.ts:29`: "Vous avez déjà donné votre avis sur cette réservation.": French only: missing en, ar
- `lib/review.ts:30`: "Vous pourrez donner votre avis une fois l’intervention terminée.": French only: missing en, ar
- `lib/review.ts:31`: "Réservation introuvable.": French only: missing en, ar
- `lib/review.ts:35`: "{…} {…} sur 5": French only: missing en, ar
- `lib/review.ts:35`: "étoile": French only: missing en, ar
- `lib/review.ts:35`: "étoiles": French only: missing en, ar
- `lib/review.ts:41`: "Note {…} sur 5": French only: missing en, ar

## 2. Per-screen tables with fr, en and ar

These files hold a French, English and Arabic version of every text, enforced by the type
`Record<AppLocale, ...>`, and choose with `getAppLocale()` (which follows the language picker). No language
is missing. They are listed because they are not in the dictionaries, so they are translated and reviewed
apart from the rest. Moving them into `fr.json`, `en.json` and `ar.json` is a separate choice for the team.

| File                                | Texts found | Owner                   | Note                                                    |
| ----------------------------------- | ----------: | ----------------------- | ------------------------------------------------------- |
| components/booking/strings.ts       |         111 | Imen                    |                                                         |
| components/home/strings.ts          |          73 | Rania                   | has a fixed HOME_LOCALE = fr-FR, check where it is used |
| components/provider/strings.ts      |         119 | Rania (Rania 5, Imen 2) | follows the language picker since step 2                |
| components/search/screen-strings.ts |         120 | Rania                   |                                                         |
| components/search/strings.ts        |          39 | Rania                   |                                                         |

## 3. Place names

These are proper nouns written in Latin letters only. There is no Arabic spelling, so the Arabic app shows
Latin names. This is a decision to take (an `ar` name per delegation), not a typo.

- `components/home/placeholders.ts`: 1 names (Rania), for example "Ben Arous"
- `components/search/delegations.ts`: 36 names (Rania), for example "Ben Arous", "Tunis", "Le Bardo"
- `lib/delegations.ts`: 35 names (Rania), for example "Tunis", "Le Bardo", "La Marsa"

## 4. Developer screen, not for users

- `app/(app)/ui-kit.tsx`: 119 texts in French and English, no Arabic. It is the UI-kit test page.
- `app/(client)/profile.tsx:23`: the "UI kit (dev)" button that opens it.

Decision needed: leave it untranslated (dev only) or hide it in production builds.

## Left out on purpose

Error messages for developers in `lib/api.ts` (English, not shown as is), "must be used inside" errors,
`EXPO_PUBLIC_API_URL`, route-group names, theme gradients and shadows, the app name "ProxiService", the
internal key `auth.requestErrors.field.name`, the tab-bar titles of `(client)/_layout.tsx` (already fr/en/ar),
and tests.

## Step 4: the Calendrier tab

The Calendrier tab of a provider came with PR #120, after the list was made. Its texts are now in the
dictionaries: `provider.calendar` (hours and days off, 49 texts), `provider.agenda` (the month, the day
and the statuses, 29 texts) and `provider.dates` (the names of the days and months, 46 texts). The month
names in Arabic are the ones used in Tunisia (جانفي، فيفري... ديسمبر), the same as the provider page. The
numbers, the years and the hours keep Latin digits. The files: `components/provider/calendar.ts`,
`components/provider/agenda.ts`, `lib/schedule.ts`, `lib/agenda.ts` and the six components and the screen
that show them. Tested in `__tests__/provider-calendar-i18n.test.ts`.
