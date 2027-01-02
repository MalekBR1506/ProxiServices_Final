# Politique de confidentialité

> **Brouillon, à faire vérifier, ce n'est pas un avis juridique.**
> Ce texte décrit ce que le code de l'application fait aujourd'hui. Les passages « [À compléter] » ne sont pas encore décidés.

Dernière mise à jour : [À compléter]

## 1. Qui sommes-nous

Depanini est une application mobile qui met en relation des clients et des prestataires de services à domicile (plombiers, électriciens, techniciens de climatisation, peintres, agents de ménage…) dans le Grand Tunis.

Responsable du traitement : [À compléter : nom ou société, adresse].
Contact pour toute question sur vos données : [À compléter : adresse e-mail].

## 2. Les données que nous collectons

| Donnée                                                                                                                                                              | Qui la donne               | Quand                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Nom, adresse e-mail, numéro de téléphone tunisien (8 chiffres), mot de passe                                                                                        | Client ou prestataire      | À l'inscription. Le mot de passe n'est jamais enregistré en clair : seule une empreinte (hash) l'est.                                     |
| Rôle (client ou prestataire)                                                                                                                                        | Vous                       | À l'inscription                                                                                                                           |
| Profil du prestataire : description, téléphone professionnel, délégation, position géographique de la zone de travail, catégories, services, prix indicatifs, durée | Prestataire                | Quand il complète son profil                                                                                                              |
| Photo de profil                                                                                                                                                     | Vous                       | Si vous en ajoutez une                                                                                                                    |
| Réservation : date et heure, adresse d'intervention, description du problème, état de la réservation                                                                | Client                     | Quand il réserve                                                                                                                          |
| Messages échangés dans une réservation (texte, heure d'envoi, heure de lecture)                                                                                     | Client et prestataire      | Dans le chat d'une réservation                                                                                                            |
| Messages envoyés à l'assistant (texte) et réponses de l'assistant                                                                                                   | Client                     | Quand il utilise l'assistant                                                                                                              |
| Avis : note de 1 à 5, commentaire, photos éventuelles                                                                                                               | Client                     | Après une intervention terminée                                                                                                           |
| Photos d'intervention (avant / après) et publications de réalisations                                                                                               | Prestataire                | Si le prestataire en ajoute                                                                                                               |
| Signalement : motif et description                                                                                                                                  | Client ou prestataire      | Quand il signale un problème                                                                                                              |
| Favoris                                                                                                                                                             | Client                     | Quand il met un prestataire en favori                                                                                                     |
| Notifications (type, titre, texte)                                                                                                                                  | Générées par l'application | Quand une réservation, un message ou un avis vous concerne                                                                                |
| Position de l'appareil                                                                                                                                              | Vous                       | Seulement si vous touchez « Ma position », cherchez « près de moi » ou utilisez l'assistant, et après votre autorisation sur le téléphone |
| Rapports d'erreurs techniques                                                                                                                                       | Générés automatiquement    | Quand l'application ou le serveur plante (voir le point 6)                                                                                |

Nous ne collectons pas de données de paiement : le paiement ne passe pas par l'application.

## 3. Pourquoi nous utilisons ces données

- créer et sécuriser votre compte, vous connecter ;
- trouver des prestataires proches de vous, les classer et afficher leur profil ;
- gérer les réservations (demande, acceptation, déroulement, annulation) et prévenir l'autre personne par une notification ;
- permettre le chat entre le client et le prestataire d'une réservation ;
- aider à trouver la bonne catégorie de service avec l'assistant ;
- publier des avis et traiter les signalements ;
- vérifier les prestataires avant de les afficher, et suspendre un prestataire en cas de problème ;
- corriger les erreurs de l'application et limiter les abus (nombre de demandes par minute).

Nous n'utilisons pas vos données pour de la publicité et nous ne les vendons pas.

## 4. Qui peut voir quoi

**Tout le monde (même sans compte)** voit le profil public d'un prestataire validé : nom, description, délégation, position de sa zone de travail, catégories, services et prix indicatifs, note moyenne, avis et photos publiées. Les numéros de téléphone, les adresses e-mail et les mots de passe ne sont pas dans ces réponses.

**Le client** voit : ses propres données, ses réservations, ses messages, ses notifications. Le téléphone du prestataire lui est montré dans une réservation acceptée.

**Le prestataire** voit : ses propres données, les réservations qui lui sont adressées avec le nom du client, l'adresse d'intervention et la description du problème, et le téléphone du client une fois la réservation acceptée.

**Les deux personnes d'une réservation** sont les seules à lire les messages de cette réservation et à voir ses photos d'intervention (sauf si le prestataire en rend une publique).

**L'administrateur** voit : pour chaque prestataire, son nom, son e-mail, son téléphone, ses catégories et son état (en attente, validé, suspendu) ; les signalements (motif, description, noms des personnes, réservation concernée) ; le journal de ce que les administrateurs ont fait. L'administrateur ne lit pas les messages du chat d'une réservation. [À compléter : décider si l'équipe peut lire un message signalé.]

