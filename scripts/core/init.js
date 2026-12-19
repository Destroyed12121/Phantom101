const RelayInit = {
    DEFAULT_WISP: window.SITE_CONFIG?.defaultWisp || "wss://glseries.net/wisp/",
    WISP_SERVERS: window.SITE_CONFIG?.wispServers || [],
    BASE_PATH: new URL((window.PHANTOM_ROOT || '') + 'discover/', location.href).pathname,
    _pingCache: new Map(),
    _pingTTL: 60000,

    getStoredWisp() {
        try {
            if (window.Settings && typeof window.Settings.get === 'function') {
                const nested = window.Settings.get('proxServer');
                if (nested) return nested;
            }
        } catch (e) {}
        try {
            const legacy = localStorage.getItem('proxServer');
            if (legacy) return legacy;
        } catch (e) {}
        return this.DEFAULT_WISP;
    },

    getStoredAutoswitch() {
        try {
            if (window.Settings && typeof window.Settings.get === 'function') {
                const nested = window.Settings.get('wispAutoswitch');
                if (nested !== undefined && nested !== null) return nested !== false;
            }
        } catch (e) {}
        try {
            if (localStorage.getItem('wispAutoswitch') === 'false') return false;
        } catch (e) {}
        return true;
    },

    storeWisp(url) {
        try {
            if (window.Settings && typeof window.Settings.set === 'function') {
                window.Settings.set('proxServer', url);
                return;
            }
        } catch (e) {}
        try { localStorage.setItem('proxServer', url); } catch (e) {}
    },

    async ping(url, timeout = 1000) {
        try {
            if (!url || typeof url !== 'string') return { url, success: false };
            const now = Date.now();
            const cached = this._pingCache.get(url);
            if (cached && cached.result && (now - cached.at) < this._pingTTL) return cached.result;
            if (cached && cached.promise) return cached.promise;
            const promise = new Promise(res => {
                const start = Date.now();
                try {
                    const ws = new WebSocket(url);
                    const timer = setTimeout(() => { try { ws.close(); } catch (e) {} res({ url, success: false }); }, timeout);
                    ws.onopen = () => { clearTimeout(timer); const latency = Date.now() - start; try { ws.close(); } catch (e) {} res({ url, success: true, latency }); };
                    ws.onerror = () => { clearTimeout(timer); res({ url, success: false }); };
                    ws.onclose = () => {};
                } catch (e) { res({ url, success: false }); }
            }).then(result => {
                try { this._pingCache.set(url, { result, at: Date.now(), promise: null }); } catch (e) {}
                return result;
            });
            try { this._pingCache.set(url, { promise, result: cached ? cached.result : null, at: cached ? cached.at : 0 }); } catch (e) {}
            return promise;
        } catch (e) { return { url, success: false }; }
    },

    async findBest() {
        try {
            const current = this.getStoredWisp();
            const check = await this.ping(current, 800);
            if (check.success) return current;

            if (!this.getStoredAutoswitch() || !this.WISP_SERVERS.length) return current;

            const results = await Promise.all(this.WISP_SERVERS.map(s => { try { return this.ping(s.url, 1500); } catch (e) { return { url: s.url, success: false }; } }));
            const working = results.filter(r => r.success).sort((a, b) => a.latency - b.latency);
            return working[0]?.url || this.DEFAULT_WISP;
        } catch (e) { return this.DEFAULT_WISP; }
    },

    // Discover sets up Scramjet and bare-mux itself; the homepage only pre-installs its service worker.
    warm() {
        if (this._warm) return this._warm;
        this._warm = (async () => {
            if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
            try {
                const reg = await navigator.serviceWorker.register(this.BASE_PATH + "sw.js", { scope: this.BASE_PATH });
                const best = await this.findBest();
                this.storeWisp(best);
                let customWisps = [];
                try { customWisps = (window.Settings ? window.Settings.get('customWisps') : null) || []; } catch (e) { customWisps = []; }
                if (!Array.isArray(customWisps)) customWisps = [];
                const config = {
                    type: "config",
                    wispurl: best,
                    servers: [...this.WISP_SERVERS, ...customWisps],
                    autoswitch: this.getStoredAutoswitch()
                };
                const send = () => (reg.active || reg.waiting || reg.installing)?.postMessage(config);
                send(); setTimeout(send, 500);
            } catch (e) {
                console.warn('Discover SW warm-up failed:', e);
            }
        })();
        return this._warm;
    },

    watchIntent() {
        const warm = () => this.warm();
        const input = document.getElementById('search-input');
        if (input) {
            input.addEventListener('focus', warm, { once: true });
            input.addEventListener('input', warm, { once: true });
        }
        const onLink = (e) => {
            if (e.target.closest?.('a[href*="discover/"]')) warm();
        };
        document.addEventListener('pointerover', onLink, { passive: true });
        document.addEventListener('touchstart', onLink, { passive: true });
        document.addEventListener('focusin', onLink);
    }
};

window.RelayInit = RelayInit;
RelayInit.watchIntent();

(function () {
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a');
        if (!link || !link.href) return;

        try {
            const url = new URL(link.href, window.location.href);
            const isInternal = url.origin === window.location.origin &&
                !url.pathname.includes('discover/') &&
                !link.hasAttribute('download') &&
                link.target !== '_blank';

            if (isInternal && window.parent && window.parent.showLoading) {
                window.parent.showLoading();
            }
        } catch (e) { }
    });
})();

window.addEventListener('message', async (e) => {
    if (e.origin !== window.location.origin) return;
    if (e.data?.type === 'relay-fetch' && e.data.url) {
        try {
            const res = await fetch(e.data.url);
            e.source.postMessage({ type: 'relay-fetch-result', url: e.data.url, blob: await res.blob() }, e.origin);
        } catch (err) { }
    }
});
