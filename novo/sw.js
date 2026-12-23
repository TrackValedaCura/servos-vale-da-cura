/* Este endereço virou o principal: desliga a cópia guardada que ficou nos aparelhos. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.registration.unregister()));
