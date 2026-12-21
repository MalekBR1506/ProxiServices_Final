# Untranslated texts (R29, step 1)

Status: a list only. Nothing has been translated yet.

This file lists the texts a user can see in `mobile/src` that are not in the i18next dictionaries
(`mobile/src/i18n/{fr,en,ar}.json`), and that would stay in one language when the app is switched to
another. It was written from `origin/develop` after PR #90 (i18n) and PR #91 (delete account) were merged.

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

| Group                                                           | Files | Texts | Missing                              | Owner                        |
| --------------------------------------------------------------- | ----: | ----: | ------------------------------------ | ---------------------------- |
| French only, outside the dictionaries (section 1)               |    29 |   354 | en, ar                               | Imen 219, Malek 5, Rania 130 |
| Per-screen tables fr/en/ar, not in the dictionaries (section 2) |     5 |   462 | nothing missing, but outside i18next | Imen 111, Rania 351          |
| Place names with no Arabic spelling (section 3)                 |     3 |    72 | ar                                   | see section 3                |
| Developer screen (section 4)                                    |     2 |   120 | not for users                        | none                         |

### Count per owner (section 1)

| Owner | Files | Texts |
| ----- | ----: | ----: |
| Imen  |    20 |   219 |
| Rania |     8 |   130 |
| Malek |     1 |     5 |

### Files of section 1

| File                                             | Kind        | Texts | Owner                   |
| ------------------------------------------------ | ----------- | ----: | ----------------------- |
| lib/reports.ts                                   | logic (lib) |    48 | Imen                    |
| components/provider/services.ts                  | component   |    41 | Rania                   |
| lib/bookings.ts                                  | logic (lib) |    34 | Imen                    |
| lib/provider-bookings.ts                         | logic (lib) |    28 | Imen                    |
| components/account/strings.ts                    | component   |    26 | Rania                   |
| components/provider/profile-edit.ts              | component   |    22 | Rania                   |
| lib/review.ts                                    | logic (lib) |    18 | Imen                    |
| components/provider/location.ts                  | component   |    14 | Rania                   |
| lib/booking-detail.ts                            | logic (lib) |    14 | Imen                    |
| components/reports/ReportForm.tsx                | component   |    11 | Imen                    |
| lib/chat.ts                                      | logic (lib) |    11 | Imen                    |
| lib/notifications.ts                             | logic (lib) |    11 | Imen                    |
| app/(admin)/reports.tsx                          | screen      |     9 | Imen (Imen 2, Malek 1)  |
| components/favourites/list.ts                    | component   |     9 | Rania                   |
| components/notifications/NotificationsScreen.tsx | component   |     8 | Imen                    |
| components/provider/profile.ts                   | component   |     8 | Rania                   |
| components/chat/ChatScreen.tsx                   | component   |     7 | Imen                    |
| components/reports/ReportSheet.tsx               | component   |     7 | Imen                    |
| app/(app)/report/[bookingId].tsx                 | screen      |     5 | Imen                    |
| app/(provider)/_layout.tsx                       | screen      |     5 | Malek (Malek 2, Imen 1) |
| components/provider/refresh.ts                   | component   |     5 | Rania                   |
| lib/favourites.ts                                | logic (lib) |     5 | Rania                   |
| components/ui/TextField.tsx                      | component   |     2 | Imen (Imen 2, Malek 1)  |
| app/(client)/bookings.tsx                        | screen      |     1 | Imen (Imen 8, Malek 1)  |
| components/bookings/BookingRow.tsx               | component   |     1 | Imen                    |
| components/reports/ReportRow.tsx                 | component   |     1 | Imen                    |
| components/reports/ReportsSkeleton.tsx           | component   |     1 | Imen                    |
| lib/local-notifications.ts                       | logic (lib) |     1 | Imen                    |
| lib/notification-alerts.ts                       | logic (lib) |     1 | Imen                    |

## A bug found on the way (not a missing text)

`components/provider/strings.ts` chooses its language with `getProviderLocale()`. It does not use
`getAppLocale()`: it returns Arabic when the layout is RTL, and otherwise the language of the phone. The file
says this is temporary. Result: the provider profile, services and location screens do **not** follow the
language picker. A phone set to English shows English even if the user picked French in the app. The fix is to
use `getAppLocale()`. The other four tables already do.

## 1. French only, outside the dictionaries

Each line is `file:line`, the text, and what is missing. All are French, so English and Arabic are missing.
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

