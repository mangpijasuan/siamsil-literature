/* Siamsil service worker: keeps the pages people visit readable offline and makes the site installable.
   Rules live in sw-rules.js (unit tested). Pages are always fetched live first; a saved copy is shown only when the
   network fails. Nothing private, no API data and nothing sent to the server is stored. */
importScripts("/sw-rules.js");
var R = self.SiamsilOffline;
var NETWORK_TIMEOUT_MS = 6000;

self.addEventListener("install", function (event) {
  event.waitUntil((async function () {
    var pages = await caches.open(R.PAGE_CACHE);
    var statics = await caches.open(R.STATIC_CACHE);
    for (var i = 0; i < R.PRECACHE_PAGES.length; i++) {
      try {
        var response = await fetch(R.PRECACHE_PAGES[i], { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) continue;
        var html = await response.clone().text();
        await pages.put(R.PRECACHE_PAGES[i], response);
        var files = R.staticFilesIn(html);
        await Promise.all(files.map(function (file) { return statics.add(file).catch(function () {}); }));
      } catch { /* offline during install: the page will be saved on its next visit */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", function (event) {
  event.waitUntil((async function () {
    var keep = [R.PAGE_CACHE, R.STATIC_CACHE];
    var names = await caches.keys();
    await Promise.all(names.filter(function (name) { return name.indexOf("siamsil-") === 0 && keep.indexOf(name) < 0; }).map(function (name) { return caches.delete(name); }));
    await self.clients.claim();
  })());
});

async function trimPages(cache) {
  var keys = await cache.keys();
  var extra = keys.length - R.MAX_PAGES;
  // Oldest first; the pages saved at install (the Offline page among them) are always kept.
  for (var i = 0; i < keys.length && extra > 0; i++) {
    if (R.PRECACHE_PAGES.indexOf(new URL(keys[i].url).pathname) >= 0) continue;
    await cache.delete(keys[i]);
    extra--;
  }
}

async function page(request) {
  var cache = await caches.open(R.PAGE_CACHE);
  var saved = await cache.match(request, { ignoreVary: true });
  var live = fetch(request).then(async function (response) {
    // Only complete HTML pages are saved (not errors or redirects). Next.js marks pages that change per request as
    // no-store for the HTTP cache; they are still public pages, so they are kept for offline reading. Private areas
    // never reach here (sw-rules.js leaves them to the browser).
    var type = response.headers.get("Content-Type") || "";
    if (response.ok && response.type === "basic" && type.indexOf("text/html") === 0) {
      await cache.delete(request, { ignoreVary: true });
      await cache.put(request, response.clone()).catch(function () {});
      trimPages(cache).catch(function () {});
    }
    return response;
  });
  try {
    if (!saved) return await live;
    // With a saved copy, a very slow network falls back to it after a while (and the live copy still updates it).
    var timer;
    try {
      return await Promise.race([
        live,
        new Promise(function (_, reject) { timer = setTimeout(function () { reject(new Error("timeout")); }, NETWORK_TIMEOUT_MS); }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    if (saved) return saved;
    var offline = await cache.match("/offline");
    return offline || new Response("<h1>You're offline</h1><p>Siamsil will load when you're back online.</p>", { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}

async function staticFile(request) {
  var cache = await caches.open(R.STATIC_CACHE);
  var saved = await cache.match(request);
  if (saved) return saved;
  var response = await fetch(request);
  if (response.ok) cache.put(request, response.clone()).catch(function () {});
  return response;
}

async function asset(request) {
  var cache = await caches.open(R.STATIC_CACHE);
  var saved = await cache.match(request);
  var live = fetch(request).then(function (response) {
    if (response.ok && response.type === "basic") cache.put(request, response.clone()).catch(function () {});
    return response;
  }).catch(function () { return saved; });
  return saved || live;
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  var kind = R.strategy({ url: request.url, method: request.method, mode: request.mode, origin: self.location.origin, rsc: request.headers.get("RSC") === "1" });
  if (kind === "page") event.respondWith(page(request));
  else if (kind === "static") event.respondWith(staticFile(request));
  else if (kind === "asset") event.respondWith(asset(request));
});

// The Offline page can ask for its saved copies to be removed (shared or borrowed devices). The pages saved at install
// stay, so the Offline page itself keeps working.
self.addEventListener("message", function (event) {
  if (!event.data || event.data.type !== "siamsil:clear-offline") return;
  event.waitUntil(caches.open(R.PAGE_CACHE).then(async function (cache) {
    var keys = await cache.keys();
    await Promise.all(keys.filter(function (key) { var url = new URL(key.url); return R.PRECACHE_PAGES.indexOf(url.pathname) < 0 || url.search; }).map(function (key) { return cache.delete(key); }));
    if (event.source) event.source.postMessage({ type: "siamsil:offline-cleared" });
  }));
});
