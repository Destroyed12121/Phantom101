const CACHE_NAME = 'phantom-offline-v21';
// Less used pages (music, player, settings, code, legal) are cached at runtime on first visit.
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './index2.html',
    './pages/games.html',
    './pages/movies.html',
    './pages/watch.html',
    './pages/chat.html',
    './favicon.svg',
    './config.js',
    './styles/base/main.css',
    './styles/base/background.css',
    './styles/base/layout.css',
    './styles/components/controls.css',
    './styles/components/media-shell.css',
    './styles/components/miniplayer.css',
    './styles/components/modals.css',
    './styles/pages/home.css',
    './styles/pages/error.css',
    './styles/pages/games.css',
    './styles/pages/movies.css',
    './styles/pages/watch.css',
    './styles/pages/chat.css',
    './components/topbar.css',
    './components/topbar.js',
    './components/footer.js',
    './components/miniplayer.js',
    './components/back-to-top.js',
    './scripts/core/init.js',
    './scripts/core/utils.js',
    './scripts/core/background.js',
    './scripts/core/settings.js',
    './scripts/core/notifications.js',
    './scripts/core/cloaking.js',
    './scripts/core/rotation.js',
    './scripts/ui/controls.js',
    './scripts/home/home.js',
    './scripts/home/omnibox.js',
    './scripts/home/news.js',
    './scripts/home/quotes.js',
    './scripts/community/phantomchat.js',
    './scripts/media/audio-engine.js',
    './scripts/media/youtube-helper.js',
    './scripts/media/song-row.js',
    './scripts/media/games.js',
    './scripts/media/gloader.js',
    './scripts/media/game-stats.js',
    './scripts/media/continue-watching.js',
    './scripts/media/movies.js',
    './scripts/media/watch.js',
    './scripts/pages/chat.js',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css'
];

const GAME_CACHE = 'phantom-games-v1';
const COVERS_SWR = 'phantom-covers-v1';

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            const jobs = ASSETS_TO_CACHE.map((asset) =>
                cache.add(asset).catch((error) => {
                    console.warn('[SW] precache skipped:', asset, error);
                    return undefined;
                })
            );
            return Promise.all(jobs);
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keyList) => {
            return Promise.all(keyList.map((key) => {
                if (key !== CACHE_NAME && key !== GAME_CACHE && key !== COVERS_SWR) {
                    return caches.delete(key);
                }
            }));
        })
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);

    const isFontAwesome = event.request.url.includes('cdnjs.cloudflare.com/ajax/libs/font-awesome');
    if ((url.origin !== location.origin && !isFontAwesome) || url.pathname.includes('/discover/')) {
        if (url.hostname.includes('cdn.jsdelivr.net') && url.pathname.endsWith('.html')) {
            event.respondWith(
                caches.open(GAME_CACHE).then(cache => {
                    return cache.match(event.request).then(cached => {
                        const cachedType = cached?.headers.get('content-type') || '';
                        const useCached = cached && cachedType.includes('html');
                        const fetchPromise = fetch(event.request).then(async (response) => {
                            const len = Number(response.headers.get('content-length') || 0);
                            const headers = new Headers(response.headers);
                            headers.set('Content-Type', 'text/html; charset=utf-8');
                            const fixed = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
                            if (response.ok && (!len || len > 500)) cache.put(event.request, fixed.clone());
                            return fixed;
                        }).catch(() => cached);
                        return useCached ? cached : fetchPromise;
                    });
                })
            );
            return;
        }
        if (url.hostname.includes('cdn.jsdelivr.net') && (
            url.href.includes('/covers@main/') ||
            url.href.includes('/Games-lib/') ||
            /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(url.pathname) ||
            url.pathname.endsWith('/zones.json') ||
            url.pathname.endsWith('/multi.json')
        )) {
            event.respondWith(
                caches.open(COVERS_SWR).then(async (cache) => {
                    const cached = await cache.match(event.request);
                    const network = fetch(event.request).then((response) => {
                        if (response && response.ok) cache.put(event.request, response.clone());
                        return response;
                    }).catch(() => cached);
                    return cached || network;
                })
            );
            return;
        }
        return;
    }

    // Cached copy answers instantly; a background fetch refreshes it for the next visit.
    const refresh = fetch(event.request).then((response) => {
        const cacheable = response && response.ok && !response.redirected &&
            (response.type === 'basic' || response.type === 'cors') && !event.request.headers.has('range');
        if (cacheable) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)).catch(() => {});
        }
        return response;
    });
    event.respondWith(
        caches.match(event.request).then((cachedResponse) => {
            if (cachedResponse) {
                event.waitUntil(refresh.catch(() => {}));
                return cachedResponse;
            }
            return refresh.catch(async () => {
                if (event.request.mode === 'navigate') {
                    return (await caches.match('./index.html')) || (await caches.match('./index2.html')) || Response.error();
                }
                return Response.error();
            });
        })
    );
});