### app/(app)/report/[bookingId].tsx

Owner: Imen. Kind: screen.

- `app/(app)/report/[bookingId].tsx:24`: "Retour": French only: missing en, ar
- `app/(app)/report/[bookingId].tsx:47`: "Signaler un problème": French only: missing en, ar
- `app/(app)/report/[bookingId].tsx:56`: "Réservation introuvable": French only: missing en, ar
- `app/(app)/report/[bookingId].tsx:57`: "Ouvrez le signalement depuis une de vos réservations.": French only: missing en, ar
- `app/(app)/report/[bookingId].tsx:58`: "Retour": French only: missing en, ar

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

### components/account/strings.ts

Owner: Rania. Kind: component.

- `components/account/strings.ts:4`: "Supprimer mon compte": French only: missing en, ar
- `components/account/strings.ts:5`: "Supprimer mon compte": French only: missing en, ar
- `components/account/strings.ts:7`: "Cette action est définitive. Elle ne peut pas être annulée.": French only: missing en, ar
- `components/account/strings.ts:8`: "Ce qui est effacé": French only: missing en, ar
- `components/account/strings.ts:10`: "Votre nom, votre e-mail et votre numéro de téléphone": French only: missing en, ar
- `components/account/strings.ts:11`: "Votre présentation et votre photo": French only: missing en, ar
- `components/account/strings.ts:12`: "Vos conversations avec le chatbot": French only: missing en, ar
- `components/account/strings.ts:13`: "Vos notifications": French only: missing en, ar
- `components/account/strings.ts:15`: "Ce qui est conservé": French only: missing en, ar
- `components/account/strings.ts:16`: "Vos réservations et vos avis, affichés sous le nom « Utilisateur supprimé »": French only: missing en, ar
- `components/account/strings.ts:19`: "Vos réservations à venir (en attente ou acceptées) sont annulées.": French only: missing en, ar
- `components/account/strings.ts:20`: "Si vous êtes artisan, votre profil n’apparaît plus dans la recherche.": French only: missing en, ar
- `components/account/strings.ts:21`: "Vous ne pourrez plus vous connecter avec ce compte.": French only: missing en, ar
- `components/account/strings.ts:23`: "Mot de passe": French only: missing en, ar
- `components/account/strings.ts:24`: "Entrez votre mot de passe pour confirmer.": French only: missing en, ar
- `components/account/strings.ts:25`: "Votre mot de passe": French only: missing en, ar
- `components/account/strings.ts:26`: "Afficher le mot de passe": French only: missing en, ar
- `components/account/strings.ts:27`: "Masquer le mot de passe": French only: missing en, ar
- `components/account/strings.ts:28`: "Entrez votre mot de passe": French only: missing en, ar
- `components/account/strings.ts:29`: "Mot de passe incorrect": French only: missing en, ar
- `components/account/strings.ts:30`: "Supprimer mon compte": French only: missing en, ar
- `components/account/strings.ts:31`: "Supprimer définitivement ?": French only: missing en, ar
- `components/account/strings.ts:33`: "Votre compte sera supprimé et vous serez déconnecté. Il ne sera pas possible de revenir en arrière.": French only: missing en, ar
- `components/account/strings.ts:34`: "Oui, supprimer mon compte": French only: missing en, ar
- `components/account/strings.ts:37`: "Votre compte a été supprimé.": French only: missing en, ar
- `components/account/strings.ts:38`: "Un compte administrateur ne peut pas être supprimé ici.": French only: missing en, ar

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

### components/favourites/list.ts

Owner: Rania. Kind: component.

- `components/favourites/list.ts:11`: "Mes favoris": French only: missing en, ar
- `components/favourites/list.ts:12`: "Mes favoris": French only: missing en, ar
- `components/favourites/list.ts:14`: "Chargement de vos favoris": French only: missing en, ar
- `components/favourites/list.ts:15`: "Favoris indisponibles": French only: missing en, ar
- `components/favourites/list.ts:16`: "Aucun favori pour le moment": French only: missing en, ar
- `components/favourites/list.ts:17`: "Touchez le cœur d'un artisan pour le retrouver ici.": French only: missing en, ar
- `components/favourites/list.ts:18`: "Chercher un artisan": French only: missing en, ar
- `components/favourites/list.ts:19`: "La liste n'a pas pu être actualisée.": French only: missing en, ar
- `components/favourites/list.ts:20`: "Seul un client a des favoris.": French only: missing en, ar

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

