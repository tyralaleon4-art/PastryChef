// Installation only. No fetch handler or Cache Storage: all requests stay with the browser.
self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});
