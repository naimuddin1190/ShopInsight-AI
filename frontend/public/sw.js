// Interviewer-Ai app worker. It never stores interview data: every page and every answer comes from the network.
// When the phone has no connection, a page opened from the home screen shows a short offline note instead of an error.
const OFFLINE = "si-offline-v1";
const PAGE = `<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Interviewer-Ai</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;font-family:system-ui,'Noto Sans Bengali',sans-serif;background:#f3f6f5;color:#10201d;text-align:center">
<div style="padding:24px;max-width:340px"><img src="/icons/icon-192.png" width="72" height="72" alt="" style="border-radius:18px">
<h1 style="font-size:20px">ইন্টারনেট সংযোগ নেই</h1><p style="color:#5a6b67">সংযোগ ফিরলে আবার চেষ্টা করুন।<br>No internet connection. Please try again when you are back online.</p>
<button onclick="location.reload()" style="background:#0b6b5c;color:#fff;border:0;border-radius:12px;padding:12px 20px;font-size:16px">আবার চেষ্টা / Retry</button></div></body></html>`;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(OFFLINE).then((c) => c.add("/icons/icon-192.png")).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== OFFLINE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).catch(() => new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } })));
  } else if (new URL(r.url).pathname === "/icons/icon-192.png") {
    e.respondWith(fetch(r).catch(() => caches.match(r)));
  }
});
