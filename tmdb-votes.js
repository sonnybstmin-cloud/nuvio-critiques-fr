/* Plugin Nuvio tvOS : affiche la note moyenne publique Trakt sur 10. */
var TraktRatings = (function () {
  var SOURCE = "trakt-score";
  var CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  var inFlight = Object.create(null);

  function getClientId() {
    var settings = (typeof SCRAPER_SETTINGS !== "undefined" && SCRAPER_SETTINGS) || {};
    return String(settings.traktClientId || "").trim();
  }

  function validTmdbId(value) {
    var text = String(value == null ? "" : value).trim();
    return /^\d+$/.test(text) && Number(text) > 0 ? text : null;
  }

  function resolveTmdbId(id, context) {
    var fromContext = context && validTmdbId(context.tmdbId);
    if (fromContext) return fromContext;

    var raw = String(id == null ? "" : id).trim();
    var match = raw.match(/^tmdb[:/](\d+)$/i);
    return match ? validTmdbId(match[1]) : null;
  }

  function mediaType(type) {
    var normalized = String(type || "").toLowerCase();
    if (normalized === "movie") return "movie";
    if (normalized === "series" || normalized === "show" || normalized === "tv") return "show";
    return null;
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
      if (entry.value !== null &&
          (typeof entry.value !== "number" || !isFinite(entry.value) || entry.value < 0 || entry.value > 10)) {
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
      // La note reste disponible même si le stockage local est indisponible.
    }
  }

  function requestOptions(clientId) {
    return {
      method: "GET",
      headers: {
        Accept: "application/json",
        "trakt-api-version": "2",
        "trakt-api-key": clientId
      }
    };
  }

  function getJson(url, clientId) {
    return fetch(url, requestOptions(clientId)).then(function (response) {
      if (!response || !response.ok) {
        throw new Error("Trakt HTTP " + (response ? response.status : 0));
      }
      return response.json();
    });
  }

  function findTraktId(tmdbId, kind, clientId) {
    var lookupUrl = "https://api.trakt.tv/search/tmdb/" +
      encodeURIComponent(tmdbId) + "?type=" + encodeURIComponent(kind);
    return getJson(lookupUrl, clientId).then(function (results) {
      if (!Array.isArray(results)) return null;
      for (var i = 0; i < results.length; i++) {
        var item = results[i];
        if (!item || item.type !== kind || !item[kind]) continue;
        var traktId = item[kind].ids && item[kind].ids.trakt;
        if (typeof traktId === "number" && isFinite(traktId) && traktId > 0) {
          return String(Math.floor(traktId));
        }
      }
      return null;
    });
  }

  function loadRating(type, tmdbId, clientId) {
    var kind = mediaType(type);
    if (!kind) return Promise.resolve(null);

    var cacheKey = "trakt-score:v1:" + kind + ":" + tmdbId;
    var cached = readCache(cacheKey);
    if (cached.hit) return Promise.resolve(cached.value);
    if (inFlight[cacheKey]) return inFlight[cacheKey];

    inFlight[cacheKey] = findTraktId(tmdbId, kind, clientId).then(function (traktId) {
      if (!traktId) {
        writeCache(cacheKey, null);
        return null;
      }
      var ratingsUrl = "https://api.trakt.tv/" + (kind === "movie" ? "movies/" : "shows/") +
        encodeURIComponent(traktId) + "/ratings";
      return getJson(ratingsUrl, clientId).then(function (data) {
        var rating = data && data.rating;
        var votes = data && data.votes;
        if (typeof rating !== "number" || !isFinite(rating) || rating < 0 || rating > 10 ||
            typeof votes !== "number" || !isFinite(votes) || votes <= 0) {
          writeCache(cacheKey, null);
          return null;
        }
        writeCache(cacheKey, rating);
        return rating;
      });
    }).catch(function (error) {
      if (typeof console !== "undefined" && console.warn) console.warn("Note Trakt : " + error.message);
      return null;
    }).then(function (value) {
      delete inFlight[cacheKey];
      return value;
    });
    return inFlight[cacheKey];
  }

  function getRatings(type, id, context) {
    var clientId = getClientId();
    var tmdbId = resolveTmdbId(id, context);
    if (!clientId || !tmdbId || !mediaType(type)) return Promise.resolve([]);

    return loadRating(type, tmdbId, clientId).then(function (rating) {
      return rating === null ? [] : [{ source: SOURCE, value: rating }];
    });
  }

  function onSettings() {
    return [{
      key: "traktClientId",
      type: "text",
      label: "Client ID Trakt",
      description: "Identifiant public de votre application Trakt. Aucun Client Secret n’est nécessaire.",
      placeholder: "Votre Client ID Trakt"
    }];
  }

  function onVerify(settings) {
    var clientId = String(settings && settings.traktClientId || "").trim();
    if (!clientId) {
      return Promise.resolve({ ok: false, message: "Saisissez le Client ID de votre application Trakt." });
    }
    return getJson("https://api.trakt.tv/search/tmdb/550?type=movie", clientId).then(function () {
      return { ok: true, message: "Client ID Trakt valide." };
    }).catch(function (error) {
      var message = error && error.message ? error.message : "Erreur inconnue";
      return { ok: false, message: "Vérification Trakt impossible : " + message + "." };
    });
  }

  return { getRatings: getRatings, onSettings: onSettings, onVerify: onVerify };
})();

function getRatings(type, id, context) {
  return TraktRatings.getRatings(type, id, context);
}

function onSettings() {
  return TraktRatings.onSettings();
}

function onVerify(settings) {
  return TraktRatings.onVerify(settings);
}

module.exports = {
  getRatings: getRatings,
  onSettings: onSettings,
  onVerify: onVerify
};