### components/provider/location.ts

Owner: Rania. Kind: component.

- `components/provider/location.ts:13`: "Choisir sur la carte": French only: missing en, ar
- `components/provider/location.ts:14`: "Aucune position choisie pour l'instant.": French only: missing en, ar
- `components/provider/location.ts:15`: "Choisir ma position": French only: missing en, ar
- `components/provider/location.ts:17`: "Touchez la carte pour placer le repère, ou déplacez-le.": French only: missing en, ar
- `components/provider/location.ts:18`: "Position choisie": French only: missing en, ar
- `components/provider/location.ts:19`: "Confirmer cette position": French only: missing en, ar
- `components/provider/location.ts:20`: "Ma position": French only: missing en, ar
- `components/provider/location.ts:21`: "Recherche de votre position…": French only: missing en, ar
- `components/provider/location.ts:22`: "Carte de choix de la position": French only: missing en, ar
- `components/provider/location.ts:23`: "Votre position": French only: missing en, ar
- `components/provider/location.ts:24`: "Cette position est invalide. Choisissez un autre point sur la carte.": French only: missing en, ar
- `components/provider/location.ts:26`: "Vous avez refusé l'accès à la position. Touchez la carte pour placer le repère vous-même.": French only: missing en, ar
- `components/provider/location.ts:28`: "L'accès à la position est bloqué. Autorisez-le dans les réglages du téléphone, ou touchez la carte.": French only: missing en, ar
- `components/provider/location.ts:29`: "Votre position n'a pas pu être trouvée. Réessayez, ou touchez la carte.": French only: missing en, ar

### components/provider/profile-edit.ts

Owner: Rania. Kind: component.

- `components/provider/profile-edit.ts:47`: "Modifier mon profil": French only: missing en, ar
- `components/provider/profile-edit.ts:49`: "Modifier mon profil": French only: missing en, ar
- `components/provider/profile-edit.ts:50`: "Présentation": French only: missing en, ar
- `components/provider/profile-edit.ts:51`: "Parlez de votre expérience et de vos méthodes.": French only: missing en, ar
- `components/provider/profile-edit.ts:52`: "Téléphone": French only: missing en, ar
- `components/provider/profile-edit.ts:53`: "Zone d'intervention": French only: missing en, ar
- `components/provider/profile-edit.ts:54`: "Choisir une zone": French only: missing en, ar
- `components/provider/profile-edit.ts:55`: "Choisir votre zone d'intervention": French only: missing en, ar
- `components/provider/profile-edit.ts:57`: "Métiers": French only: missing en, ar
- `components/provider/profile-edit.ts:58`: "Chargement des métiers": French only: missing en, ar
- `components/provider/profile-edit.ts:59`: "Métiers indisponibles": French only: missing en, ar
- `components/provider/profile-edit.ts:62`: "Profil mis à jour.": French only: missing en, ar
- `components/provider/profile-edit.ts:63`: "Aucune modification à enregistrer.": French only: missing en, ar
- `components/provider/profile-edit.ts:64`: "La présentation ne peut pas dépasser {…} caractères.": French only: missing en, ar
- `components/provider/profile-edit.ts:65`: "Saisissez votre numéro de téléphone.": French only: missing en, ar
- `components/provider/profile-edit.ts:66`: "Numéro invalide : 8 chiffres, qui commencent par 2 à 9.": French only: missing en, ar
- `components/provider/profile-edit.ts:67`: "Choisissez votre zone d’intervention.": French only: missing en, ar
- `components/provider/profile-edit.ts:68`: "Cette zone n’est pas dans la liste.": French only: missing en, ar
- `components/provider/profile-edit.ts:69`: "Choisissez au moins un métier.": French only: missing en, ar
- `components/provider/profile-edit.ts:70`: "Un des métiers choisis n’existe plus. Rechargez la liste.": French only: missing en, ar
- `components/provider/profile-edit.ts:71`: "Votre profil artisan est introuvable. Contactez le support.": French only: missing en, ar
- `components/provider/profile-edit.ts:72`: "Seul un artisan peut modifier ce profil.": French only: missing en, ar

### components/provider/profile.ts

Owner: Rania. Kind: component.

