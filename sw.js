const ROOT = new URL("./", self.location.href);
const CACHE_PREFIX = `academy-sba:${ROOT.pathname}:`;
const CACHE = `${CACHE_PREFIX}v38`;
const FILES = [
  "./pages/eventos.html", "./js/eventos.js", "./js/eventos-datos.js", "./css/eventos.css",
  "./pages/examen.html", "./js/examen.js", "./js/examen-horario.js",
  "./css/academia.css", "./js/appearance.js", "./js/settings.js",
  "./", "./index.html", "./css/global.css", "./css/login.css", "./css/portal.css", "./css/tasks.css", "./css/economy.css", "./css/community.css",
  "./js/app.js", "./js/firebase-config.js", "./js/router.js", "./js/tasks.js", "./js/house.js", "./js/economy.js", "./js/community.js", "./js/discipline.js", "./js/students.js", "./js/reports.js", "./js/pwa.js",
  "./pages/home.html", "./pages/reglas.html", "./pages/lore.html", "./pages/ajustes.html", "./pages/casa.html", "./pages/calendario.html", "./pages/tareas.html", "./pages/tienda.html", "./pages/solicitudes.html", "./pages/alumnos.html", "./pages/reportes.html",
  "./assets/images/coin.png", "./assets/images/members/default-member.svg",
  "./assets/images/escudos/concordia.png", "./assets/images/escudos/divitiae.png", "./assets/images/escudos/fatum.png", "./assets/images/escudos/virtus.png",
  "./assets/icons/icon-192.png", "./assets/icons/icon-512.png", "./assets/icons/icon-maskable-512.png", "./assets/icons/apple-touch-icon.png",
  "./pwa/manifest.webmanifest", "./pwa/offline.html", "./js/offline.js", "./assets/images/logo.png"
].map(path => new URL(path, ROOT).href);

self.addEventListener("install", event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES))));
self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key === CACHE) continue;
    if (key.startsWith(CACHE_PREFIX)) await caches.delete(key);
    if (key.startsWith("academia-bans-")) {
      const legacy = await caches.open(key);
      if (await legacy.match(new URL("./index.html", ROOT).href)) await caches.delete(key);
    }
  }
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(async () => {
      const cache = await caches.open(CACHE);
      const url = new URL("./pwa/offline.html", ROOT);
      const offline = await cache.match(url.href);
      if (!offline) return Response.error();
      const base = url.href.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
      const html = (await offline.text()).replace("<head>", `<head><base href="${base}">`);
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }));
    return;
  }
  if (!FILES.includes(url.href)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request)).then(cached => cached || fetch(event.request)));
});
