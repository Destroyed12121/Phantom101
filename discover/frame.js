(function () {
    'use strict';

    const currentScript = document.currentScript;
    const scriptUrl = new URL(currentScript?.src || './frame.js', document.baseURI);
    const baseUrl = new URL('./', scriptUrl);
    const basePath = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;

    const DEFAULT_WISP = window.SITE_CONFIG?.defaultWisp || 'wss://glseries.net/wisp/';
    const EPOXY_URL = 'https://cdn.jsdelivr.net/npm/@mercuryworkshop/epoxy-transport@2.1.28/dist/index.mjs';
    const LIBCURL_URL = 'https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/library.mjs';
    const SCRAMJET_ALL_URL = 'https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/JS/sj.all.js';

    let scramjetInstance = null;
    let connectionInstance = null;
    let connectionReady = false;
    let scramjetRetries = 0;
    let initPromise = null;
    let serviceWorkerPromise = null;
    let serviceWorkerRegistration = null;
    let serviceWorkerListenerAttached = false;
    let runtimeTransportStatus = null;

    const messageListeners = new Set();
    const transportStatusListeners = new Set();

    function getStoredSettings() {
        try {
            return JSON.parse(localStorage.getItem('phantom_settings') || '{}');
        } catch {
            return {};
        }
    }

    function getSetting(key, fallback) {
        if (window.Settings && typeof window.Settings.get === 'function') {
            const value = window.Settings.get(key);
            if (value !== undefined) return value;
        }

        const stored = getStoredSettings();
        if (stored[key] !== undefined) return stored[key];

        const legacyValue = localStorage.getItem(key);
        if (legacyValue !== null) {
            if (legacyValue === 'true') return true;
            if (legacyValue === 'false') return false;
            try {
                return JSON.parse(legacyValue);
            } catch {
                return legacyValue;
            }
        }

        return fallback;
    }

    function setSetting(key, value) {
        if (window.Settings && typeof window.Settings.set === 'function') {
            window.Settings.set(key, value);
            return;
        }

        const stored = getStoredSettings();
        stored[key] = value;
        localStorage.setItem('phantom_settings', JSON.stringify(stored));
    }

    function normalizeWispUrl(url) {
        const value = String(url || '').trim();
        if (!value) return DEFAULT_WISP;
        if (!/^wss?:\/\//i.test(value)) return value;
        return value.endsWith('/') ? value : `${value}/`;
    }

    function getSelectedWispUrl() {
        const stored = getSetting('proxServer', localStorage.getItem('proxServer') || DEFAULT_WISP);
        return normalizeWispUrl(stored || DEFAULT_WISP);
    }

    function readArraySetting(key) {
        const value = getSetting(key, []);
        return Array.isArray(value) ? value : [];
    }

    function getAllWispServers() {
        const configured = Array.isArray(window.SITE_CONFIG?.wispServers) ? window.SITE_CONFIG.wispServers : [];
        const stored = getStoredSettings();
        const localCustom = readArraySetting('customWisps');
        let legacyCustom = [];

        try {
            legacyCustom = JSON.parse(localStorage.getItem('customWisps') || '[]');
        } catch {
            legacyCustom = [];
        }

        const seen = new Set();
        return [...configured, ...(stored.customWisps || []), ...localCustom, ...legacyCustom]
            .map(server => ({
                ...server,
                url: normalizeWispUrl(server?.url)
            }))
            .filter(server => {
                if (!server?.url || seen.has(server.url)) return false;
                seen.add(server.url);
                return true;
            });
    }

    function getTransport() {
        return getSetting('transport', 'epoxy') || 'epoxy';
    }

    function getTransportUrl(transport) {
        return transport === 'libcurl' ? LIBCURL_URL : EPOXY_URL;
    }

    function getTransportOptions(transport, wispUrl) {
        return [transport === 'libcurl' ? { websocket: wispUrl } : { wisp: wispUrl }];
    }

    function setRuntimeTransportStatus(status = {}) {
        const selected = status.selected || getTransport();
        runtimeTransportStatus = {
            selected,
            active: status.active || null,
            fallback: Boolean(status.fallback),
            error: status.error || ''
        };
        transportStatusListeners.forEach(listener => {
            try {
                listener(runtimeTransportStatus);
            } catch (err) {
                console.warn('RelayFrame transport listener failed:', err);
            }
        });
    }

    function ensureScramjetScript() {
        if (typeof window.$scramjetLoadController === 'function') return Promise.resolve();

        const existing = document.querySelector(`script[src="${SCRAMJET_ALL_URL}"]`);
        if (existing) {
            return new Promise((resolve, reject) => {
                existing.addEventListener('load', () => resolve(), { once: true });
                existing.addEventListener('error', () => reject(new Error('Failed to load Scramjet')), { once: true });
            });
        }

        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = SCRAMJET_ALL_URL;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('Failed to load Scramjet'));
            document.head.appendChild(script);
        });
    }

    async function ensureBareMux() {
        if (window.BareMux?.BareMuxConnection) return window.BareMux;
        const module = await import('https://cdn.jsdelivr.net/npm/@mercuryworkshop/bare-mux@2.1.9/dist/index.mjs');
        window.BareMux = module;
        return module;
    }

    async function getScramjet() {
        if (scramjetInstance) return scramjetInstance;

        await ensureScramjetScript();
        const { ScramjetController } = window.$scramjetLoadController();
        scramjetInstance = new ScramjetController({
            prefix: `${basePath}sj/`,
            files: {
                wasm: 'https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/JS/sj.wasm.wasm',
                all: SCRAMJET_ALL_URL,
                sync: 'https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/JS/sj.sync.js'
            }
        });

        try {
            await scramjetInstance.init();
        } catch (err) {
            const message = err?.message || '';
            if (scramjetRetries < 3 && (message.includes('IDBDatabase') || message.includes('object stores'))) {
                scramjetRetries++;
                ['scramjet-data', 'scrambase', 'ScramjetData'].forEach(db => {
                    try {
                        indexedDB.deleteDatabase(db);
                    } catch { }
                });
                scramjetInstance = null;
                return getScramjet();
            }
            throw err;
        }

        return scramjetInstance;
    }

    async function getConnection() {
        if (connectionReady) return connectionInstance;

        const BareMux = await ensureBareMux();
        const wispUrl = getSelectedWispUrl();
        const transport = getTransport();

        connectionInstance = new BareMux.BareMuxConnection(`${basePath}bareworker.js`);

        try {
            await connectionInstance.setTransport(getTransportUrl(transport), getTransportOptions(transport, wispUrl));
            setRuntimeTransportStatus({ selected: transport, active: transport, fallback: false });
        } catch (err) {
            const fallback = transport === 'libcurl' ? 'epoxy' : 'libcurl';
            try {
                await connectionInstance.setTransport(getTransportUrl(fallback), getTransportOptions(fallback, wispUrl));
                setRuntimeTransportStatus({
                    selected: transport,
                    active: fallback,
                    fallback: true,
                    error: err?.message || String(err)
                });
            } catch (fallbackErr) {
                throw new Error(`Both transports failed: ${fallbackErr?.message || fallbackErr}`);
            }
        }

        connectionReady = true;
        return connectionInstance;
    }

    function getServiceWorkerConfig() {
        return {
            type: 'config',
            wispurl: getSelectedWispUrl(),
            servers: getAllWispServers(),
            autoswitch: getSetting('wispAutoswitch', true) !== false,
            transport: getTransport()
        };
    }

    function sendServiceWorkerConfig(registration = serviceWorkerRegistration) {
        const config = getServiceWorkerConfig();
        const worker = registration?.active || navigator.serviceWorker?.controller;
        if (worker) worker.postMessage(config);
    }

    function waitForActiveWorker(registration, timeout = 3500) {
        if (registration.active) return Promise.resolve(registration);

        const worker = registration.installing || registration.waiting;
        if (!worker) return Promise.resolve(registration);

        return new Promise(resolve => {
            const timer = setTimeout(() => resolve(registration), timeout);
            worker.addEventListener('statechange', () => {
                if (worker.state === 'activated') {
                    clearTimeout(timer);
                    resolve(registration);
                }
            });
        });
    }

    async function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return null;
        if (serviceWorkerPromise) return serviceWorkerPromise;

        serviceWorkerPromise = (async () => {
            const registration = await navigator.serviceWorker.register(`${basePath}sw.js`, { scope: basePath });
            serviceWorkerRegistration = await waitForActiveWorker(registration);

            sendServiceWorkerConfig(serviceWorkerRegistration);
            setTimeout(() => sendServiceWorkerConfig(serviceWorkerRegistration), 500);
            setTimeout(() => requestTransportStatus(), 800);

            if (!serviceWorkerListenerAttached) {
                serviceWorkerListenerAttached = true;
                navigator.serviceWorker.addEventListener('message', (event) => {
                    const data = event.data || {};

                    if (data.type === 'wispChanged' && data.url) {
                        setSetting('proxServer', normalizeWispUrl(data.url));
                        connectionInstance = null;
                        connectionReady = false;
                    } else if (data.type === 'transportFallback' || data.type === 'transportStatus') {
                        setRuntimeTransportStatus(data);
                    }

                    messageListeners.forEach(listener => {
                        try {
                            listener(event);
                        } catch (err) {
                            console.warn('RelayFrame message listener failed:', err);
                        }
                    });
                });
            }

            serviceWorkerRegistration.update();
            return serviceWorkerRegistration;
        })();

        return serviceWorkerPromise;
    }

    async function requestTransportStatus(timeout = 1200) {
        const readyRegistration = serviceWorkerRegistration || await navigator.serviceWorker?.ready.catch(() => null);
        const worker = navigator.serviceWorker?.controller || readyRegistration?.active;
        if (!worker || typeof MessageChannel === 'undefined') return null;

        return new Promise(resolve => {
            const channel = new MessageChannel();
            const timer = setTimeout(() => {
                channel.port1.onmessage = null;
                resolve(null);
            }, timeout);

            channel.port1.onmessage = (event) => {
                if (event.data?.type !== 'transportStatus') return;
                clearTimeout(timer);
                channel.port1.onmessage = null;
                setRuntimeTransportStatus(event.data);
                resolve(event.data);
            };

            try {
                worker.postMessage({ type: 'transportStatusRequest' }, [channel.port2]);
            } catch {
                clearTimeout(timer);
                channel.port1.onmessage = null;
                resolve(null);
            }
        });
    }

    async function init(options = {}) {
        if (typeof options.onMessage === 'function') messageListeners.add(options.onMessage);
        if (typeof options.onTransportStatus === 'function') transportStatusListeners.add(options.onTransportStatus);

        if (!initPromise) {
            initPromise = (async () => {
                await Promise.all([
                    registerServiceWorker(),
                    getScramjet(),
                    getConnection()
                ]);
                return api;
            })();
        }

        return initPromise;
    }

    async function createFrame(targetUrl, container, options = {}) {
        await init(options);

        const scramjet = await getScramjet();
        const frame = scramjet.createFrame();

        if (options.id) frame.frame.id = options.id;
        if (options.className) frame.frame.className = options.className;
        if (options.allow) frame.frame.allow = options.allow;
        if (options.allowFullscreen !== false) frame.frame.allowFullscreen = true;
        if (options.sandbox === null || options.sandbox === false) {
            try { frame.frame.removeAttribute('sandbox'); } catch {}
        } else if (options.sandbox) frame.frame.sandbox = options.sandbox;
        else if (frame.frame && frame.frame.sandbox !== undefined) {
            try { frame.frame.sandbox = 'allow-scripts allow-forms allow-popups'; } catch {}
        }

        if (container) container.appendChild(frame.frame);
        if (targetUrl) frame.go(targetUrl);

        return frame;
    }

    function resetConnection() {
        connectionInstance = null;
        connectionReady = false;
        initPromise = null;
    }

    const api = {
        init,
        createFrame,
        getScramjet,
        getConnection,
        registerServiceWorker,
        refreshConfig: sendServiceWorkerConfig,
        requestTransportStatus,
        onMessage(listener) {
            if (typeof listener === 'function') messageListeners.add(listener);
            return () => messageListeners.delete(listener);
        },
        onTransportStatus(listener) {
            if (typeof listener === 'function') transportStatusListeners.add(listener);
            return () => transportStatusListeners.delete(listener);
        },
        get status() {
            return runtimeTransportStatus;
        },
        getBasePath() {
            return basePath;
        },
        getSelectedWispUrl,
        getAllWispServers,
        normalizeWispUrl,
        resetConnection
    };

    window.RelayFrame = api;
})();
