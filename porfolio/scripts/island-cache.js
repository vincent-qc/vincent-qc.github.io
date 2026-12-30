// The build supplies the exact content-hashed files for this version.
const cacheName = 'portfolio-islands-v1'
const assets = new Set(files.map(file => new URL(file, self.registration.scope).href))

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([self.clients.claim(), prune().catch(() => {})]))
})

async function prune() {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  await Promise.all(keys.filter(key => !assets.has(key.url)).map(key => cache.delete(key)))
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || !assets.has(request.url)) return
  event.respondWith(load(event))
})

async function load(event) {
  const { request } = event
  let cache
  try {
    cache = await caches.open(cacheName)
    const hit = await cache.match(request)
    if (hit) return hit
  } catch {
    // Cache storage can be disabled or full. Continue with the network.
  }
  const response = await fetch(request)
  if (cache && response.status === 200 && !response.redirected &&
      !response.headers.get('content-type')?.includes('text/html')) {
    event.waitUntil(cache.put(request, response.clone()).catch(() => {}))
  }
  return response
}
