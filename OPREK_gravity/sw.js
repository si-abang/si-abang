const CACHE_NAME = 'si-abang-v2'; // [PHASE 2] Version bumped for new file structure
const ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './css/custom.css',       // [PHASE 2] External CSS
    './js/app.js',            // [PHASE 2] External JS
    './index_files/saved_resource',
    './index_files/css2',
    './index_files/lucide@latest',
    './index_files/chart.js.download',
    './index_files/Sortable.min.js.download',
    './index_files/html2pdf.bundle.min.js.download'
];

// Install: Cache essential assets
self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            console.log('[Service Worker] Caching Shell Assets (v2)');
            return cache.addAll(ASSETS);
        })
    );
    self.skipWaiting();
});

// Activate: Cleanup old caches
self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.map((k) => {
                    if (k !== CACHE_NAME) {
                        console.log('[Service Worker] Removing old cache:', k);
                        return caches.delete(k);
                    }
                })
            );
        })
    );
    self.clients.claim(); // [PHASE 2] Immediately take control
});

// [PHASE 2] Hybrid Fetch Strategy:
// - Static assets (CSS/JS/fonts): Cache-First (fast repeat loads)
// - API/Firebase: Network-Only (always fresh data)
// - HTML pages: Network-First with cache fallback (offline support)
self.addEventListener('fetch', (e) => {
    // Skip non-GET requests and Firebase/external API URLs
    if (e.request.method !== 'GET' || 
        e.request.url.includes('firestore.googleapis.com') ||
        e.request.url.includes('firebase') ||
        e.request.url.includes('cloudinary') ||
        e.request.url.includes('google-analytics') ||
        e.request.url.includes('googleapis.com/identitytoolkit') ||
        e.request.url.startsWith('chrome-extension')) {
        return;
    }

    const url = new URL(e.request.url);

    // Cache-First for static assets (CSS, JS, images, fonts)
    if (url.pathname.match(/\.(css|js|png|jpg|jpeg|webp|svg|woff2?|ttf)$/) ||
        url.pathname.includes('/index_files/')) {
        e.respondWith(
            caches.match(e.request).then((cached) => {
                if (cached) return cached;
                return fetch(e.request).then((res) => {
                    const resClone = res.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(e.request, resClone);
                    });
                    return res;
                });
            })
        );
        return;
    }

    // Network-First for HTML pages
    e.respondWith(
        fetch(e.request)
            .then((res) => {
                const resClone = res.clone();
                caches.open(CACHE_NAME).then((cache) => {
                    cache.put(e.request, resClone);
                });
                return res;
            })
            .catch(() => {
                return caches.match(e.request);
            })
    );
});
