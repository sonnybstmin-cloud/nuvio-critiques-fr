# Critiques FR pour Nuvio (Apple TV)

Plugin indépendant pour Nuvio (Apple TV). Il calcule la moyenne sur 10 des notes numériques d’avis TMDB en français lorsqu’elles existent. Il ajoute également un badge « Votes TMDB » avec le nombre total de votes TMDB (toutes régions confondues). Il ajoute aussi une recherche « Avis FR — Films / Séries » : ouvrez un résultat pour lire jusqu’à trois extraits d’avis en français, avec le nombre d’avis trouvés et l’indication des notes manquantes.

## Fichiers

- `manifest.json` : manifeste du dépôt Nuvio.
- `critiques-fr.js` : logique du plugin (notes, recherche et fiches d’avis).
- `config.example.json` : exemple avec une valeur fictive ; ce fichier n’est pas chargé automatiquement.

## Configuration de TMDB

1. Créez une clé API v3 dans les paramètres de votre compte [TMDB](https://www.themoviedb.org/settings/api). TMDB autorise l’authentification v3 par `api_key` ou par jeton Bearer ; ce plugin demande une clé API v3.
2. Dans Nuvio, ouvrez **Réglages → Intégrations → Plugins**, puis ajoutez l’URL du manifeste (voir les méthodes d’installation ci-dessous).
3. Ouvrez les réglages du fournisseur **Critiques FR**, saisissez votre clé, puis utilisez **Verify** si le bouton apparaît.

La clé n’est pas incluse dans le code ou le manifeste. Nuvio conserve les réglages du fournisseur localement dans le trousseau de l’appareil. Nuvio peut les synchroniser au compte si l’option dédiée est activée ; sa documentation précise alors qu’ils sont synchronisés sans chiffrement. Le fichier `config.example.json` contient uniquement une chaîne fictive.

## Installation

### Depuis un dépôt Git hébergé

Le plugin est publié ici : [dépôt GitHub public](https://github.com/sonnybstmin-cloud/nuvio-critiques-fr). Dans Nuvio, ajoutez directement l’URL brute du manifeste :

```text
https://raw.githubusercontent.com/sonnybstmin-cloud/nuvio-critiques-fr/main/manifest.json
```

Le fichier JavaScript est à la racine du dépôt avec le manifeste. Une URL GitHub `blob` est aussi acceptée par Nuvio et convertie en URL brute.

### Depuis un ordinateur sur le même réseau

Placez les trois fichiers dans un dossier servi par HTTP, par exemple avec Python :

```powershell
py -m http.server 8080 --directory .
```

Depuis l’Apple TV, ajoutez `http://ADRESSE-IP-DE-L-ORDINATEUR:8080/manifest.json`. L’ordinateur doit rester allumé et le serveur actif. Cette méthode convient aux essais sur le réseau local.

## Consulter les avis français\n\nDans Nuvio, cherchez un titre dans **Avis FR — Films** ou **Avis FR — Séries**, puis ouvrez le résultat **Avis FR — [titre]**. Sa fiche affiche le nombre d’avis français présents dans les pages consultées et jusqu’à trois extraits, en précisant quand un avis n’a pas de note. Cette fiche de consultation est un résultat séparé : le système officiel des plugins Nuvio ne permet pas d’ajouter un bloc de texte personnalisé à la fiche TMDB/Cinemeta d’origine. Les plugins peuvent fournir des notes numériques dans la rangée externe et des métadonnées pour leurs propres identifiants ; cette version utilise donc un identifiant dédié `critiques-fr:` pour ces fiches, tout en gardant la source de note active pour les identifiants IMDb et TMDB usuels.\n\n## Badge Votes TMDB\n\nLe badge « Votes TMDB » affiche le nombre total de votes de l’API TMDB pour un film ou une série. Ce nombre est mondial ; TMDB ne fournit pas de filtre de pays pour ce compteur. L’image 📊 du badge vient de [Twemoji](https://github.com/jdecked/twemoji), sous licence CC BY 4.0. Nuvio présente les badges personnalisés dans la rangée numérique et les formate avec une décimale (par exemple `18 542,0`) ; il n’affiche pas le nom de la source comme texte visible à côté du badge.\n\n## Calcul et limites

- Pour les notes, le plugin accepte les identifiants IMDb `tt…` et TMDB (`tmdb…`) déclarés dans son manifeste et utilise `context.tmdbId` quand Nuvio le fournit. Il ne fait pas de recherche approximative par titre. Les résultats « Avis FR » ont leur propre préfixe `critiques-fr:` afin que leur texte de critique soit affiché sur une fiche séparée, sans remplacer la fiche TMDB/Cinemeta d’origine.
- Il appelle `/movie/{movie_id}/reviews` pour les films et `/tv/{series_id}/reviews` pour les séries, puis conserve les avis dont `iso_639_1` vaut `fr` et dont `author_details.rating` est un nombre compris entre 0 et 10.
- Il consulte au plus les **3 premières pages** (jusqu’à 60 avis récents) pour rester raisonnable dans le délai court accordé aux notes par Nuvio. La moyenne porte donc sur les notes exploitables de ces pages, pas nécessairement sur l’historique complet lorsque TMDB en publie davantage.
- Les résultats positifs et vides sont conservés 24 heures dans `localStorage` Nuvio. Les erreurs HTTP et réseau ne sont pas mises en cache ; les réponses HTTP 429 ne sont pas réessayées immédiatement. Les appels simultanés du même contenu sont mutualisés par Nuvio, et le plugin mutualise aussi les appels concurrents dans son contexte JavaScript.
- Nuvio garde également en cache les réponses de notes pendant une heure et mutualise les appels identiques. Le cache local de 24 heures est persistant entre les ouvertures de fiche.
- Les identifiants de source `tmdb-fr-reviews` sont distincts de l’identifiant intégré réservé `tmdb`.

## Icône et lien d’avis

Nuvio accepte un champ `icon` dans `ratingSources`, mais il attend une URL d’image. Aucun hébergement public propre à ce plugin n’existe avant que vous publiiez ses fichiers ; le manifeste reste donc sans icône afin d’éviter une URL cassée. Après publication, vous pouvez ajouter dans `ratingSources` une propriété `"icon": "https://…/icone.png"` vers une image PNG hébergée en HTTPS.

Le champ de résultat `url` est préservé par le modèle de note de Nuvio, mais la rangée des badges de notes tvOS affiche seulement l’icône et la valeur et ne traite pas ce lien comme une action d’ouverture. Le plugin n’en renvoie donc pas.

## Vérification de compatibilité

Le format est basé sur la documentation et l’implémentation publiques de Nuvio. Il s’agit d’un plugin JavaScript tvOS, utilisant `resources: ["ratings", "catalog", "meta"]`, `ratingSources`, `getRatings(type, id, context)`, `getCatalog(type, id, extra)` et `getMeta(type, id)`. Il ne modifie aucun fichier du dépôt Nuvio.

## Références officielles

- [Documentation des plugins Nuvio tvOS](https://github.com/bobsupra/NuvioTVOS/blob/main/docs/nuvio-plugins.md)
- [Exemples Nuvio : manifeste avec `ratingSources`](https://raw.githubusercontent.com/david325345/nuvio-plugins/main/examples/manifest.json)
- [Implémentation Nuvio des identifiants/contextes de plugins](https://github.com/bobsupra/NuvioTVOS/blob/main/tvosApp/NuvioTV/Sources/Core/Plugins/PluginStreamDiscovery.swift)
- [Implémentation Nuvio des notes de plugins](https://github.com/bobsupra/NuvioTVOS/blob/main/tvosApp/NuvioTV/Sources/Core/Plugins/PluginAddons.swift)
- [Badges de notes de l’interface tvOS](https://github.com/bobsupra/NuvioTVOS/blob/main/tvosApp/NuvioTV/Sources/UI/Components/ExternalRatingBadges.swift)
- [TMDB : avis de films](https://developer.themoviedb.org/reference/movie-reviews)
- [TMDB : avis de séries](https://developer.themoviedb.org/reference/tv-series-reviews)
- [TMDB : authentification d’application](https://developer.themoviedb.org/docs/authentication-application)
- [TMDB : limites de requêtes](https://developer.themoviedb.org/docs/rate-limiting)