- `components/provider/profile.ts:80`: "Chargement de votre profil": French only: missing en, ar
- `components/provider/profile.ts:81`: "Profil indisponible": French only: missing en, ar
- `components/provider/profile.ts:82`: "Votre profil artisan est introuvable. Contactez le support.": French only: missing en, ar
- `components/provider/profile.ts:83`: "Présentation": French only: missing en, ar
- `components/provider/profile.ts:84`: "Vous n'avez pas encore écrit de présentation.": French only: missing en, ar
- `components/provider/profile.ts:85`: "Métiers": French only: missing en, ar
- `components/provider/profile.ts:86`: "Aucun métier n'est choisi pour l'instant.": French only: missing en, ar
- `components/provider/profile.ts:87`: "Zone d'intervention": French only: missing en, ar

### components/provider/refresh.ts

Owner: Rania. Kind: component.

- `components/provider/refresh.ts:5`: "Le profil n'a pas pu être actualisé.": French only: missing en, ar
- `components/provider/refresh.ts:6`: "La liste n'a pas pu être actualisée.": French only: missing en, ar
- `components/provider/refresh.ts:7`: "Aucun service pour le moment": French only: missing en, ar
- `components/provider/refresh.ts:8`: "Ajoutez votre premier service pour que les clients le voient.": French only: missing en, ar
- `components/provider/refresh.ts:9`: "Ajouter un service": French only: missing en, ar

### components/provider/services.ts

Owner: Rania. Kind: component.

- `components/provider/services.ts:28`: "Mes services": French only: missing en, ar
- `components/provider/services.ts:29`: "Chargement de vos services": French only: missing en, ar
- `components/provider/services.ts:30`: "Services indisponibles": French only: missing en, ar
- `components/provider/services.ts:31`: "Ajouter un service": French only: missing en, ar
- `components/provider/services.ts:32`: "Nouveau service": French only: missing en, ar
- `components/provider/services.ts:33`: "Modifier le service": French only: missing en, ar
- `components/provider/services.ts:38`: "Réparation de fuite": French only: missing en, ar
- `components/provider/services.ts:40`: "Ce que comprend ce service (facultatif).": French only: missing en, ar
- `components/provider/services.ts:41`: "Métier": French only: missing en, ar
- `components/provider/services.ts:42`: "Choisir un métier": French only: missing en, ar
- `components/provider/services.ts:43`: "Choisir un métier": French only: missing en, ar
- `components/provider/services.ts:44`: "Prix minimum": French only: missing en, ar
- `components/provider/services.ts:45`: "Prix maximum": French only: missing en, ar
- `components/provider/services.ts:46`: "En dinars (DT), facultatif.": French only: missing en, ar
- `components/provider/services.ts:47`: "Durée (minutes)": French only: missing en, ar
- `components/provider/services.ts:50`: "Service ajouté.": French only: missing en, ar
- `components/provider/services.ts:51`: "Service modifié.": French only: missing en, ar
- `components/provider/services.ts:52`: "Service supprimé.": French only: missing en, ar
- `components/provider/services.ts:53`: "Supprimer ce service ?": French only: missing en, ar
- `components/provider/services.ts:55`: "« {…} » sera supprimé. Les réservations déjà faites sont conservées.": French only: missing en, ar
- `components/provider/services.ts:58`: "Le titre doit avoir entre {…} et {…} caractères.": French only: missing en, ar
- `components/provider/services.ts:59`: "La description ne peut pas dépasser {…} caractères.": French only: missing en, ar
- `components/provider/services.ts:60`: "Choisissez un métier.": French only: missing en, ar
- `components/provider/services.ts:61`: "Ce métier n'existe plus. Fermez et rouvrez le formulaire.": French only: missing en, ar
- `components/provider/services.ts:62`: "Saisissez un prix en dinars, avec 3 décimales au plus (par exemple 40 ou 40,5).": French only: missing en, ar
- `components/provider/services.ts:63`: "Le prix doit être supérieur à 0.": French only: missing en, ar
- `components/provider/services.ts:64`: "Ce prix est trop élevé.": French only: missing en, ar
- `components/provider/services.ts:65`: "Le prix maximum doit être au moins égal au prix minimum.": French only: missing en, ar
- `components/provider/services.ts:66`: "Saisissez un nombre entier de minutes, supérieur à 0.": French only: missing en, ar
- `components/provider/services.ts:67`: "Ce service n'existe plus. La liste va se recharger.": French only: missing en, ar
- `components/provider/services.ts:68`: "Seul un artisan peut gérer ses services.": French only: missing en, ar
- `components/provider/services.ts:69`: "Votre profil artisan est introuvable. Contactez le support.": French only: missing en, ar
- `components/provider/services.ts:70`: "Prix sur demande": French only: missing en, ar
- `components/provider/services.ts:71`: "Les métiers ne sont pas disponibles. Réessayez.": French only: missing en, ar
- `components/provider/services.ts:268`: "{…} DT": French only: missing en, ar
- `components/provider/services.ts:268`: "{…} – {…} DT": French only: missing en, ar
- `components/provider/services.ts:270`: "À partir de {…} DT": French only: missing en, ar
- `components/provider/services.ts:270`: "Jusqu'à {…} DT": French only: missing en, ar
- `components/provider/services.ts:276`: "{…} min": French only: missing en, ar
- `components/provider/services.ts:279`: "{…} h": French only: missing en, ar
- `components/provider/services.ts:279`: "{…} h {…}": French only: missing en, ar

