const SITE_CONFIG = window.SITE_CONFIG || {};
const DEFAULT_WISP = SITE_CONFIG.defaultWisp || "wss://glseries.net/wisp/";
const WISP_SERVERS = SITE_CONFIG.wispServers || [];

const BareMux = window.BareMux || { BareMuxConnection: class { setTransport() { } } };
const EPOXY_URL = "https://cdn.jsdelivr.net/npm/@mercuryworkshop/epoxy-transport@2.1.28/dist/index.mjs";
const LIBCURL_URL = "https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/library.mjs";

let sharedScramjet = null;
let sharedConnection = null;
let sharedConnectionReady = false;
let runtimeTransportStatus = null;

let tabs = [];
let activeTabId = null;
let nextTabId = 1;
const BROWSING_HISTORY_KEY = 'browsing_history';
const BROWSING_HISTORY_ENABLED_KEY = 'browsing_history_enabled';
const healthCache = new Map();
const HEALTH_CACHE_TTL = 30000;
const ROUTE_TIMEOUT = 2800;
const ROUTE_MIN_GAIN = 150;
const ROUTE_GAIN_RATIO = 0.6;
const ROUTE_SWITCH_COOLDOWN = 30000;
let lastRouteSwitchAt = 0;

function getStoredWisps() {
    return window.Settings?.get('customWisps') || [];
}

