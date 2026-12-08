// Offline cache: once the game has loaded, it keeps working without a connection.
const CACHE = 'brps-v12'
const ASSETS = [
    './',
    './index.html',
    './style.css',
    './main.js',
    './manifest.json',
    './privacy.html',
    './safety.html',
    './image/bomb.png',
    './image/rock.png',
    './image/paper.png',
    './image/scissors.png',
    './image/blank.png',
    './icons/icon-192.png',
    './icons/icon-512.png',
]

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)))
    self.skipWaiting()
})

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    )
})

// Network first, so a new version is picked up. Cached copy when offline.
self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return
    event.respondWith(
        fetch(event.request)
            .then(response => {
                const copy = response.clone()
                caches.open(CACHE).then(cache => cache.put(event.request, copy))
                return response
            })
            .catch(() => caches.match(event.request))
    )
})
