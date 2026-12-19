// Minimal service worker so phones offer "Add to Home Screen". It doesn't cache anything,
// so a new version of the app is always picked up straight away.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