function normalizeWispUrl(url) {
    const value = String(url || '').trim();
    if (!value) return DEFAULT_WISP;
    if (!/^wss?:\/\//i.test(value)) return value;
    return value.endsWith('/') ? value : `${value}/`;
}

function getSelectedWispUrl() {
    const stored = window.Settings?.get("proxServer");
    if (stored === undefined || stored === null || String(stored).trim() === '') return normalizeWispUrl(DEFAULT_WISP);
    return normalizeWispUrl(stored);
}

function getAllWispServers() {
    const seen = new Set();
    return [...WISP_SERVERS, ...getStoredWisps()].map(server => ({
        ...server,
        url: normalizeWispUrl(server?.url)
    })).filter(server => {
        if (!server?.url || seen.has(server.url)) return false;
        seen.add(server.url);
        return true;
    });
}

function isBrowsingHistoryEnabled() {
    const setting = window.Settings?.get('browsingHistoryEnabled');
    if (typeof setting === 'boolean') return setting;
    const stored = localStorage.getItem(BROWSING_HISTORY_ENABLED_KEY);
    return stored === null ? true : stored !== 'false';
}

function setBrowsingHistoryEnabled(enabled) {
    if (window.Settings?.set) window.Settings.set('browsingHistoryEnabled', enabled);
    localStorage.setItem(BROWSING_HISTORY_ENABLED_KEY, String(enabled));
    syncSettingsControls();
}

function readBrowsingHistory() {
    try {
        const history = JSON.parse(localStorage.getItem(BROWSING_HISTORY_KEY) || '[]');
        return Array.isArray(history) ? history : [];
    } catch {
        return [];
    }
}

function writeBrowsingHistory(history) {
    localStorage.setItem(BROWSING_HISTORY_KEY, JSON.stringify(history.slice(0, 50)));
}

function clearBrowsingHistory() {
    localStorage.removeItem(BROWSING_HISTORY_KEY);
    notify('success', 'History cleared', 'Your browsing history is gone.');
}

function cleanPageTitle(title) {
    const value = String(title || '').replace(/\s+/g, ' ').trim();
    return value && value !== 'New Tab' ? value.slice(0, 140) : '';
}

function addBrowsingHistory(targetUrl, title = '') {
    if (!isBrowsingHistoryEnabled() || !/^https?:\/\//i.test(String(targetUrl || ''))) return;

    const history = readBrowsingHistory();
    const key = url => String(url || '').replace(/\/$/, '');
    const previous = history.find(item => key(item?.url) === key(targetUrl));
    const rest = history.filter(item => key(item?.url) !== key(targetUrl));
    rest.unshift({
        url: targetUrl,
        title: cleanPageTitle(title) || previous?.title || hostOf(targetUrl) || targetUrl,
        timestamp: Date.now()
    });
    writeBrowsingHistory(rest);
}

function updateHistoryTitle(targetUrl, title) {
    title = cleanPageTitle(title);
    if (!title || !isBrowsingHistoryEnabled()) return;
    const history = readBrowsingHistory();
    const item = history.find(entry => entry?.url === targetUrl);
    if (!item || item.title === title) return;
    item.title = title;
    writeBrowsingHistory(history);
}

async function pingWispServer(url, timeout = 1000) {
    url = normalizeWispUrl(url);
    return new Promise(resolve => {
        const start = Date.now();
        let ws = null;
        let settled = false;
        const settle = (result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try { ws?.close(); } catch { }
            resolve(result);
        };
        const timer = setTimeout(() => settle({ url, success: false, latency: null }), timeout);

        try {
            ws = new WebSocket(url);
        } catch {
            settle({ url, success: false, latency: null });
            return;
        }

        // Request no subprotocol: servers lacking it fail with onerror even when live.
        ws.onopen = () => settle({ url, success: true, latency: Date.now() - start });
        ws.onerror = () => settle({ url, success: false, latency: null });
        ws.onclose = (event) => {
            if (!settled && !event.wasClean && event.code !== 1005) settle({ url, success: false, latency: null });
        };
    });
}

function cacheHealthResult(result) {
    healthCache.set(result.url, { result, checkedAt: Date.now() });
    return result;
}

async function requestRouteHealth(urls, timeout = ROUTE_TIMEOUT) {
    const uniqueUrls = [...new Set(urls.map(normalizeWispUrl).filter(Boolean))];
    // Probe from the page: the service worker cannot open WebSockets and HTTP fetch misreports WS-only hosts.
    const results = await Promise.all(uniqueUrls.map(url => pingWispServer(url, timeout)));

    try {
        const controller = navigator.serviceWorker?.controller;
        if (controller) controller.postMessage({ type: 'routeHealthReport', results });
    } catch { }

    return results;
}

async function getRouteHealthResults(urls, timeout = ROUTE_TIMEOUT, cacheTtl = HEALTH_CACHE_TTL) {
    const uniqueUrls = [...new Set(urls.map(normalizeWispUrl).filter(Boolean))];
    const now = Date.now();
    const results = new Map();
    const pending = [];

    uniqueUrls.forEach(url => {
        const cached = healthCache.get(url);
        if (cached && now - cached.checkedAt < cacheTtl) results.set(url, cached.result);
        else pending.push(url);
    });

    if (pending.length) {
        const fresh = await requestRouteHealth(pending, timeout);
        fresh.forEach(result => {
            const normalized = { ...result, url: normalizeWispUrl(result.url) };
            cacheHealthResult(normalized);
            results.set(normalized.url, normalized);
        });
    }

    return uniqueUrls.map(url => results.get(url) || { url, success: false, latency: null });
}

async function getServerHealth(url, timeout = ROUTE_TIMEOUT, cacheTtl = HEALTH_CACHE_TTL) {
    return (await getRouteHealthResults([url], timeout, cacheTtl))[0];
}

function getRouteChoice(results, currentUrl) {
    currentUrl = normalizeWispUrl(currentUrl);
    const current = results.find(result => result.url === currentUrl) || { url: currentUrl, success: false, latency: null };
    const best = results.filter(result => result.success).sort((a, b) => a.latency - b.latency)[0];

    if (!best || best.url === currentUrl) return null;
    if (!current.success) return { target: best, reason: 'Current route is offline' };

    const latencyGain = current.latency - best.latency;
    const clearlyFaster = latencyGain >= ROUTE_MIN_GAIN && best.latency <= current.latency * ROUTE_GAIN_RATIO;
    const currentIsSlow = current.latency >= 1200 && latencyGain >= ROUTE_MIN_GAIN;
    return clearlyFaster || currentIsSlow ? { target: best, reason: `${latencyGain}ms faster than current route` } : null;
}

function canAutoSwitchRoute() {
    return Date.now() - lastRouteSwitchAt >= ROUTE_SWITCH_COOLDOWN;
}

async function findBestWispServer() {
    const servers = getAllWispServers();
    const currentUrl = getSelectedWispUrl();
    const results = await getRouteHealthResults(servers.map(server => server.url), 1500, 0);
    const choice = getRouteChoice(results, currentUrl);

    return choice?.target.url || currentUrl;
}

async function initWispAutoswitch() {
    // Probe every route before the transport connects; switch to the fastest if the stored one is dead or slower.
    if (window.Settings?.get('wispAutoswitch') === false) return;
    if (!canAutoSwitchRoute()) return;

    const servers = getAllWispServers();
    const currentUrl = getSelectedWispUrl();
    const results = await getRouteHealthResults(servers.map(server => server.url), ROUTE_TIMEOUT, 0);
    const choice = getRouteChoice(results, currentUrl);
    if (!choice) return;

    applyWispSelection(choice.target.url, {
        notify: true,
        latency: choice.target.latency,
        reason: choice.reason,
        source: 'Routing'
    });
}

const getBasePath = () => {
    const path = location.pathname.replace(/[^/]*$/, '');
    return path.endsWith('/') ? path : path + '/';
};

let scramjetRetries = 0;
async function getSharedScramjet() {
    if (sharedScramjet) return sharedScramjet;

    const { ScramjetController } = $scramjetLoadController();
    sharedScramjet = new ScramjetController({
        prefix: getBasePath() + "sj/",
        files: {
            wasm: "https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/JS/sj.wasm.wasm",
            all: "https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/JS/sj.all.js",
            sync: "https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/JS/sj.sync.js"
        }
    });

    try {
        await sharedScramjet.init();
    } catch (err) {
        if (scramjetRetries < 3 && err.message && (err.message.includes('IDBDatabase') || err.message.includes('object stores'))) {
            scramjetRetries++;
            console.warn(`Clearing IndexedDB due to error (attempt ${scramjetRetries}/3)...`);
            ['scramjet-data', 'scrambase', 'ScramjetData'].forEach(db => {
                try { indexedDB.deleteDatabase(db); } catch { }
            });
            sharedScramjet = null;
            return getSharedScramjet();
        }
        throw err;
    }
    return sharedScramjet;
}

async function getSharedConnection() {
    if (sharedConnectionReady) return sharedConnection;

    const wispUrl = getSelectedWispUrl();
    const transport = window.Settings?.get("transport") || "epoxy";

    sharedConnection = new BareMux.BareMuxConnection(getBasePath() + "bareworker.js");
    const setTransport = (conn, name, w) => conn.setTransport(
        name === "libcurl" ? LIBCURL_URL : EPOXY_URL,
        [name === "libcurl" ? { websocket: w } : { wisp: w }]
    );

    try {
        await setTransport(sharedConnection, transport, wispUrl);
        setRuntimeTransportStatus({ selected: transport, active: transport, fallback: false });
    } catch (e) {
        console.error("Transport failed:", e);
        if (transport === "libcurl") {
            try {
                await setTransport(sharedConnection, "epoxy", wispUrl);
                setRuntimeTransportStatus({ selected: transport, active: "epoxy", fallback: true, error: e?.message || String(e) });
                notify('warning', 'Transport Fallback', 'Selected Libcurl, active Epoxy fallback for this session.');
            } catch (fallbackErr) {
                console.error("Epoxy fallback also failed:", fallbackErr);
                throw new Error('Both transports failed. Please check your relay settings.');
            }
        } else {
            try {
                await setTransport(sharedConnection, "libcurl", wispUrl);
                setRuntimeTransportStatus({ selected: transport, active: "libcurl", fallback: true, error: e?.message || String(e) });
                notify('warning', 'Transport Fallback', 'Selected Epoxy, active Libcurl fallback for this session.');
            } catch (fallbackErr) {
                console.error("Libcurl fallback also failed:", fallbackErr);
                throw new Error('Both transports failed. Please check your relay settings.');
            }
        }
    }
    sharedConnectionReady = true;
    return sharedConnection;
}

function getTransportLabel(transport) {
    return transport === "libcurl" ? "Libcurl" : "Epoxy";
}

function setRuntimeTransportStatus(status = {}) {
    const selected = status.selected || window.Settings?.get("transport") || "epoxy";
    runtimeTransportStatus = {
        selected,
        active: status.active || null,
        fallback: Boolean(status.fallback),
        error: status.error || ''
    };
    syncSettingsControls();
}

function getTransportStatusText() {
    const selected = window.Settings?.get("transport") || "epoxy";
    const status = runtimeTransportStatus || { selected, active: null, fallback: false };
    const active = status.active;

    if (!active) return `Selected: ${getTransportLabel(selected)}. Active transport pending.`;
    if (active === selected) return `Selected and active: ${getTransportLabel(active)}.`;
    return `Selected: ${getTransportLabel(selected)}. Active: ${getTransportLabel(active)} fallback for this session.`;
}

function syncSettingsControls() {
    const transport = window.Settings?.get('transport') || 'epoxy';
    document.querySelectorAll('#transport-seg [data-transport]').forEach(button => {
        button.setAttribute('aria-checked', String(button.dataset.transport === transport));
    });
    document.getElementById('autoswitch-toggle')?.setAttribute('aria-checked', String(window.Settings?.get('wispAutoswitch') !== false));
    document.getElementById('history-toggle')?.setAttribute('aria-checked', String(isBrowsingHistoryEnabled()));
    const footerText = document.getElementById('settings-footer-text');
    if (footerText) footerText.textContent = getTransportStatusText();
    renderNetStatus();
}

async function requestTransportStatus(timeout = 1200) {
    const registration = await navigator.serviceWorker?.ready.catch(() => null);
    const worker = navigator.serviceWorker?.controller || registration?.active;
    if (!worker || typeof MessageChannel === 'undefined') return;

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

let controlledPromise = null;
function whenControlled() {
    controlledPromise ??= new Promise(resolve => {
        if (navigator.serviceWorker.controller) return resolve();
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
        setTimeout(resolve, 8000);
    });
    return controlledPromise;
}

async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;

    const reg = await navigator.serviceWorker.register(getBasePath() + 'sw.js', { scope: getBasePath() });
    await navigator.serviceWorker.ready;

    const config = {
        type: "config",
        wispurl: getSelectedWispUrl(),
        servers: getAllWispServers(),
        autoswitch: window.Settings?.get('wispAutoswitch') !== false,
        transport: window.Settings?.get('transport') || 'epoxy'
    };

    const send = () => {
        const sw = reg.active || navigator.serviceWorker?.controller;
        if (sw) sw.postMessage(config);
    };

    send();
    setTimeout(send, 500);
    setTimeout(() => requestTransportStatus(), 800);

    navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data.type === 'wispChanged') {
            window.Settings?.set("proxServer", normalizeWispUrl(e.data.url));
            sharedConnection = null;
            sharedConnectionReady = false;
            syncSettingsControls();
            renderServerList();
            refreshNetStatus(true);
        } else if (e.data.type === 'wispError') {
            notify('error', 'Relay Error', e.data.message);
        } else if (e.data.type === 'transportFallback') {
            setRuntimeTransportStatus(e.data);
            notify('warning', 'Compatibility Mode', `Selected ${getTransportLabel(e.data.original)}, active ${getTransportLabel(e.data.fallbackTransport || e.data.active)} fallback for this session.`);
        } else if (e.data.type === 'transportStatus') {
            setRuntimeTransportStatus(e.data);
        } else if (e.data.type === 'navigate') {
            handleSubmit(e.data.url);
        } else if (e.data.type === 'resource-loaded') {
            tabs.forEach(tab => {
                if (tab.loading) {
                    tab.lastProgressUpdate = Date.now();
                    const isError = e.data.status >= 400 || e.data.status === 0;
                    const increment = isError ? 5 : 12;
                    const oldProgress = tab.progress;
                    tab.progress = Math.min(94, tab.progress + increment);

                    if (tab.id === activeTabId && (Math.floor(tab.progress / 5) > Math.floor(oldProgress / 5) || tab.progress >= 90)) {
                        updateLoadingBar(tab, tab.progress);
                    }

                    if (tab.progress >= 80 && (e.data.status === 200 || e.data.status === 304)) {
                        if (tab.finishTimer) clearTimeout(tab.finishTimer);
                        tab.finishTimer = setTimeout(() => completeLoading(tab), 200);
                    }
                }
            });
        }
    });

    reg.update();
}