### components/reports/ReportForm.tsx

Owner: Imen. Kind: component.

- `components/reports/ReportForm.tsx:46`: "Signalement envoyé": French only: missing en, ar
- `components/reports/ReportForm.tsx:53`: "Choisissez un motif.": French only: missing en, ar
- `components/reports/ReportForm.tsx:74`: "Merci, votre signalement est envoyé": French only: missing en, ar
- `components/reports/ReportForm.tsx:77`: "Un administrateur va l&apos;examiner. Vous serez contacté si besoin.": French only: missing en, ar
- `components/reports/ReportForm.tsx:79`: "Retour": French only: missing en, ar
- `components/reports/ReportForm.tsx:88`: "Motif": French only: missing en, ar
- `components/reports/ReportForm.tsx:89`: "Choisir un motif": French only: missing en, ar
- `components/reports/ReportForm.tsx:102`: "Décrivez le problème": French only: missing en, ar
- `components/reports/ReportForm.tsx:103`: "Que s'est-il passé ?": French only: missing en, ar
- `components/reports/ReportForm.tsx:117`: "{…} caractères sur {…}": French only: missing en, ar
- `components/reports/ReportForm.tsx:134`: "Envoyer le signalement": French only: missing en, ar

### components/reports/ReportRow.tsx

Owner: Imen. Kind: component.

- `components/reports/ReportRow.tsx:29`: "Ouvre le signalement": French only: missing en, ar

### components/reports/ReportSheet.tsx

Owner: Imen. Kind: component.

- `components/reports/ReportSheet.tsx:40`: "Signalement": French only: missing en, ar
- `components/reports/ReportSheet.tsx:40`: "Fermer": French only: missing en, ar
- `components/reports/ReportSheet.tsx:78`: "Signalement mis à jour": French only: missing en, ar
- `components/reports/ReportSheet.tsx:111`: "Note de l&apos;administrateur": French only: missing en, ar
- `components/reports/ReportSheet.tsx:119`: "Ce signalement est clos : il ne peut plus être modifié.": French only: missing en, ar
- `components/reports/ReportSheet.tsx:124`: "Note (facultative)": French only: missing en, ar
- `components/reports/ReportSheet.tsx:130`: "Par exemple : artisan rappelé, problème réglé": French only: missing en, ar

### components/reports/ReportsSkeleton.tsx

Owner: Imen. Kind: component.

- `components/reports/ReportsSkeleton.tsx:11`: "Chargement des signalements": French only: missing en, ar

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

### lib/favourites.ts

Owner: Rania. Kind: logic (lib).

- `lib/favourites.ts:186`: "Ajouter {…} aux favoris": French only: missing en, ar
- `lib/favourites.ts:187`: "Retirer {…} des favoris": French only: missing en, ar
- `lib/favourites.ts:188`: "Impossible d'ajouter ce prestataire aux favoris. Réessayez.": French only: missing en, ar
- `lib/favourites.ts:189`: "Impossible de retirer ce prestataire des favoris. Réessayez.": French only: missing en, ar
- `lib/favourites.ts:190`: "Ce prestataire n'est plus disponible.": French only: missing en, ar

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

### lib/reports.ts

Owner: Imen. Kind: logic (lib).

