/* Siamsil offline rules, shared by the service worker (public/sw.js, via importScripts) and the unit tests
   (lib/offline.test.ts). Plain script, no imports: it runs in a service worker. Keep the version in step with sw.js. */
(function (scope) {
  var VERSION = "v1";
  var PAGE_CACHE = "siamsil-pages-" + VERSION;
  var STATIC_CACHE = "siamsil-static-" + VERSION;
  /** How many visited pages are kept for offline reading; the oldest go first. */
  var MAX_PAGES = 80;
  /** Pages saved when the service worker installs, so they work offline from the first visit. */
  var PRECACHE_PAGES = ["/offline", "/literature", "/workspace"];
  /** The owner's private Studio and anything account-related are never stored. */
  var PRIVATE_PREFIXES = ["/studio", "/signin", "/signup", "/profile"];

  /**
   * What the service worker does with a request:
   * "page"   - a page: live first, the saved copy when offline, else the Offline page;
   * "static" - a build file with a content hash: saved once, served from the device;
   * "asset"  - an image, font or icon: served from the device, refreshed in the background;
   * "none"   - left to the browser (API data, Studio, other sites, anything not a GET).
   */
  function strategy(request) {
    var url = new URL(request.url);
    if (request.method !== "GET") return "none";
    if (url.origin !== request.origin) return "none";
    var path = url.pathname;
    if (PRIVATE_PREFIXES.some(function (prefix) { return path === prefix || path.indexOf(prefix + "/") === 0; })) return "none";
    if (path.indexOf("/api/") === 0 || path === "/health" || path === "/sw.js" || path === "/sw-rules.js") return "none";
    // Data requests that Next.js makes while moving between pages: left to the network (the router falls back to a
    // full page load, which the "page" rule then answers when offline).
    if (url.searchParams.has("_rsc") || request.rsc) return "none";
    if (path.indexOf("/_next/static/") === 0) return "static";
    if (request.mode === "navigate") return "page";
    if (/\.(png|jpe?g|webp|svg|ico|woff2?|ttf|css)$/i.test(path) || path === "/manifest.webmanifest") return "asset";
    return "none";
  }

  /** Build files that a saved page needs, found in its HTML (so a page saved at install also works offline). */
  function staticFilesIn(html) {
    var found = html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [];
    return found.filter(function (item, index) { return found.indexOf(item) === index; });
  }

  /** A short name for a saved page, from its title (the Offline page lists them). */
  function titleOf(html) {
    var match = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
    if (!match) return "";
    return match[1].replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s*[|·–-]\s*Siamsil.*$/i, "").trim();
  }

  scope.SiamsilOffline = { VERSION: VERSION, PAGE_CACHE: PAGE_CACHE, STATIC_CACHE: STATIC_CACHE, MAX_PAGES: MAX_PAGES, PRECACHE_PAGES: PRECACHE_PAGES, PRIVATE_PREFIXES: PRIVATE_PREFIXES, strategy: strategy, staticFilesIn: staticFilesIn, titleOf: titleOf };
})(typeof self !== "undefined" ? self : globalThis);