const NT_URL = 'NT.html?v=5';
const SESSION_KEY = 'phantom_browser_session';
const MAX_RESTORED_TABS = 12;
const POPS = {
    menu: ['bx-menu', 'menu-btn'],
    net: ['wisp-settings-modal', 'wisp-settings-btn'],
    tabs: ['tab-sheet', 'tab-count']
};

const $ = id => document.getElementById(id);
const getActiveTab = () => tabs.find(t => t.id === activeTabId);
const notify = (type, title, msg) => window.Notify?.[type]?.(title, msg);
const isNtUrl = url => !url || String(url).includes('NT.html');
const isWebUrl = url => /^https?:\/\//i.test(String(url || ''));

let netStatus = { state: 'checking', latency: null };
let openPopName = null;

function hostOf(url) {
    try {
        return new URL(url).hostname.replace(/^www\./, '');
    } catch {
        return '';
    }
}

function faviconFor(url) {
    const host = hostOf(url);
    return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` : null;
}

function safeDecode(value) {
    try {
        return decodeURI(value);
    } catch {
        return value;
    }
}

// NT.html writes settings from its own frame, so the parent's cached copy can be stale.
function readFreshSetting(key, fallback) {
    try {
        const stored = JSON.parse(localStorage.getItem('phantom_settings') || '{}');
        if (stored[key] !== undefined) return stored[key];
    } catch { }
    return window.Settings?.get(key) ?? fallback;
}

function resolveInput(value) {
    const input = String(value || '').trim();
    if (!input) return '';
    if (/^(https?:|about:)/i.test(input)) return input;
    const looksLikeHost = /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(input) || /^localhost(:\d+)?([/?#]|$)/i.test(input);
    if (looksLikeHost) return `https://${input}`;
    return readFreshSetting('searchEngine', 'https://www.bing.com/search?q=') + encodeURIComponent(input);
}

function currentRouteName() {
    const url = getSelectedWispUrl();
    return getAllWispServers().find(server => server.url === url)?.name || hostOf(url.replace(/^ws/i, 'http')) || 'custom route';
}

function faIcon(className) {
    const icon = document.createElement('i');
    icon.className = className;
    icon.setAttribute('aria-hidden', 'true');
    return icon;
}

function faviconImg(src) {
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => img.replaceWith(faIcon('fa-solid fa-globe'));
    img.src = src;
    return img;
}


function setBootStatus(text) {
    const el = $('boot-status');
    if (el) el.textContent = text;
}

function hideBoot() {
    const boot = $('boot');
    if (boot) boot.hidden = true;
}

function showBootError(message) {
    const boot = $('boot');
    if (!boot) return;
    boot.hidden = false;
    boot.classList.add('is-error');
    $('boot-title').textContent = "The browser didn't start";
    setBootStatus(message);
    $('boot-actions').hidden = false;
}

