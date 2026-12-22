// French texts of the "delete my account" screen. The language task (R9) moves them to the
// dictionaries; until then they live in this one file, like components/auth/strings.ts.
export const deleteStrings = {
  row: 'Supprimer mon compte',
  title: 'Supprimer mon compte',
  back: 'Retour',
  warning: 'Cette action est définitive. Elle ne peut pas être annulée.',
  erasedTitle: 'Ce qui est effacé',
  erased: [
    'Votre nom, votre e-mail et votre numéro de téléphone',
    'Votre présentation et votre photo',
    'Vos conversations avec le chatbot',
    'Vos notifications',
  ],
  keptTitle: 'Ce qui est conservé',
  kept: ['Vos réservations et vos avis, affichés sous le nom « Utilisateur supprimé »'],
  alsoTitle: 'Aussi',
  also: [
    'Vos réservations à venir (en attente ou acceptées) sont annulées.',
    'Si vous êtes artisan, votre profil n’apparaît plus dans la recherche.',
    'Vous ne pourrez plus vous connecter avec ce compte.',
  ],
  passwordLabel: 'Mot de passe',
  passwordHelp: 'Entrez votre mot de passe pour confirmer.',
  passwordPlaceholder: 'Votre mot de passe',
  showPassword: 'Afficher le mot de passe',
  hidePassword: 'Masquer le mot de passe',
  passwordRequired: 'Entrez votre mot de passe',
  passwordWrong: 'Mot de passe incorrect',
  submit: 'Supprimer mon compte',
  confirmTitle: 'Supprimer définitivement ?',
  confirmText:
    'Votre compte sera supprimé et vous serez déconnecté. Il ne sera pas possible de revenir en arrière.',
  confirmSubmit: 'Oui, supprimer mon compte',
  cancel: 'Annuler',
  close: 'Fermer',
  done: 'Votre compte a été supprimé.',
  forbidden: 'Un compte administrateur ne peut pas être supprimé ici.',
} as const;
