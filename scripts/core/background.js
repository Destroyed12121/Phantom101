(function () {
    'use strict';

    if (window.BackgroundManager) return;

    const YOUTUBE_REGEX = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/;
    const DB_NAME = 'phantom-bg-cache';
    const DB_VERSION = 1;
    const STORE_NAME = 'images';
    const CACHE_EXPIRY = 7 * 24 * 60 * 60 * 1000;

    const colorToRgb = (color) => {
        try {
            if (!color || typeof color !== 'string') return '10, 10, 10';
            const rgbMatch = color.match(/^rgba?\(([^)]+)\)$/i);
            if (rgbMatch) {
                return rgbMatch[1].split(',').slice(0, 3).map(part => part.trim()).join(', ');
            }
            let hex = color.replace('#', '');
            if (hex.length === 3) hex = hex.split('').map(part => part + part).join('');
            const r = parseInt(hex.substring(0, 2), 16);
            const g = parseInt(hex.substring(2, 4), 16);
            const b = parseInt(hex.substring(4, 6), 16);
            if ([r, g, b].some(Number.isNaN)) return '10, 10, 10';
            return `${r}, ${g}, ${b}`;
        } catch (e) { return '10, 10, 10'; }
    };

    const getThemeBackgroundColor = (background, fallback = '#0a0a0a') => {
        try {
            if (!background) return fallback;
            if (typeof background === 'string') return background;
            if (typeof background === 'object' && background.type === 'color' && background.value) return background.value;
            return fallback;
        } catch (e) { return fallback; }
    };

    const ImageCache = {
        db: null,

        async open() {
            if (this.db) return this.db;
            return new Promise((resolve, reject) => {
                const request = indexedDB.open(DB_NAME, DB_VERSION);
                request.onerror = () => reject(request.error);
                request.onsuccess = () => {
                    this.db = request.result;
                    resolve(this.db);
                };
                request.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        const store = db.createObjectStore(STORE_NAME, { keyPath: 'url' });
                        store.createIndex('timestamp', 'timestamp');
                    }
                };
            });
        },

        async get(url) {
            try {
                const db = await this.open();
                return new Promise((resolve) => {
                    const tx = db.transaction(STORE_NAME, 'readonly');
                    const store = tx.objectStore(STORE_NAME);
                    const request = store.get(url);
                    request.onsuccess = () => {
                        const result = request.result;
                        if (result && (Date.now() - result.timestamp) < CACHE_EXPIRY) {
                            resolve(result.data);
                        } else {
                            resolve(null);
                        }
                    };
                    request.onerror = () => resolve(null);
                });
            } catch {
                return null;
            }
        },

        async set(url, data) {
            try {
                const db = await this.open();
                return new Promise((resolve) => {
                    const tx = db.transaction(STORE_NAME, 'readwrite');
                    const store = tx.objectStore(STORE_NAME);
                    store.put({ url, data, timestamp: Date.now() });
                    tx.oncomplete = () => resolve(true);
                    tx.onerror = () => resolve(false);
                });
            } catch {
                return false;
            }
        },

        async cleanup() {
            try {
                const db = await this.open();
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                const index = store.index('timestamp');
                const cutoff = Date.now() - CACHE_EXPIRY;

                index.openCursor().onsuccess = (e) => {
                    const cursor = e.target.result;
                    if (cursor) {
                        if (cursor.value.timestamp < cutoff) {
                            cursor.delete();
                        }
                        cursor.continue();
                    }
                };
            } catch { }
        }
    };

    const RelayManager = {
        iframe: null,
        ready: false,
        pending: new Map(),
        requestId: 0,

        init() {
            try {
                if (this.iframe) return;
                this.iframe = document.createElement('iframe');
                this.iframe.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:none;';
                this.iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
                this.iframe.src = this.getRelayPath();
                document.body.appendChild(this.iframe);
            } catch (e) {}

            try {
                window.addEventListener('message', (e) => {
                    try {
                        if (e.origin !== window.location.origin) return;
                        if (e.source !== RelayManager.iframe?.contentWindow) return;
                        if (e.data?.type === 'bg-relay-ready') {
                            this.ready = true;
                        } else if (e.data?.type === 'bg-relay-response' && e.data.requestId) {
                            const resolver = this.pending.get(e.data.requestId);
                            if (resolver) {
                                this.pending.delete(e.data.requestId);
                                if (e.data.success) {
                                    resolver.resolve(e.data.data);
                                } else {
                                    resolver.reject(new Error(e.data.error));
                                }
                            }
                        }
                    } catch (err) {}
                });
            } catch (e) {}
        },

        getRelayPath() {
            const script = document.querySelector('script[src*="background.js"]');
            if (script) {
                const src = script.getAttribute('src');
                if (src) return src.replace('background.js', 'background.html');
            }
            return 'scripts/core/background.html';
        },

        async waitForReady(timeout = 5000) {
            if (this.ready) return true;
            const start = Date.now();
            while (!this.ready && (Date.now() - start) < timeout) {
                await new Promise(r => setTimeout(r, 100));
            }
            return this.ready;
        },

        async relayImage(url) {
            if (!url || typeof url !== 'string') throw new Error('Invalid URL');
            if (!url.startsWith('http') && !url.startsWith('/')) {
                try { url = new URL(url, window.location.href).href; }
                catch (e) { throw new Error('Invalid URL format: ' + url); }
            }

            this.init();
            const isReady = await this.waitForReady();
            if (!isReady) throw new Error('Relay not ready');

            const id = ++this.requestId;
            return new Promise((resolve, reject) => {
                const timeout = setTimeout(() => {
                    this.pending.delete(id);
                    reject(new Error('Relay timeout'));
                }, 15000);

                this.pending.set(id, {
                    resolve: (data) => { clearTimeout(timeout); resolve(data); },
                    reject: (err) => { clearTimeout(timeout); reject(err); }
                });

                this.iframe.contentWindow.postMessage({ type: 'bg-relay-request', url, requestId: id }, window.location.origin);
            });
        },

        cleanup() {
            if (this.iframe) { this.iframe.remove(); this.iframe = null; }
            this.pending.clear();
            this.ready = false;
        }
    };


    const BackgroundManager = {
        container: null,
        mediaLayer: null,
        elements: { video: null, image: null, iframe: null },
        current: { type: null, url: null },
        blobUrls: new Set(),
        requestId: 0,

        init() {
            try {
                this.container = document.createElement('div');
                this.container.className = 'phantom-background';
                this.container.innerHTML = '<div class="phantom-background-overlay"></div><div class="phantom-background-layer"></div>';
                this.mediaLayer = this.container.querySelector('.phantom-background-layer');
                document.body.insertBefore(this.container, document.body.firstChild);
            } catch (e) { return; }

            try { ImageCache.cleanup(); } catch (e) {}

            const apply = () => { try { this.applyBackground(); } catch (e) {} };
            try {
                window.addEventListener('settings-changed', apply);
                window.addEventListener('storage', apply);
            } catch (e) {}

            try {
                document.addEventListener('visibilitychange', () => {
                    try {
                        const video = this.elements.video;
                        if (!video) return;
                        if (document.hidden) video.pause();
                        else if (this.current.type === 'video') video.play().catch(() => { });
                    } catch (err) {}
                });
            } catch (e) {}

            apply();
        },

        applyBackground() {
            try {
                if (!this.container) return;

                let s = {};
                try { s = window.Settings?.getAll() || {}; } catch (e) { s = {}; }
                const custom = s.customBackground;
                const theme = s.background || {};
                let defaultTheme = null;
                try { defaultTheme = window.SITE_CONFIG?.defaults?.background; } catch (e) { defaultTheme = null; }
                const themeColor = getThemeBackgroundColor(theme, getThemeBackgroundColor(defaultTheme));

            let type = null, url = null, pos = null, overlay = 0;

            if (custom && custom.id !== 'none' && custom.type !== 'none') {
                let resolved = { ...custom };
                if (custom.id && custom.id !== 'custom') {
                    const preset = window.SITE_CONFIG?.backgroundPresets?.find(b => b.id === custom.id);
                    if (preset) resolved = { ...custom, ...preset };
                }
                ({ type, url, objectPosition: pos, overlay = 0.5 } = resolved);
            }

            document.documentElement.style.setProperty('--bg-overlay-rgb', colorToRgb(themeColor));
            if (typeof s.backgroundDim === 'number') overlay = s.backgroundDim;
            document.documentElement.style.setProperty('--bg-overlay', overlay);
            document.documentElement.style.setProperty('--bg-blur', (Number(s.backgroundBlur) || 0) + 'px');

            if (pos && typeof pos === 'string') {
                pos = pos.toLowerCase().trim().replace(/\s+/g, ' ')
                    .replace('topleft', 'top left').replace('topright', 'top right')
                    .replace('bottomleft', 'bottom left').replace('bottomright', 'bottom right')
                    .replace('centercenter', 'center').replace('centerleft', 'center left')
                    .replace('centerright', 'center right');
            }

            document.documentElement.style.setProperty('--bg-image-position', pos || 'center');

            if (!type || type === 'none' || (!url && type !== 'youtube')) {
                this.clear();
                return;
            }

            const thisRequest = ++this.requestId;
            this.clearMedia();
            this.current = { type, url };

            if (type === 'video' || url.match(/\.(mp4|webm|ogg|mov|m4v)$/i)) {
                this.createVideo(url, pos);
                this.activateBackground();
            } else if (type === 'youtube' || YOUTUBE_REGEX.test(url)) {
                this.createYouTube(url, pos);
                this.activateBackground();
            } else if (type === 'image') {
                try { this.handleImageBackground(url, pos, thisRequest); } catch (e) {}
            }
            } catch (e) {}
        },

        async handleImageBackground(url, pos, thisRequest) {
            const isStale = () => this.requestId !== thisRequest;
            let useRelay = true;
            try { useRelay = window.Settings?.get('backgroundRelay') !== false; } catch (e) { useRelay = true; }

            if (!useRelay) {
                this.createImage(url, pos);
                return;
            }

            const cached = await ImageCache.get(url);
            if (cached) {
                if (isStale()) return;
                this.createImage(cached, pos, url);
                return;
            }

            try {
                const base64Data = await RelayManager.relayImage(url);
                if (isStale()) return;
                ImageCache.set(url, base64Data);
                this.createImage(base64Data, pos, url);
            } catch (err) {
                if (isStale()) return;
                console.warn('Background relay failed, using fallback', err);
                this.createImage(url, pos);
            }
        },

        activateBackground() {
            this.container.classList.add('active');
            document.documentElement.classList.add('phantom-bg-active');
            document.body.classList.add('phantom-bg-active');
        },

        createVideo(url, pos) {
            const el = Object.assign(document.createElement('video'), {
                className: 'phantom-background-media', src: url, autoplay: true, loop: true, muted: true, playsInline: true, volume: 0
            });
            if (pos) el.style.objectPosition = pos;
            this.elements.video = el;
            this.mediaLayer.appendChild(el);
        },

        createImage(src, pos, fallbackSrc = null) {
            const el = Object.assign(document.createElement('img'), { className: 'phantom-background-media', src: src });
            if (pos) el.style.objectPosition = pos;
            el.onload = () => this.activateBackground();
            el.onerror = () => {
                if (fallbackSrc && el.src !== fallbackSrc) {
                    const nextSrc = fallbackSrc;
                    fallbackSrc = null;
                    el.src = nextSrc;
                    return;
                }
                if (this.elements.image === el) this.clear();
            };
            this.elements.image = el;
            this.mediaLayer.appendChild(el);
        },

        createYouTube(url, pos) {
            const id = url.match(YOUTUBE_REGEX)?.[1];
            if (!id) return;
            const el = Object.assign(document.createElement('iframe'), {
                className: 'phantom-background-media',
                src: `https://www.youtube.com/embed/${id}?autoplay=1&loop=1&playlist=${id}&controls=0&modestbranding=1&rel=0&mute=1&enablejsapi=1`,
                allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture'
            });
            if (pos) el.style.objectPosition = pos;
            this.elements.iframe = el;
            this.mediaLayer.appendChild(el);
        },

        clearMedia() {
            Object.entries(this.elements).forEach(([key, el]) => {
                if (!el) return;
                if (key === 'video') { el.pause(); el.src = ''; }
                if (key === 'iframe') el.src = 'about:blank';
                el.remove();
                this.elements[key] = null;
            });
            this.blobUrls.forEach(url => URL.revokeObjectURL(url));
            this.blobUrls.clear();
        },

        clear() {
            this.clearMedia();
            this.current = { type: null, url: null };
            document.documentElement.classList.remove('phantom-bg-active');
            document.body.classList.remove('phantom-bg-active');
            if (this.container) this.container.classList.remove('active');
        },

        cleanup() {
            this.clearMedia();
            RelayManager.cleanup();
        }
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => BackgroundManager.init());
    else BackgroundManager.init();
    window.BackgroundManager = BackgroundManager;
})();