async function init() {
    bindChrome();
    syncSettingsControls();

    // BareMux waits for the route probe; the first tab does not.
    const routePromise = Promise.race([
        initWispAutoswitch().catch(err => console.warn('Route preselect failed (non-critical):', err)),
        new Promise(resolve => setTimeout(resolve, 3500))
    ]);
    const swPromise = registerServiceWorker();

    try {
        await getSharedScramjet();
    } catch (err) {
        console.error('Scramjet failed:', err);
        showBootError('The proxy engine could not load. Check your connection, then try again.');
        return;
    }

    setBootStatus('Opening your tabs…');
    restoreSession();
    hideBoot();

    const connPromise = routePromise.then(() => getSharedConnection()).catch(err => {
        netStatus = { state: 'down', latency: null };
        renderNetStatus();
        notify('error', 'No connection', err?.message || 'Both transports failed. Try another route.');
        throw err;
    });
    Promise.all([swPromise, connPromise]).catch(err => console.warn('Background init task failed (non-critical):', err));
    routePromise.then(() => refreshNetStatus());
    setInterval(() => {
        if (document.visibilityState === 'visible') refreshNetStatus();
    }, 60000);
}


function saveSession() {
    try {
        const list = tabs.map(tab => {
            const url = isWebUrl(tab.url) ? tab.url : (isWebUrl(tab.pendingUrl) ? tab.pendingUrl : '');
            return { url, title: url ? tab.title : '' };
        });
        const active = Math.max(0, tabs.findIndex(tab => tab.id === activeTabId));
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ tabs: list, active }));
    } catch { }
}

function takeHashUrl() {
    if (!location.hash) return '';
    let raw = location.hash.slice(1);
    try {
        raw = decodeURIComponent(raw);
    } catch { }
    history.replaceState(null, '', location.pathname + location.search);
    return resolveInput(raw);
}

function restoreSession() {
    let saved = null;
    try {
        saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    } catch { }

    const entries = Array.isArray(saved?.tabs) ? saved.tabs : [];
    const activeEntry = entries[saved?.active];
    const hashUrl = takeHashUrl();
    let restoredActive = null;

    entries.filter(entry => isWebUrl(entry?.url)).slice(-MAX_RESTORED_TABS).forEach(entry => {
        const tab = createTab({ url: entry.url, title: entry.title, activate: false, lazy: true });
        if (entry === activeEntry) restoredActive = tab;
    });

    if (hashUrl || !restoredActive) createTab({ url: hashUrl });
    else switchTab(restoredActive.id);
}


function createTab({ url = '', title = '', activate = true, lazy = false } = {}) {
    if (!sharedScramjet) return null;

    const tab = {
        id: nextTabId++,
        title: title || (url ? hostOf(url) : 'New Tab'),
        url,
        pendingUrl: url,
        favicon: url ? faviconFor(url) : null,
        frame: null,
        loading: false,
        progress: 0,
        userSkipped: false,
        explicitNavigation: false
    };

    tabs.push(tab);
    if (activate) {
        switchTab(tab.id);
    } else {
        if (!lazy) ensureFrame(tab);
        renderTabs();
        saveSession();
    }
    return tab;
}

function ensureFrame(tab) {
    if (tab.frame) return tab.frame;

    const frame = sharedScramjet.createFrame();
    const el = frame.frame;
    tab.frame = frame;
    el.allowFullscreen = true;
    el.setAttribute('allow', 'fullscreen; autoplay; clipboard-write; gamepad; picture-in-picture');
    el.title = 'Page';
    el.hidden = tab.id !== activeTabId;

    frame.addEventListener('urlchange', e => onUrlChange(tab, e.url));
    el.addEventListener('load', () => onFrameLoad(tab));
    $('iframe-container').appendChild(el);

    const pending = tab.pendingUrl;
    tab.pendingUrl = '';
    if (pending) navigateTab(tab, pending, { record: false });
    else el.src = NT_URL;
    return frame;
}

function navigateTab(tab, url, { record = true } = {}) {
    if (!tab || !url) return;
    if (!tab.frame) {
        tab.pendingUrl = url;
        ensureFrame(tab);
        return;
    }

    tab.url = url;
    tab.title = hostOf(url) || tab.title;
    tab.favicon = faviconFor(url);
    tab.explicitNavigation = true;
    tab.frame.frame.classList.toggle('is-web', isWebUrl(url));
    startTabLoading(tab, url);
    if (record) addBrowsingHistory(url);
    // On a first visit the proxy service worker may not control the page yet; going early 404s.
    if (navigator.serviceWorker && !navigator.serviceWorker.controller) {
        whenControlled().then(() => tab.frame?.go(url));
    } else {
        tab.frame.go(url);
    }

    if (tab.id === activeTabId) updateAddressBar(true);
    renderTabs();
    saveSession();
}

function openUrl(url, { newTab = false, background = false } = {}) {
    if (!url) return;
    const active = getActiveTab();
    if (!newTab && active) navigateTab(active, url);
    else createTab({ url, activate: !background });
}

function handleSubmit(value) {
    openUrl(resolveInput(value ?? $('address-bar')?.value));
}

function onUrlChange(tab, url) {
    if (!url || isNtUrl(url)) return;
    const sameHost = hostOf(url) === hostOf(tab.url);
    tab.url = url;
    if (!sameHost) {
        tab.title = hostOf(url) || tab.title;
        tab.favicon = faviconFor(url);
    }
    tab.frame?.frame.classList.add('is-web');
    addBrowsingHistory(url);

    clearTimeout(tab.titleTimer);
    tab.titleTimer = setTimeout(() => readTitle(tab), 900);

    if (tab.id === activeTabId) updateAddressBar();
    renderTabs();
    saveSession();
}

function onFrameLoad(tab) {
    if (!tab.frame) return;
    completeLoading(tab);

    let win = null;
    let href = '';
    try {
        win = tab.frame.frame.contentWindow;
        href = win.location.href;
    } catch { }

    if (href.includes('NT.html')) {
        tab.url = '';
        tab.title = 'New Tab';
        tab.favicon = null;
        tab.frame.frame.classList.remove('is-web');
    } else {
        readTitle(tab);
    }

    attachFrameKeys(win);
    if (tab.id === activeTabId) updateAddressBar();
    renderTabs();
    saveSession();
}

