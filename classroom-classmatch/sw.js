/* 通信が切れても、ページを開けるようにするための仕組み（Service Worker）
   通信できるときは必ず最新のファイルを取りに行き、できないときだけ端末に控えたものを使います。 */
const VER = "signage-v1";
const FILES = ["./", "index.html", "style.css", "config.js", "core.js", "demo.js", "signage.js"];

const keyOf = url => { const u = new URL(url, location.href); return new Request(u.origin + u.pathname); };

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(VER)
      .then(c => Promise.all(FILES.map(f =>
        fetch(new Request(f, { cache: "reload" })).then(res => { if (res.ok) return c.put(keyOf(res.url || f), res); })
      )))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;   // スプレッドシートへの通信には触らない
  e.respondWith((async () => {
    const cache = await caches.open(VER);
    const key = keyOf(r.url);
    const net = fetch(r, { cache: "no-cache" }).then(res => { if (res.ok) cache.put(key, res.clone()); return res; });
    net.catch(() => {});
    try {
      return await Promise.race([net, new Promise((_, rej) => setTimeout(rej, 3000))]);
    } catch (err) {
      return (await cache.match(key)) || net;
    }
  })());
});
