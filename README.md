# Note Trakt pour Nuvio (Apple TV)

Ce plugin indépendant affiche la note moyenne publique Trakt d'un film ou d'une série, sur une échelle de 0 à 10. Le logo officiel Trakt est présenté comme icône de la source.

## Installation et configuration

1. Créez une application Trakt sur [la page développeur Trakt](https://app.trakt.tv/settings/apps) et copiez son Client ID. Pour cet usage en lecture seule, aucun Client Secret ni connexion OAuth ne sont nécessaires.
2. Dans Nuvio, ajoutez ou mettez à jour ce dépôt avec l'URL brute du manifeste :
   https://raw.githubusercontent.com/sonnybstmin-cloud/nuvio-critiques-fr/main/manifest.json
3. Dans les réglages du fournisseur « Note Trakt », saisissez le Client ID puis utilisez Verify.
4. Ouvrez la fiche d'un film ou d'une série qui possède des votes Trakt. La note apparaîtra dans la rangée des notes externes avec l'icône Trakt.

La création d'une application Trakt demande un compte GitHub vérifié selon les règles actuelles de Trakt.

## Fonctionnement

- Nuvio fournit au plugin l'identifiant TMDB dans \`context.tmdbId\`.
- Le plugin recherche l'identifiant Trakt correspondant via la recherche officielle par ID TMDB.
- Il demande la note et le nombre de votes à l'endpoint de notation du film ou de la série.
- Il renvoie uniquement la note moyenne numérique lorsque le résultat comporte des votes. L'interface de notation actuelle affiche la note ; elle ne permet pas à ce plugin d'ajouter le nombre de votes à côté.
- Les notes sont mises en cache 24 heures. Les demandes simultanées pour le même titre sont mutualisées. Les erreurs API et les contenus sans votes ne produisent pas de note.

## Fichiers du dépôt

- \`manifest.json\` : manifeste Nuvio.
- \`tmdb-votes.js\` : code JavaScript du plugin (nom de fichier conservé pour que le manifeste déjà installé puisse le mettre à jour).
- \`config.example.json\` : exemple avec un identifiant fictif ; il n'est pas chargé automatiquement.

L'identifiant interne du fournisseur Nuvio est conservé afin de préserver l'installation existante lors de la mise à jour. La source de notation affichée porte l'identifiant unique \`trakt-score\`.

## Attribution et marque

Cette application utilise Trakt mais n'est ni approuvée ni certifiée par Trakt. Le Client ID est celui de votre application Trakt ; ne publiez pas de Client Secret. L'icône provient de l'application web officielle Trakt et sert uniquement à identifier la source de la note. Consultez la [politique d'utilisation de l'API Trakt](https://developer.trakt.tv/docs/api-use-policy) et ses [règles de marque](https://app.trakt.tv/branding).