function readTitle(tab) {
    let title = '';
    try {
        title = cleanPageTitle(tab.frame?.frame.contentWindow?.document?.title);
    } catch { }
    if (!title || title === tab.title || isNtUrl(tab.url)) return;
    tab.title = title;
    updateHistoryTitle(tab.url, title);
    renderTabs();
    saveSession();
}

function switchTab(id) {
    const tab = tabs.find(t => t.id === id);
    if (!tab) return;

    activeTabId = id;
    ensureFrame(tab);
    tabs.forEach(t => {
        if (t.frame) t.frame.frame.hidden = t.id !== id;
    });
    showLoadingStage(tab.loading, tab.url);
    updateLoadingBar(tab, tab.loading ? tab.progress : 100);
    renderTabs();
    updateAddressBar();
    saveSession();
}

function switchToIndex(position) {
    const tab = position >= 9 ? tabs[tabs.length - 1] : tabs[position - 1];
    if (tab) switchTab(tab.id);
}

function closeTab(id) {
    const index = tabs.findIndex(t => t.id === id);
    if (index === -1) return;

    const [tab] = tabs.splice(index, 1);
    clearTabLoadingTimers(tab);
    clearTimeout(tab.titleTimer);
    tab.frame?.frame.remove();

    if (!tabs.length) {
        activeTabId = null;
        createTab();
        focusOmni();
        return;
    }

    if (activeTabId === id) {
        switchTab(tabs[Math.min(index, tabs.length - 1)].id);
    } else {
        renderTabs();
        saveSession();
    }
}

function newTab() {
    if (createTab()) focusOmni();
}

function tabIconKey(tab) {
    if (tab.loading) return 'loading';
    if (tab.favicon) return tab.favicon;
    return isWebUrl(tab.url) ? 'globe' : 'home';
}

function tabIconNode(key) {
    if (key === 'loading') {
        const spinner = document.createElement('span');
        spinner.className = 'bx-spinner';
        return spinner;
    }
    if (key === 'home') return faIcon('fa-solid fa-bolt');
    if (key === 'globe') return faIcon('fa-solid fa-globe');
    return faviconImg(key);
}

function renderTabs() {
    const count = $('tab-count-num');
    if (count) count.textContent = String(tabs.length);
    const button = $('tab-count');
    if (button) {
        const label = `${tabs.length} ${tabs.length === 1 ? 'tab' : 'tabs'} open`;
        button.setAttribute('aria-label', `Tabs: ${label}`);
        button.title = `${label} (Alt+1–9 to switch)`;
    }
    if (openPopName === 'tabs') renderTabSheet();
}
function renderTabSheet() {
    const list = $('tab-sheet-list');
    if (!list) return;
    list.replaceChildren(...tabs.map(tab => {
        const row = document.createElement('div');
        row.className = `bx-sheet-tab${tab.id === activeTabId ? ' is-active' : ''}`;

        const main = document.createElement('button');
        main.type = 'button';
        main.className = 'bx-item';
        const fav = document.createElement('span');
        fav.className = 'bx-fav';
        fav.append(tabIconNode(tabIconKey(tab)));
        const title = document.createElement('span');
        title.textContent = tab.title;
        main.append(fav, title);
        main.title = isWebUrl(tab.url) ? tab.url : tab.title;
        main.addEventListener('click', () => {
            closePops();
            switchTab(tab.id);
        });
        main.addEventListener('auxclick', e => {
            if (e.button !== 1) return;
            e.preventDefault();
            closeTab(tab.id);
        });

        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'bx-tab-close';
        close.setAttribute('aria-label', `Close ${tab.title}`);
        close.append(faIcon('fa-solid fa-xmark'));
        close.addEventListener('click', () => {
            closeTab(tab.id);
            renderTabSheet();
        });

        row.append(main, close);
        return row;
    }));
}


function clearTabLoadingTimers(tab) {
    if (!tab) return;
    clearTimeout(tab.skipTimeout);
    clearTimeout(tab.finishTimer);
    clearTimeout(tab.safetyTimeout);
    clearTimeout(tab.revealTimeout);
    clearInterval(tab.progressTimer);
    tab.skipTimeout = null;
    tab.finishTimer = null;
    tab.safetyTimeout = null;
    tab.revealTimeout = null;
    tab.progressTimer = null;
}

function startTabLoading(tab, url) {
    if (!tab) return;

    clearTabLoadingTimers(tab);
    tab.loading = true;
    tab.userSkipped = false;
    tab.progress = 8;
    tab.lastProgressUpdate = Date.now();

    if (tab.id === activeTabId) {
        showLoadingStage(true, url);
        updateLoadingBar(tab, tab.progress);
    }

    tab.progressTimer = setInterval(() => {
        if (!tab.loading) {
            clearInterval(tab.progressTimer);
            tab.progressTimer = null;
            return;
        }
        const increment = Date.now() - (tab.lastProgressUpdate || 0) < 500 ? 4 : 2;
        tab.progress = Math.min(92, tab.progress + increment);
        if (tab.id === activeTabId) updateLoadingBar(tab, tab.progress);
    }, 200);

    tab.skipTimeout = setTimeout(() => {
        if (tab.loading && tab.id === activeTabId) $('skip-btn')?.classList.add('is-visible');
    }, 1200);

    // Past 5s the page is usually usable, so show it; the bar keeps running until it really finishes.
    tab.revealTimeout = setTimeout(() => revealPage(tab), 5000);
    tab.safetyTimeout = setTimeout(() => completeLoading(tab), 30000);
    renderTabs();
}

function revealPage(tab) {
    if (!tab?.loading || tab.userSkipped) return;
    tab.userSkipped = true;
    if (tab.id === activeTabId) showLoadingStage(false);
}

function completeLoading(tab) {
    if (!tab?.loading) return;

    tab.loading = false;
    tab.progress = 100;
    tab.explicitNavigation = false;
    clearTabLoadingTimers(tab);

    if (tab.id === activeTabId) {
        showLoadingStage(false);
        updateLoadingBar(tab, 100);
    }
    renderTabs();
}

function showLoadingStage(show, url = '') {
    const stage = $('loading');
    if (!stage) return;
    if (show && getActiveTab()?.userSkipped) show = false;
    stage.hidden = !show;
    if (!show) return;

    const route = currentRouteName();
    let title = hostOf(url) || 'Loading';
    let sub = `Connecting through ${route}`;
    try {
        const parsed = new URL(url);
        const query = parsed.searchParams.get('q') || parsed.searchParams.get('p');
        if (query && (/search/i.test(parsed.pathname) || /duckduckgo/i.test(parsed.hostname))) {
            title = `“${query}”`;
            sub = `Searching ${hostOf(url)} through ${route}`;
        }
    } catch { }

    $('loading-title').textContent = title;
    $('loading-url').textContent = sub;

    const mark = $('loading-mark');
    const icon = faviconFor(url) || '';
    if (mark && mark.dataset.src !== icon) {
        mark.dataset.src = icon;
        mark.replaceChildren(icon ? faviconImg(icon) : faIcon('fa-solid fa-globe'));
    }
    $('skip-btn')?.classList.remove('is-visible');
}

