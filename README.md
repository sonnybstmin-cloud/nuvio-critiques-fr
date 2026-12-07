# Votes TMDB pour Nuvio (Apple TV)

Plugin indépendant qui ajoute un badge 📊 **Votes TMDB** aux fiches de films et de séries. Le badge affiche le nombre total de votes fourni par TMDB ; il s'agit d'un total mondial, sans filtre par pays.

## Configuration

Le plugin a besoin d'une clé API v3 TMDB. La clé n'est pas incluse dans le code public.

1. Créez une clé API v3 dans les paramètres de votre compte [TMDB](https://www.themoviedb.org/settings/api).
2. Dans Nuvio, ajoutez l'URL brute du manifeste :
   `https://raw.githubusercontent.com/sonnybstmin-cloud/nuvio-critiques-fr/main/manifest.json`
3. Ouvrez les réglages du fournisseur **Votes TMDB**, saisissez votre clé et lancez **Verify**.

Le fournisseur conserve son identifiant technique historique pour garder les réglages déjà enregistrés dans Nuvio. Aucune fonction d'avis ou de recherche d'avis n'est incluse.

## Fonctionnement

- Films : `/movie/{movie_id}`
- Séries : `/tv/{series_id}`
- Cache local de 24 heures ; les appels simultanés au même titre sont mutualisés.
- Une réponse API invalide ou une erreur HTTP ne produit pas de badge.
- Le badge utilise l'icône 📊 de [Twemoji](https://github.com/jdecked/twemoji), sous licence CC BY 4.0.
- Nuvio formate la valeur dans la rangée numérique avec une décimale (par exemple `18 542,0`).

## Fichiers

- `manifest.json` : manifeste du dépôt.
- `tmdb-votes.js` : code du plugin.
- `config.example.json` : exemple fictif de configuration ; cette clé n'est pas chargée automatiquement.

## Attribution TMDB

Ce produit utilise l'API TMDB, sans être approuvé ni certifié par TMDB. Pour un usage autre que personnel/non commercial, consultez les conditions de TMDB.