## 5. Où sont stockées les données

- **Base de données** (comptes, réservations, messages, avis, signalements, notifications) : [À compléter : hébergeur et pays].
- **Serveur de l'application** : [À compléter : hébergeur ; Vercel est prévu].
- **Photos** (profil, avis, interventions, réalisations) : sur Vercel Blob. Chaque fichier a un nom aléatoire. Son adresse n'est montrée qu'aux personnes autorisées, mais toute personne qui connaîtrait l'adresse exacte pourrait ouvrir le fichier. [À compléter : décider si un stockage privé est nécessaire.]
- **Sur votre téléphone** : la clé de connexion est gardée dans le stockage sécurisé du téléphone et le choix de langue est enregistré. Les alertes sont des notifications locales créées par l'application : nous n'utilisons pas de service de notifications externe.
- **Assistant** : le texte du message courant et des derniers messages de la conversation est envoyé à un service d'intelligence artificielle : d'abord Google (Gemini), et Groq si Google ne répond pas. Avant l'envoi, les numéros de téléphone et les adresses e-mail sont retirés du texte. Nous n'envoyons jamais votre nom, téléphone, e-mail, adresse, identifiant ni position. Avec l'offre gratuite de Google, les messages peuvent être utilisés pour améliorer ses produits : ne tapez pas de données personnelles dans l'assistant. Si ces services ne répondent pas, l'application répond avec des règles simples, sans envoi de données.
- **Rapports d'erreurs** : envoyés à Sentry. Avant l'envoi, nous retirons les adresses e-mail, les numéros de téléphone, les clés de connexion, les mots de passe, l'objet « utilisateur » et le contenu des requêtes. Si un rapport ne peut pas être nettoyé, il n'est pas envoyé.

Certains de ces services (Google, Groq, Sentry, Vercel) sont à l'étranger : vos données peuvent donc être transférées hors de Tunisie. [À compléter : autorisation de transfert auprès de l'INPDP, si elle est requise.]

## 6. Combien de temps nous gardons les données

- Compte actif : tant que le compte existe.
- Compte supprimé : voir le point 7. Les données personnelles sont effacées ou anonymisées au moment de la suppression.
- Messages de l'assistant : supprimés avec le compte. [À compléter : durée de conservation pour un compte actif.]
- Rapports d'erreurs (Sentry) : [À compléter : durée].
- Réservations, avis, signalements : [À compléter : durée] ; ils sont conservés après la suppression d'un compte, sous le nom « Utilisateur supprimé » (point 7).
- Sauvegardes de la base : [À compléter].

## 7. Supprimer votre compte

Dans l'application : Profil (client) ou Compte (prestataire), puis « Supprimer mon compte ». Vous confirmez avec votre mot de passe. Au moment de la suppression :

- vos réservations à venir (en attente ou acceptées) sont annulées ;
- vos conversations avec l'assistant, vos notifications et vos favoris sont supprimés ;
- si vous êtes prestataire, votre profil est masqué de la recherche, votre description et votre téléphone professionnel sont effacés, et la position de votre zone de travail est effacée ;
- votre compte est rendu anonyme : le nom devient « Utilisateur supprimé », l'e-mail est remplacé par une adresse inutilisable, le téléphone est effacé et le mot de passe ne permet plus de se connecter. Il n'est pas possible de rouvrir le compte.

**Ce qui est conservé** : les réservations et les avis passés, car l'autre personne en a besoin ; ils s'affichent sous le nom « Utilisateur supprimé ». Les messages échangés dans une réservation sont aussi conservés pour l'autre personne, sous ce même nom. L'adresse d'intervention d'une réservation passée reste dans la réservation.

## 8. Vos droits

La loi organique tunisienne n° 2004-63 du 27 juillet 2004 sur la protection des données à caractère personnel vous donne notamment le droit :

- d'accéder à vos données ;
- de les faire rectifier ;
- de vous opposer à leur traitement pour des motifs légitimes ;
- de saisir l'Instance Nationale de Protection des Données à Caractère Personnel (INPDP) si vous pensez que vos droits ne sont pas respectés.

[À compléter : vérifier la liste exacte des droits avec un juriste.]

Comment les exercer : vous pouvez modifier votre profil dans l'application et supprimer votre compte (point 7). Pour une demande d'accès ou toute autre demande, écrivez à [À compléter : adresse e-mail]. Nous répondons dans un délai de [À compléter].

Déclaration ou autorisation du traitement auprès de l'INPDP : [À compléter].

## 9. Sécurité

Les mots de passe sont enregistrés sous forme d'empreinte. Les échanges avec le serveur doivent passer par HTTPS en production [À compléter : confirmer à la mise en ligne]. Les accès sont limités par rôle (client, prestataire, administrateur). Aucun système n'est parfait : si une fuite de données vous concerne, nous vous préviendrons [À compléter : procédure].

## 10. Enfants

L'application n'est pas faite pour les personnes de moins de [À compléter] ans.

## 11. Changements

Si ce texte change, la date en haut change et, pour un changement important, nous vous le montrons dans l'application [À compléter].