function updateLoadingBar(tab, percent) {
    if (tab.id !== activeTabId) return;
    const bar = $('loading-bar');
    if (!bar) return;

    const container = bar.parentElement;
    const pct = Math.max(0, Math.min(100, percent));

    if (pct < 100 && bar._cleanup) {
        clearTimeout(bar._cleanup);
        bar._cleanup = null;
    }

    bar.style.width = `${pct}%`;

    if (pct < 100) {
        container.classList.add('is-active');
    } else {
        container.classList.remove('is-active');
        bar._cleanup = setTimeout(() => {
            bar.style.width = '0%';
            bar._cleanup = null;
        }, 300);
    }
}


function updateAddressBar(force = false) {
    const bar = $('address-bar');
    const tab = getActiveTab();
    if (!bar || !tab) return;
    if (!force && document.activeElement === bar) return;
    const url = isNtUrl(tab.url) ? '' : tab.url;
    bar.value = url;
    renderOmniDisplay(url);
}

function renderOmniDisplay(url) {
    const omni = $('omni');
    const display = $('omni-display');
    const icon = $('omni-icon');
    if (!omni || !display || !icon) return;

    let parsed = null;
    try {
        parsed = url ? new URL(url) : null;
    } catch { }
    const web = !!parsed && /^https?:$/.test(parsed.protocol);
    omni.classList.toggle('is-display', web);

    if (!web) {
        icon.className = 'bx-omni-icon fa-solid fa-magnifying-glass';
        icon.title = '';
        display.textContent = '';
        return;
    }

    const secure = parsed.protocol === 'https:';
    icon.className = `bx-omni-icon fa-solid ${secure ? 'fa-lock' : 'fa-triangle-exclamation is-plain'}`;
    icon.title = secure ? 'Encrypted connection' : 'Not encrypted';

    const host = document.createElement('b');
    host.textContent = parsed.host.replace(/^www\./, '');
    const rest = (parsed.pathname === '/' ? '' : parsed.pathname) + parsed.search + parsed.hash;
    display.replaceChildren(host, document.createTextNode(safeDecode(rest)));
}

function focusOmni() {
    const bar = $('address-bar');
    if (!bar) return;
    bar.focus();
    bar.select();
}

function focusActiveFrame() {
    try {
        getActiveTab()?.frame?.frame.focus();
    } catch { }
}

function submitOmni() {
    const bar = $('address-bar');
    if (!bar?.value.trim()) return;
    handleSubmit(bar.value);
    bar.blur();
    focusActiveFrame();
}

function bindOmnibox() {
    const form = $('omni');
    const bar = $('address-bar');
    const box = $('address-suggestions');
    let selectOnMouseUp = false;

    form.addEventListener('submit', e => {
        e.preventDefault();
        submitOmni();
    });
    form.addEventListener('click', e => {
        if (!box.contains(e.target) && !e.target.closest('#tab-count') && document.activeElement !== bar) bar.focus();
    });
    bar.addEventListener('mousedown', () => {
        selectOnMouseUp = document.activeElement !== bar;
    });
    bar.addEventListener('mouseup', e => {
        if (selectOnMouseUp && bar.selectionStart === bar.selectionEnd) {
            e.preventDefault();
            bar.select();
        }
        selectOnMouseUp = false;
    });
    bar.addEventListener('focus', () => {
        if (!selectOnMouseUp) bar.select();
    });
    bar.addEventListener('blur', () => updateAddressBar());

    window.SuggestionsHelper?.init(bar, box, submitOmni, {
        history: true,
        onEscape: () => {
            updateAddressBar(true);
            bar.blur();
            focusActiveFrame();
        }
    });
}


function frameHistory(direction) {
    const win = getActiveTab()?.frame?.frame?.contentWindow;
    if (!win) return;
    try {
        if (direction < 0) win.history.back();
        else win.history.forward();
    } catch {
        win.postMessage({ type: direction < 0 ? 'history-back' : 'history-forward' }, location.origin);
    }
}

function spinOnce(button) {
    if (!button) return;
    button.classList.remove('is-spinning');
    void button.offsetWidth;
    button.classList.add('is-spinning');
    button.addEventListener('animationend', () => button.classList.remove('is-spinning'), { once: true });
}

function reloadTab() {
    const tab = getActiveTab();
    if (!tab?.frame) return;
    spinOnce($('reload-btn'));
    if (!isWebUrl(tab.url)) {
        try {
            tab.frame.frame.contentWindow.location.reload();
        } catch { }
        return;
    }
    tab.explicitNavigation = true;
    startTabLoading(tab, tab.url);
    tab.frame.reload();
}

function toggleFullscreen() {
    if (document.fullscreenElement) {
        document.exitFullscreen?.();
        return;
    }
    const frame = getActiveTab()?.frame?.frame;
    frame?.requestFullscreen?.().catch(() => notify('error', 'Full screen blocked', 'This page could not go full screen.'));
}

function openDevtools() {
    const win = getActiveTab()?.frame?.frame?.contentWindow;
    if (!win) return;
    try {
        if (win.eruda) {
            win.eruda.show();
            return;
        }
        const script = win.document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/eruda';
        script.onload = () => {
            win.eruda.init();
            win.eruda.show();
        };
        win.document.body.appendChild(script);
    } catch {
        notify('error', 'Developer tools', 'They could not open on this page.');
    }
}


function handleShortcut(e, fromFrame = false) {
    const ctrl = e.ctrlKey || e.metaKey;
    const alt = e.altKey && !ctrl && !e.shiftKey;
    const code = e.code || '';
    let action = null;

    if (ctrl && !e.altKey && !e.shiftKey && code === 'KeyL') action = focusOmni;
    else if (alt && code === 'KeyT') action = newTab;
    else if (alt && code === 'KeyW') action = () => closeTab(activeTabId);
    else if (alt && /^Digit[1-9]$/.test(code)) action = () => switchToIndex(Number(code.slice(5)));
    else if (!e.altKey && !e.shiftKey && ((ctrl && code === 'KeyR') || (!ctrl && e.key === 'F5'))) action = reloadTab;

    if (action) {
        e.preventDefault();
        e.stopPropagation();
        action();
        return true;
    }

    if (fromFrame && (ctrl || e.altKey)) forwardFrameKey(e);
    return false;
}

