/* Nuvio tvOS plugin: average numeric ratings from French TMDB user reviews. */
var CritiquesFR = (function () {
  var SOURCE = "tmdb-fr-reviews";
  var VOTE_SOURCE = "tmdb-votes";
  var CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  var CACHE_VERSION = "v3";
  var MAX_PAGES = 3; // Up to 60 recent reviews, within Nuvio's short add-on timeout.
  var inFlight = Object.create(null);

  function getApiKey() {
    var settings = (typeof SCRAPER_SETTINGS !== "undefined" && SCRAPER_SETTINGS) || {};
    return String(settings.tmdbApiKey || "").trim();
  }

  function validTmdbId(value) {
    var text = String(value == null ? "" : value).trim();
    return /^\d+$/.test(text) && Number(text) > 0 ? text : null;
  }

  function resolveTmdbId(id, context) {
    // Nuvio documents context.tmdbId for tvOS and resolves tt… → TMDB for ratings.
    var fromContext = context && validTmdbId(context.tmdbId);
    if (fromContext) return fromContext;

    // Also accept the documented primary stream id forms: numeric TMDB id,
    // tmdb:<id>, tmdb/<id>, and episode ids with :season:episode suffixes.
    var raw = String(id == null ? "" : id).trim();
    raw = raw.replace(/:\d+:\d+$/, "");
    if (raw.indexOf("tmdb:") === 0 || raw.indexOf("tmdb/") === 0) raw = raw.slice(5);
    return validTmdbId(raw);
  }

  function cacheKey(type, tmdbId) {
    return "critiques-fr:" + CACHE_VERSION + ":" + type + ":" + tmdbId;
  }

  function readCache(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return { hit: false };
      var entry = JSON.parse(raw);
      if (!entry || typeof entry.expiresAt !== "number" || entry.expiresAt <= Date.now()) {
        localStorage.removeItem(key);
        return { hit: false };
      }
      if (entry.value !== null && (typeof entry.value !== "number" || !isFinite(entry.value))) {
        localStorage.removeItem(key);
        return { hit: false };
      }
      return { hit: true, value: entry.value };
    } catch (_) {
      return { hit: false };
    }
  }

  function writeCache(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify({
        value: value,
        expiresAt: Date.now() + CACHE_TTL_MS
      }));
    } catch (_) {
      // Ratings still work if storage is unavailable or full.
    }
  }

  function requestPage(mediaPath, apiKey, page) {
    var url = "https://api.themoviedb.org/3/" + mediaPath + "/reviews?api_key=" +
      encodeURIComponent(apiKey) + "&language=fr-FR&page=" + page;
    return fetch(url, { method: "GET", headers: { Accept: "application/json" } }).then(function (response) {
      if (!response || !response.ok) {
        var error = new Error("TMDB HTTP " + (response ? response.status : 0));
        error.status = response ? response.status : 0;
        throw error;
      }
      return response.json().then(function (data) {
        if (!data || !Array.isArray(data.results)) throw new Error("Réponse TMDB invalide");
        return data;
      });
    });
  }

  function reviewRating(review) {
    if (!review || String(review.iso_639_1 || "").toLowerCase() !== "fr") return null;
    var details = review.author_details;
    var rating = details && details.rating;
    if (typeof rating !== "number" || !isFinite(rating) || rating < 0 || rating > 10) return null;
    return rating;
  }

  function collectRatings(mediaPath, apiKey, page, lastPage, values) {
    return requestPage(mediaPath, apiKey, page).then(function (data) {
      var reviews = data && Array.isArray(data.results) ? data.results : [];
      var ratedOnPage = 0;
      for (var i = 0; i < reviews.length; i++) {
        var rating = reviewRating(reviews[i]);
        if (rating !== null) {
          values.push(rating);
          ratedOnPage++;
        }
      }
      if (typeof console !== "undefined" && console.log) {
        console.log("Critiques FR: page " + page + " — " + reviews.length +
          " avis reçus, " + ratedOnPage + " avis FR avec note; total_pages=" +
          String(data && data.total_pages));
      }
      var reportedPages = Number(data && data.total_pages);
      var pageLimit = Math.min(MAX_PAGES, lastPage || (isFinite(reportedPages) && reportedPages > 0 ? reportedPages : 1));
      var nextLastPage = lastPage || pageLimit;
      if (page < pageLimit) return collectRatings(mediaPath, apiKey, page + 1, nextLastPage, values);
      if (!values.length) {
        if (typeof console !== "undefined" && console.log) console.log("Critiques FR: aucune note française exploitable après " + page + " page(s).");
        return null;
      }
      var sum = values.reduce(function (total, value) { return total + value; }, 0);
      var average = Math.round((sum / values.length) * 100) / 100;
      if (typeof console !== "undefined" && console.log) console.log("Critiques FR: moyenne " + average + "/10 calculée sur " + values.length + " avis.");
      return average;
    });
  }

  function loadRating(type, tmdbId, apiKey) {
    var normalizedType = String(type || "").toLowerCase();
    var mediaPath;
    if (normalizedType === "movie") mediaPath = "movie/" + tmdbId;
    else if (normalizedType === "series" || normalizedType === "tv") mediaPath = "tv/" + tmdbId;
    else return Promise.resolve(null);

    var key = cacheKey(mediaPath.split("/")[0], tmdbId);
    var cached = readCache(key);
    if (cached.hit) return Promise.resolve(cached.value);
    if (inFlight[key]) return inFlight[key];

    inFlight[key] = collectRatings(mediaPath, apiKey, 1, 0, []).then(function (value) {
      writeCache(key, value); // Cache empty French-review results too.
      return value;
    }).catch(function (error) {
      // Do not cache failures; in particular, allow a later retry after HTTP 429.
      if (typeof console !== "undefined" && console.warn) console.warn("Critiques FR: " + error.message);
      return null;
    }).then(function (value) {
      delete inFlight[key];
      return value;
    });
    return inFlight[key];
  }

  function loadVoteCount(type, tmdbId, apiKey) {
    var normalizedType = String(type || "").toLowerCase();
    var mediaPath;
    if (normalizedType === "movie") mediaPath = "movie/" + tmdbId;
    else if (normalizedType === "series" || normalizedType === "tv") mediaPath = "tv/" + tmdbId;
    else return Promise.resolve(null);

    var key = cacheKey("votes-" + mediaPath.split("/")[0], tmdbId);
    var cached = readCache(key);
    if (cached.hit) return Promise.resolve(cached.value);
    if (inFlight[key]) return inFlight[key];

    inFlight[key] = tmdbJSON(mediaPath, apiKey, "language=fr-FR").then(function (data) {
      var count = data && data.vote_count;
      if (typeof count !== "number" || !isFinite(count) || count <= 0) return null;
      writeCache(key, count);
      return count;
    }).catch(function (error) {
      if (typeof console !== "undefined" && console.warn) console.warn("Votes TMDB: " + error.message);
      return null;
    }).then(function (value) {
      delete inFlight[key];
      return value;
    });
    return inFlight[key];
  }

  function getRatings(type, id, context) {
    var apiKey = getApiKey();
    var tmdbId = resolveTmdbId(id, context);
    if (typeof console !== "undefined" && console.log) {
      console.log("Critiques FR: getRatings type=" + String(type) + " id=" + String(id) +
        " tmdbId=" + String(tmdbId || "introuvable") + " clé=" + (apiKey ? "présente" : "absente"));
    }
    if (!apiKey || !tmdbId) return Promise.resolve([]);
    return Promise.all([
      loadRating(type, tmdbId, apiKey),
      loadVoteCount(type, tmdbId, apiKey)
    ]).then(function (values) {
      var ratings = [];
      if (values[0] !== null) ratings.push({ source: SOURCE, value: values[0] });
      if (values[1] !== null) ratings.push({ source: VOTE_SOURCE, value: values[1] });
      return ratings;
    });
  }


  function tmdbJSON(path, apiKey, query) {
    var url = "https://api.themoviedb.org/3/" + path + "?api_key=" +
      encodeURIComponent(apiKey) + (query ? "&" + query : "");
    return fetch(url, { method: "GET", headers: { Accept: "application/json" } }).then(function (response) {
      if (!response || !response.ok) throw new Error("TMDB HTTP " + (response ? response.status : 0));
      return response.json();
    });
  }

  function displayText(value, limit) {
    var text = String(value || "").replace(/<[^>]*>/g, " ")
      .replace(/&amp;/g, "&").replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/\s+/g, " ").trim();
    if (text.length > limit) text = text.slice(0, limit).replace(/\s+\S*$/, "") + "…";
    return text;
  }

  function collectFrenchReviews(mediaPath, apiKey, page, lastPage, reviews) {
    return requestPage(mediaPath, apiKey, page).then(function (data) {
      var results = data && Array.isArray(data.results) ? data.results : [];
      for (var i = 0; i < results.length; i++) {
        if (String(results[i] && results[i].iso_639_1 || "").toLowerCase() === "fr") reviews.push(results[i]);
      }
      var reportedPages = Number(data && data.total_pages);
      var pageLimit = Math.min(MAX_PAGES, lastPage || (isFinite(reportedPages) && reportedPages > 0 ? reportedPages : 1));
      var nextLastPage = lastPage || pageLimit;
      if (page < pageLimit) return collectFrenchReviews(mediaPath, apiKey, page + 1, nextLastPage, reviews);
      return { reviews: reviews, pagesRead: page, totalPages: isFinite(reportedPages) ? reportedPages : 0 };
    });
  }

  function getCatalog(type, id, extra) {
    extra = extra || {};
    var normalizedType = String(type || "").toLowerCase();
    var media = id === "search-movies" && normalizedType === "movie" ? "movie" :
      (id === "search-series" && (normalizedType === "series" || normalizedType === "tv") ? "tv" : null);
    var query = String(extra.search || "").trim();
    var apiKey = getApiKey();
    if (!media || !query || !apiKey) return Promise.resolve({ metas: [] });
    var page = Math.max(1, Number(extra.skip || 0) / 20 + 1);
    page = Math.floor(page);
    return tmdbJSON("search/" + media, apiKey,
      "query=" + encodeURIComponent(query) + "&language=fr-FR&page=" + page).then(function (data) {
      var results = data && Array.isArray(data.results) ? data.results : [];
      return { metas: results.map(function (item) {
        var itemType = media === "tv" ? "series" : "movie";
        var title = item.title || item.name || query;
        var date = item.release_date || item.first_air_date || "";
        return {
          id: "critiques-fr:" + media + ":" + String(item.id),
          type: itemType,
          name: "Avis FR — " + title,
          poster: item.poster_path ? "https://image.tmdb.org/t/p/w500" + item.poster_path : undefined,
          releaseInfo: date ? date.slice(0, 4) : undefined,
          description: "Ouvrez cette fiche pour consulter les avis TMDB rédigés en français."
        };
      }) };
    }).catch(function (error) {
      if (typeof console !== "undefined" && console.warn) console.warn("Avis FR: recherche TMDB — " + error.message);
      return { metas: [] };
    });
  }

  function getMeta(type, id) {
    var match = /^critiques-fr:(movie|tv):(\d+)$/.exec(String(id || ""));
    var apiKey = getApiKey();
    if (!match || !apiKey) return Promise.resolve(null);
    var media = match[1];
    var tmdbId = match[2];
    var mediaPath = media + "/" + tmdbId;
    var requestKey = mediaPath;
    if (metaInFlight[requestKey]) return metaInFlight[requestKey];
    metaInFlight[requestKey] = Promise.all([
      tmdbJSON(mediaPath, apiKey, "language=fr-FR"),
      collectFrenchReviews(mediaPath, apiKey, 1, 0, [])
    ]).then(function (data) {
      var details = data[0] || {};
      var summary = data[1] || { reviews: [], pagesRead: 0, totalPages: 0 };
      var title = details.title || details.name || ("TMDB " + tmdbId);
      var frenchReviews = summary.reviews || [];
      var description;
      if (!frenchReviews.length) {
        description = "Aucun avis rédigé en français trouvé dans les " + summary.pagesRead +
          " première(s) page(s) consultée(s) de TMDB.";
      } else {
        description = frenchReviews.length + " avis rédigé" + (frenchReviews.length > 1 ? "s" : "") +
          " en français repéré" + (frenchReviews.length > 1 ? "s" : "") +
          " (jusqu'à " + MAX_PAGES + " pages consultées).";
        var excerpts = frenchReviews.slice(0, 3).map(function (review, index) {
          var author = displayText(review.author || "Utilisateur TMDB", 80);
          var rating = review.author_details && review.author_details.rating;
          var ratingText = typeof rating === "number" && isFinite(rating) && rating >= 0 && rating <= 10
            ? " — note " + rating + "/10" : " — sans note";
          var excerpt = displayText(review.content, 600);
          return "\n\n" + (index + 1) + ". " + author + ratingText +
            (excerpt ? "\n" + excerpt : "\\n(Aucun texte fourni.)");
        });
        description += excerpts.join("");
      }
      var date = details.release_date || details.first_air_date || "";
      var itemType = media === "tv" ? "series" : "movie";
      return { meta: {
        id: id,
        type: itemType,
        name: "Avis FR — " + title,
        poster: details.poster_path ? "https://image.tmdb.org/t/p/w500" + details.poster_path : undefined,
        background: details.backdrop_path ? "https://image.tmdb.org/t/p/w1280" + details.backdrop_path : undefined,
        releaseInfo: date ? date.slice(0, 4) : undefined,
        genres: Array.isArray(details.genres) ? details.genres.map(function (genre) { return genre.name; }) : [],
        description: description
      } };
    }).catch(function (error) {
      if (typeof console !== "undefined" && console.warn) console.warn("Avis FR: fiche TMDB — " + error.message);
      return null;
    }).then(function (result) {
      delete metaInFlight[requestKey];
      return result;
    });
    return metaInFlight[requestKey];
  }

  var metaInFlight = Object.create(null);

  function onSettings() {
    return [{
      key: "tmdbApiKey",
      type: "text",
      label: "Clé API TMDB",
      description: "Clé API v3 TMDB. Elle est enregistrée dans les réglages du plugin sur cet appareil.",
      placeholder: "Votre clé API TMDB",
      isPassword: true
    }];
  }

  function onVerify(settings) {
    var key = String(settings && settings.tmdbApiKey || "").trim();
    if (!key) return Promise.resolve({ ok: false, message: "Saisissez votre clé API TMDB." });
    return fetch("https://api.themoviedb.org/3/configuration?api_key=" + encodeURIComponent(key), {
      method: "GET",
      headers: { Accept: "application/json" }
    }).then(function (response) {
      return { ok: !!(response && response.ok), message: response && response.ok ? "Clé TMDB valide." : "TMDB a refusé la clé (HTTP " + (response ? response.status : 0) + ")." };
    }).catch(function () {
      return { ok: false, message: "Impossible de joindre TMDB. Vérifiez la connexion réseau." };
    });
  }

  return { getRatings: getRatings, getCatalog: getCatalog, getMeta: getMeta, onSettings: onSettings, onVerify: onVerify };
})();

function getRatings(type, id, context) {
  return CritiquesFR.getRatings(type, id, context);
}

function getCatalog(type, id, extra) {
  return CritiquesFR.getCatalog(type, id, extra);
}

function getMeta(type, id) {
  return CritiquesFR.getMeta(type, id);
}

function onSettings() {
  return CritiquesFR.onSettings();
}

function onVerify(settings) {
  return CritiquesFR.onVerify(settings);
}

// Nuvio evaluates scraper code inside a private wrapper and invokes exported
// functions through module.exports. Keep these assignments explicit so the
// settings form and ratings callback are visible to the app.
module.exports = {
  getRatings: getRatings,
  getCatalog: getCatalog,
  getMeta: getMeta,
  onSettings: onSettings,
  onVerify: onVerify
};

