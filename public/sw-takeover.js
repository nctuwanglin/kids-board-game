/*
 * Loaded by the service worker. Releases up to December 2026 waited for a parent to find the
 * update button, so phones stayed on an old board and old recordings. Pages from those releases
 * cannot answer the question below: replace them as soon as the new release is downloaded.
 * Newer pages answer, and pick a moment between games themselves.
 */
const outdated = [];

function answers(client) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve(true);
    setTimeout(() => resolve(false), 1500);
    client.postMessage({ type: 'QIQI_RELEASE_PROBE' }, [channel.port2]);
  });
}

self.addEventListener('install', (event) => {
  if (!self.registration.active) return;
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const known = await Promise.all(pages.map(answers));
    outdated.push(...pages.filter((_, index) => !known[index]).map(({ id }) => id));
    if (outdated.length > 0) await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  if (outdated.length === 0) return;
  event.waitUntil((async () => {
    await self.clients.claim();
    const pages = await self.clients.matchAll({ type: 'window' });
    // Not awaited: the reload is served by this worker, which first has to finish activating.
    for (const page of pages) if (outdated.includes(page.id)) page.navigate(page.url).catch(() => {});
  })());
});