// Keys pressed inside a page never reach this document; replay Ctrl+Y and the panic key here.
function forwardFrameKey(e) {
    const target = e.target;
    const editable = !!target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || '') || target.isContentEditable);
    const palette = (e.ctrlKey || e.metaKey) && e.code === 'KeyY';
    if (editable && !palette) return;

    const copy = new KeyboardEvent('keydown', {
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        metaKey: e.metaKey,
        bubbles: true,
        cancelable: true
    });
    document.dispatchEvent(copy);
    if (copy.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
    }
}

function attachFrameKeys(win) {
    try {
        if (!win || win.__phantomKeys) return;
        win.__phantomKeys = true;
        win.addEventListener('keydown', e => handleShortcut(e, true), true);
    } catch { }
}


function openPop(name) {
    closePops();
    const [panelId, buttonId] = POPS[name];
    const panel = $(panelId);
    panel.hidden = false;
    $(buttonId).setAttribute('aria-expanded', 'true');
    openPopName = name;

    if (name === 'net') {
        syncSettingsControls();
        renderServerList();
        requestTransportStatus();
        refreshNetStatus();
    } else if (name === 'tabs') {
        const omni = $('omni').getBoundingClientRect();
        panel.style.top = `${omni.bottom + 8}px`;
        panel.style.right = `${Math.max(8, innerWidth - omni.right)}px`;
        renderTabSheet();
        (panel.querySelector('.bx-sheet-tab.is-active .bx-item') || panel.querySelector('.bx-item'))?.focus({ preventScroll: true });
    } else if (name === 'menu') {
        syncSettingsControls();
        panel.querySelector('.bx-item')?.focus({ preventScroll: true });
    }
}

function closePops(restoreFocus = false) {
    if (!openPopName) return;
    const [panelId, buttonId] = POPS[openPopName];
    $(panelId).hidden = true;
    const button = $(buttonId);
    button.setAttribute('aria-expanded', 'false');
    openPopName = null;
    if (restoreFocus) button.focus();
}

function togglePop(name) {
    if (openPopName === name) closePops();
    else openPop(name);
}

const MENU_ACTIONS = {
    'new-tab': newTab,
    'close-tab': () => closeTab(activeTabId),
    reload: reloadTab,
    fullscreen: toggleFullscreen,
    devtools: openDevtools,
    history: () => setBrowsingHistoryEnabled(!isBrowsingHistoryEnabled()),
    'clear-history': clearBrowsingHistory
};

function onMenuClick(e) {
    const item = e.target.closest('[data-act]');
    if (!item) return;
    const act = item.dataset.act;
    if (act !== 'history') closePops();
    MENU_ACTIONS[act]?.();
}

function onMenuKey(e) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const items = [...e.currentTarget.querySelectorAll('.bx-item')];
    const index = items.indexOf(document.activeElement);
    e.preventDefault();
    const next = e.key === 'Home' ? 0
        : e.key === 'End' ? items.length - 1
            : (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
}


function setNetStatus(result) {
    netStatus = result?.success ? { state: 'ok', latency: result.latency } : { state: 'down', latency: null };
    renderNetStatus();
}

async function refreshNetStatus(force = false) {
    const url = getSelectedWispUrl();
    if (force) {
        netStatus = { state: 'checking', latency: null };
        renderNetStatus();
    }
    const result = await getServerHealth(url, ROUTE_TIMEOUT, force ? 0 : HEALTH_CACHE_TTL);
    if (url === getSelectedWispUrl()) setNetStatus(result);
}

function renderNetStatus() {
    const { state, latency } = netStatus;
    const name = currentRouteName();
    const transport = getTransportLabel(runtimeTransportStatus?.active || window.Settings?.get('transport') || 'epoxy');
    const label = state === 'ok' ? `${latency} ms` : state === 'down' ? 'Offline' : 'Connecting';

    ['net-dot', 'np-dot'].forEach(id => $(id)?.setAttribute('data-state', state));
    const netLabel = $('net-label');
    if (netLabel) netLabel.textContent = label;

    const button = $('wisp-settings-btn');
    if (button) {
        button.title = `Network · ${name} · ${label}`;
        button.setAttribute('aria-label', `Network: ${name}, ${label}`);
    }

    const title = $('net-title');
    if (title) title.textContent = name;
    const sub = $('settings-active-server');
    if (sub) {
        sub.textContent = state === 'ok' ? `Connected · ${latency} ms · ${transport}`
            : state === 'down' ? 'Not responding. Pick another route below.'
                : `Testing route · ${transport}`;
    }
}

function renderServerList(force = false) {
    const list = $('server-list');
    if (!list) return;

    const currentUrl = getSelectedWispUrl();
    const builtIn = new Set(WISP_SERVERS.map(server => normalizeWispUrl(server.url)));

    list.replaceChildren(...getAllWispServers().map(server => {
        const active = server.url === currentUrl;
        const row = document.createElement('div');
        row.className = `bx-route${active ? ' is-active' : ''}`;

        const main = document.createElement('button');
        main.type = 'button';
        main.className = 'bx-route-main';
        main.setAttribute('role', 'radio');
        main.setAttribute('aria-checked', String(active));
        main.innerHTML = '<span class="bx-radio" aria-hidden="true"></span>'
            + '<span class="bx-route-text"><span class="bx-route-name"></span><span class="bx-route-url"></span></span>'
            + '<span class="bx-route-ping"><span class="bx-dot" data-state="checking"></span><span>Testing</span></span>';
        main.querySelector('.bx-route-name').textContent = server.name || 'Custom route';
        main.querySelector('.bx-route-url').textContent = server.url;
        main.addEventListener('click', () => {
            if (!active) setWisp(server.url);
        });
        row.append(main);

        if (!builtIn.has(server.url)) {
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'bx-btn bx-route-del';
            remove.title = 'Remove route';
            remove.setAttribute('aria-label', `Remove ${server.name || 'route'}`);
            remove.append(faIcon('fa-solid fa-trash-can'));
            remove.addEventListener('click', () => deleteCustomWisp(server.url));
            row.append(remove);
        }

        checkServerHealth(server.url, row, force);
        return row;
    }));
}

