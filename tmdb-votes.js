/* Nuvio tvOS plugin: display TMDB's global vote count as a custom badge. */
var TmdbVotes = (function () {
  var SOURCE = "tmdb-votes";
  var CACHE_TTL_MS = 24 * 60 * 60 * 1000;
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
    var fromContext = context && validTmdbId(context.tmdbId);
    if (fromContext) return fromContext;

    var raw = String(id == null ? "" : id).trim();
    raw = raw.replace(/:\d+:\d+$/, "");
    if (raw.indexOf("tmdb:") === 0 || raw.indexOf("tmdb/") === 0) raw = raw.slice(5);
    return validTmdbId(raw);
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
      if (typeof entry.value !== "number" || !isFinite(entry.value) || entry.value < 0) {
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
      // The badge still works when local storage is unavailable or full.
    }
  }

  function mediaPath(type, tmdbId) {
    var normalizedType = String(type || "").toLowerCase();
    if (normalizedType === "movie") return "movie/" + tmdbId;
    if (normalizedType === "series" || normalizedType === "tv") return "tv/" + tmdbId;
    return null;
  }

  function loadVoteCount(type, tmdbId, apiKey) {
    var path = mediaPath(type, tmdbId);
    if (!path) return Promise.resolve(null);

    var key = "tmdb-votes:v1:" + path.split("/")[0] + ":" + tmdbId;
    var cached = readCache(key);
    if (cached.hit) return Promise.resolve(cached.value);
    if (inFlight[key]) return inFlight[key];

    var url = "https://api.themoviedb.org/3/" + path + "?api_key=" + encodeURIComponent(apiKey);
    inFlight[key] = fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" }
    }).then(function (response) {
      if (!response || !response.ok) {
        throw new Error("TMDB HTTP " + (response ? response.status : 0));
      }
      return response.json();
    }).then(function (data) {
      var count = data && data.vote_count;
      if (typeof count !== "number" || !isFinite(count) || count < 0) return null;
      count = Math.floor(count);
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
    if (!apiKey || !tmdbId) return Promise.resolve([]);

    return loadVoteCount(type, tmdbId, apiKey).then(function (count) {
      return count === null ? [] : [{ source: SOURCE, value: count }];
    });
  }

  function onSettings() {
    return [{
      key: "tmdbApiKey",
      type: "text",
      label: "Clé API TMDB",
      description: "Clé API v3 TMDB, enregistrée dans les réglages de ce fournisseur.",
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
      return {
        ok: !!(response && response.ok),
        message: response && response.ok
          ? "Clé TMDB valide."
          : "TMDB a refusé la clé (HTTP " + (response ? response.status : 0) + ")."
      };
    }).catch(function () {
      return { ok: false, message: "Impossible de joindre TMDB. Vérifiez la connexion réseau." };
    });
  }

  return { getRatings: getRatings, onSettings: onSettings, onVerify: onVerify };
})();

function getRatings(type, id, context) {
  return TmdbVotes.getRatings(type, id, context);
}

function onSettings() {
  return TmdbVotes.onSettings();
}

function onVerify(settings) {
  return TmdbVotes.onVerify(settings);
}

module.exports = {
  getRatings: getRatings,
  onSettings: onSettings,
  onVerify: onVerify
};
