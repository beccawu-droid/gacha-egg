// 離線快取：第一次打開就把遊戲檔案全部存起來，之後沒網路也能玩。改版時把 VER 加 1。
const VER = "egg-v1";
const FILES = [
 "./",
 "index.html",
 "physics.js",
 "manifest.webmanifest",
 "assets/web/apple-touch-icon.png",
 "assets/web/bg-arcade.jpg",
 "assets/web/fig-01.png",
 "assets/web/fig-02.png",
 "assets/web/fig-03.png",
 "assets/web/fig-04.png",
 "assets/web/fig-05.png",
 "assets/web/fig-06.png",
 "assets/web/fig-07.png",
 "assets/web/fig-08.png",
 "assets/web/fig-09.png",
 "assets/web/fig-10.png",
 "assets/web/handle-lever.png",
 "assets/web/icon-192.png",
 "assets/web/icon-512.png",
 "assets/web/icon-coin.png",
 "assets/web/logo-frame.png",
 "assets/web/machine-body.png",
 "assets/web/machine-cap.png",
 "assets/web/result-capsule-blue.png",
 "assets/web/result-capsule-gold.png",
 "assets/web/result-capsule-purple.png",
 "assets/web/result-capsule-white.png",
 "assets/web/result-crown-laurel.png",
 "assets/web/tilt-burst.png"
];
self.addEventListener("install", e => { e.waitUntil(caches.open(VER).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin === location.origin) {
    // 自己的檔案：先拿網路最新版，失敗才用快取（改版後重開就會更新）
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VER).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    // 字型：有快取就用快取
    e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => { const c = r.clone(); caches.open(VER).then(x => x.put(e.request, c)); return r; })));
  }
});