async function checkServerHealth(url, row, force = false) {
    const result = await getServerHealth(url, 2500, force ? 0 : HEALTH_CACHE_TTL);
    const dot = row.querySelector('.bx-route-ping .bx-dot');
    const text = row.querySelector('.bx-route-ping span:last-child');
    if (!dot || !text) return;
    dot.dataset.state = result.success ? 'ok' : 'down';
    text.textContent = result.success ? `${result.latency} ms` : 'Offline';
    if (url === getSelectedWispUrl()) setNetStatus(result);
}

function retestRoutes() {
    spinOnce($('np-retest'));
    healthCache.clear();
    netStatus = { state: 'checking', latency: null };
    renderNetStatus();
    renderServerList(true);
}

function toggleWispAutoswitch() {
    const enabled = window.Settings?.get('wispAutoswitch') === false;
    window.Settings?.set('wispAutoswitch', enabled);
    navigator.serviceWorker?.controller?.postMessage({ type: 'config', autoswitch: enabled });
    syncSettingsControls();
}

function setTransportChoice(value) {
    if ((window.Settings?.get('transport') || 'epoxy') === value) return;
    window.Settings?.set('transport', value);
    setRuntimeTransportStatus({ selected: value, active: null, fallback: false });
    notify('success', 'Transport updated', `${getTransportLabel(value)} selected. Reloading your tabs…`);
    saveSession();
    setTimeout(() => location.reload(), 900);
}

function saveCustomWisp() {
    const input = $('custom-wisp-input');
    const url = normalizeWispUrl(input?.value);
    if (!input?.value.trim() || !/^wss?:\/\//i.test(url)) {
        notify('error', 'Invalid route', 'Routes start with ws:// or wss://');
        return;
    }

    const customWisps = getStoredWisps();
    if ([...WISP_SERVERS, ...customWisps].some(w => normalizeWispUrl(w.url) === url)) {
        notify('warning', 'Already added', 'That route is already in the list.');
        return;
    }

    customWisps.push({ name: `Custom ${customWisps.length + 1}`, url });
    window.Settings?.set('customWisps', customWisps);
    input.value = '';
    setWisp(url);
}

function deleteCustomWisp(url) {
    url = normalizeWispUrl(url);
    if (!confirm('Remove this route?')) return;
    const custom = getStoredWisps().filter(w => normalizeWispUrl(w.url) !== url);
    window.Settings?.set('customWisps', custom);
    if (getSelectedWispUrl() === url) setWisp(DEFAULT_WISP);
    else renderServerList();
}

function setWisp(url) {
    saveSession();
    applyWispSelection(url, { reload: true });
}

function applyWispSelection(url, options = {}) {
    url = normalizeWispUrl(url);
    if (getSelectedWispUrl() === url) {
        if (options.reload) setTimeout(() => location.reload(), options.reloadDelay ?? 500);
        return false;
    }

    lastRouteSwitchAt = Date.now();
    window.Settings?.set('proxServer', url);
    sharedConnection = null;
    sharedConnectionReady = false;

    navigator.serviceWorker?.controller?.postMessage({
        type: 'config',
        wispurl: url,
        servers: getAllWispServers(),
        autoswitch: window.Settings?.get('wispAutoswitch') !== false,
        transport: window.Settings?.get('transport') || 'epoxy'
    });

    const cached = healthCache.get(url)?.result;
    if (cached) setNetStatus(cached);
    syncSettingsControls();
    renderServerList();

    if (options.notify) {
        const server = getAllWispServers().find(item => item.url === url);
        const latency = Number.isFinite(options.latency) ? ` (${options.latency} ms)` : '';
        const reason = options.reason ? ` ${options.reason}.` : '';
        notify('info', options.source || 'Routing', `Switched to ${server?.name || url}${latency}.${reason}`.replace(/\s+/g, ' ').trim());
    }

    if (options.reload) setTimeout(() => location.reload(), options.reloadDelay ?? 500);
    return true;
}


function bindChrome() {
    $('back-btn').addEventListener('click', () => frameHistory(-1));
    $('fwd-btn').addEventListener('click', () => frameHistory(1));
    $('reload-btn').addEventListener('click', reloadTab);
    $('new-tab-btn').addEventListener('click', newTab);
    $('tab-count').addEventListener('click', () => togglePop('tabs'));
    $('tab-sheet').addEventListener('keydown', onMenuKey);
    $('tab-sheet-new').addEventListener('click', () => {
        closePops();
        newTab();
    });
    $('menu-btn').addEventListener('click', () => togglePop('menu'));
    $('wisp-settings-btn').addEventListener('click', () => togglePop('net'));
    $('bx-menu').addEventListener('click', onMenuClick);
    $('bx-menu').addEventListener('keydown', onMenuKey);
    $('np-retest').addEventListener('click', retestRoutes);
    $('np-add').addEventListener('submit', e => {
        e.preventDefault();
        saveCustomWisp();
    });
    $('autoswitch-toggle').addEventListener('click', toggleWispAutoswitch);
    $('transport-seg').addEventListener('click', e => {
        const button = e.target.closest('[data-transport]');
        if (button) setTransportChoice(button.dataset.transport);
    });
    $('skip-btn').addEventListener('click', () => {
        revealPage(getActiveTab());
    });
    $('boot-retry').addEventListener('click', () => location.reload());
    bindOmnibox();

    document.addEventListener('pointerdown', e => {
        if (!openPopName) return;
        const [panelId, buttonId] = POPS[openPopName];
        if ($(panelId).contains(e.target) || $(buttonId).contains(e.target)) return;
        closePops();
    });
    window.addEventListener('blur', () => closePops());
    document.addEventListener('keydown', e => {
        if (handleShortcut(e)) return;
        if (e.key === 'Escape' && openPopName) {
            e.preventDefault();
            closePops(true);
        }
    }, true);

    window.addEventListener('hashchange', () => {
        const url = takeHashUrl();
        if (url) openUrl(url, { newTab: !isNtUrl(getActiveTab()?.url) });
    });

    window.addEventListener('message', e => {
        if (e.origin !== location.origin || e.data?.type !== 'navigate' || !e.data.url) return;
        const url = resolveInput(e.data.url);
        if (e.data.newTab) {
            createTab({ url, activate: false });
            return;
        }
        const source = tabs.find(tab => tab.frame?.frame.contentWindow === e.source) || getActiveTab();
        navigateTab(source, url);
    });
}

document.addEventListener('DOMContentLoaded', init);
