(function () {
    'use strict';

    const YT_API_SRC = 'https://www.youtube.com/iframe_api';
    const YT_SEARCH_URL = 'https://ytsearch.leelive2021.workers.dev/';
    let apiPromise = null;

    function ensureYouTubeApi() {
        if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
        if (apiPromise) return apiPromise;
        apiPromise = new Promise((resolve) => {
            if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
                const tag = document.createElement('script');
                tag.src = YT_API_SRC;
                const first = document.getElementsByTagName('script')[0];
                if (first && first.parentNode) first.parentNode.insertBefore(tag, first);
                else document.head.appendChild(tag);
            }
            const previous = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = function () {
                if (typeof previous === 'function') {
                    try { previous(); } catch {}
                }
                resolve(window.YT);
            };
            let attempts = 0;
            const timer = setInterval(() => {
                attempts += 1;
                if ((window.YT && window.YT.Player) || attempts > 100) {
                    clearInterval(timer);
                    resolve(window.YT);
                }
            }, 100);
        });
        return apiPromise;
    }

    function readVideoCache() {
        try {
            const parsed = JSON.parse(localStorage.getItem('phantom_video_cache') || '{}');
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    }

    function writeVideoCache(cache) {
        try {
            const entries = Object.entries(cache || {}).slice(-100);
            localStorage.setItem('phantom_video_cache', JSON.stringify(Object.fromEntries(entries)));
        } catch {}
    }

    async function lookupYouTubeId(query) {
        const text = String(query || '').trim();
        if (!text) return '';
        const cache = readVideoCache();
        if (cache[text]) return cache[text];
        const res = await fetch(`${YT_SEARCH_URL}?q=${encodeURIComponent(text)}`);
        if (!res.ok) throw new Error(`YouTube lookup failed: ${res.status}`);
        const data = await res.json();
        const id = data && data.data && data.data.items && data.data.items[0] && data.data.items[0].id
            ? data.data.items[0].id.videoId || ''
            : '';
        if (!id) return '';
        cache[text] = id;
        writeVideoCache(cache);
        return id;
    }

    window.YouTubeHelper = {
        API_SRC: YT_API_SRC,
        ensureApi: ensureYouTubeApi,
        lookupId: lookupYouTubeId,
        readCache: readVideoCache,
        writeCache: writeVideoCache
    };
})();