- `lib/reports.ts:49`: "Absence au rendez-vous": French only: missing en, ar
- `lib/reports.ts:50`: "Travail mal fait ou non terminé": French only: missing en, ar
- `lib/reports.ts:51`: "Prix différent du devis": French only: missing en, ar
- `lib/reports.ts:52`: "Comportement inapproprié": French only: missing en, ar
- `lib/reports.ts:53`: "Autre problème": French only: missing en, ar
- `lib/reports.ts:59`: "L'artisan n'est pas venu": French only: missing en, ar
- `lib/reports.ts:61`: "Le client n'était pas présent": French only: missing en, ar
- `lib/reports.ts:62`: "Désaccord sur la qualité du travail": French only: missing en, ar
- `lib/reports.ts:63`: "Désaccord sur le prix": French only: missing en, ar
- `lib/reports.ts:74`: "Signaler un problème": French only: missing en, ar
- `lib/reports.ts:77`: "{…} avec {…}": French only: missing en, ar
- `lib/reports.ts:99`: "Signalement en cours": French only: missing en, ar
- `lib/reports.ts:115`: "Problème signalé": French only: missing en, ar
- `lib/reports.ts:130`: "Ouvert": French only: missing en, ar
- `lib/reports.ts:132`: "En cours": French only: missing en, ar
- `lib/reports.ts:134`: "Résolu": French only: missing en, ar
- `lib/reports.ts:136`: "Rejeté": French only: missing en, ar
- `lib/reports.ts:139`: "Signalement": French only: missing en, ar
- `lib/reports.ts:160`: "Prendre en charge": French only: missing en, ar
- `lib/reports.ts:161`: "Marquer comme résolu": French only: missing en, ar
- `lib/reports.ts:162`: "Rejeter le signalement": French only: missing en, ar
- `lib/reports.ts:177`: "Tous": French only: missing en, ar
- `lib/reports.ts:178`: "Ouverts": French only: missing en, ar
- `lib/reports.ts:179`: "En cours": French only: missing en, ar
- `lib/reports.ts:180`: "Résolus": French only: missing en, ar
- `lib/reports.ts:181`: "Rejetés": French only: missing en, ar
- `lib/reports.ts:208`: "Réservation #{…}": French only: missing en, ar
- `lib/reports.ts:215`: "{…} contre {…}": French only: missing en, ar
- `lib/reports.ts:257`: "{…} j": French only: missing en, ar
- `lib/reports.ts:260`: "objectif : moins de {…} jours": French only: missing en, ar
- `lib/reports.ts:269`: "Impossible de joindre le serveur. Vérifiez la connexion.": French only: missing en, ar
- `lib/reports.ts:271`: "Vous n'avez pas accès aux signalements.": French only: missing en, ar
- `lib/reports.ts:273`: "Les signalements n'ont pas pu être chargés.": French only: missing en, ar
- `lib/reports.ts:282`: "Impossible de joindre le serveur. Vérifiez la connexion.": French only: missing en, ar
- `lib/reports.ts:284`: "Ce signalement a déjà été traité par un autre administrateur.": French only: missing en, ar
- `lib/reports.ts:286`: "Ce signalement n'existe plus.": French only: missing en, ar
- `lib/reports.ts:288`: "La note est trop longue.": French only: missing en, ar
- `lib/reports.ts:290`: "Le signalement n'a pas pu être modifié. Réessayez.": French only: missing en, ar
- `lib/reports.ts:306`: "Choisissez un motif.": French only: missing en, ar
- `lib/reports.ts:310`: "Décrivez le problème.": French only: missing en, ar
- `lib/reports.ts:312`: "Écrivez au moins {…} caractères.": French only: missing en, ar
- `lib/reports.ts:314`: "Écrivez au plus {…} caractères.": French only: missing en, ar
- `lib/reports.ts:332`: "Impossible de joindre le serveur. Vérifiez votre connexion.": French only: missing en, ar
- `lib/reports.ts:334`: "Vous avez déjà un signalement en cours pour cette réservation.": French only: missing en, ar
- `lib/reports.ts:336`: "Cette réservation ne peut pas être signalée : elle n'a pas été acceptée.": French only: missing en, ar
- `lib/reports.ts:338`: "Cette réservation est introuvable.": French only: missing en, ar
- `lib/reports.ts:340`: "Vous ne pouvez pas signaler cette réservation.": French only: missing en, ar
- `lib/reports.ts:342`: "Le signalement n'a pas pu être envoyé. Réessayez.": French only: missing en, ar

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
| components/provider/strings.ts      |         119 | Rania (Rania 5, Imen 2) | uses getProviderLocale(), see the bug above             |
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
