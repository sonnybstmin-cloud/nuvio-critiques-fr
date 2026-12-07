/* Nuvio tvOS plugin: average numeric ratings from French TMDB user reviews. */
var CritiquesFR = (function () {
  var SOURCE = "tmdb-fr-reviews";
  var CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  var CACHE_VERSION = "v2";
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

  function getRatings(type, id, context) {
    var apiKey = getApiKey();
    var tmdbId = resolveTmdbId(id, context);
    if (typeof console !== "undefined" && console.log) {
      console.log("Critiques FR: getRatings type=" + String(type) + " id=" + String(id) +
        " tmdbId=" + String(tmdbId || "introuvable") + " clé=" + (apiKey ? "présente" : "absente"));
    }
    if (!apiKey || !tmdbId) return Promise.resolve([]);
    return loadRating(type, tmdbId, apiKey).then(function (value) {
      return value === null ? [] : [{ source: SOURCE, value: value }];
    });
  }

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

  return { getRatings: getRatings, onSettings: onSettings, onVerify: onVerify };
})();

function getRatings(type, id, context) {
  return CritiquesFR.getRatings(type, id, context);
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
  onSettings: onSettings,
  onVerify: onVerify
};

