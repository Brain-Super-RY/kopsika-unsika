const CACHE_NAME = "kopsika-shell-v1";
const STATIC_SHELL = ["/icon.svg", "/manifest.webmanifest"];
const SAFE_NAV_ROUTES = new Set(["/", "/katalog", "/kasir", "/login"]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function offlineFallbackResponse() {
  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Kopsika Offline</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#fbf7ef;color:#1c1b19;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}
    main{max-width:420px;background:#fff;border:1px solid #d5cab6;border-radius:12px;padding:24px}
    h1{font-size:20px;margin:0 0 8px}
    p{font-size:14px;color:#5a5245;line-height:1.5;margin:0 0 16px}
    button{background:#b07d00;color:#fff;border:0;border-radius:8px;padding:10px 18px;font-weight:600;cursor:pointer}
  </style>
</head>
<body>
  <main>
    <h1>Koneksi Terputus</h1>
    <p>Perangkat sedang offline. Bila menggunakan Kasir POS, antrean transaksi tersimpan lokal di browser ini dan akan tersinkron saat koneksi kembali.</p>
    <button onclick="location.reload()">Muat Ulang</button>
  </main>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/manifest.webmanifest";

  if (isStaticAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res.ok) {
              cache.put(request, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => null);
        return cached || (await networkPromise) || Response.error();
      })
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && SAFE_NAV_ROUTES.has(url.pathname)) {
            const clone = res.clone();
            caches
              .open(CACHE_NAME)
              .then((c) => c.put(request, clone))
              .catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || offlineFallbackResponse();
        })
    );
  }
});
