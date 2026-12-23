// Iron Man: Ultron Protocol service worker. The game ships as one self-contained HTML file,
// so keeping that document plus the manifest, icons and shell files in Cache
// Storage is enough to launch the installed app with no network at all.
const CACHE = 'iron-man-ultron-protocol-v4'
const SHELL = [
  // The whole game is this single document; caching it during install makes
  // the very first offline launch work without a prior online reload.
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
]

async function cacheShell() {
  const cache = await caches.open(CACHE)
  // Bypass the browser HTTP cache while installing so a redeploy replaces an
  // older cached copy immediately.
  await cache.addAll(SHELL.map(url => new Request(url, { cache: 'reload' })))
}

self.addEventListener('install', event => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Navigations are network-first so a new build appears on the next online
  // launch; the last good document is kept for offline launches.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then(cache => cache.put(new URL('./index.html', self.registration.scope).href, copy))
          }
          return response
        })
        .catch(async () => {
          const cache = await caches.open(CACHE)
          return (await cache.match(new URL('./index.html', self.registration.scope).href))
            || (await cache.match('./')) || Response.error()
        })
    )
    return
  }

  // Icons, manifest and any other same-origin asset: cache first, then network.
  event.respondWith(
    caches.match(request).then(hit => hit || fetch(request).then(response => {
      if (response && response.ok && /\.(?:png|svg|webmanifest)$/.test(url.pathname)) {
        const copy = response.clone()
        caches.open(CACHE).then(cache => cache.put(request, copy))
      }
      return response
    }))
  )
})
