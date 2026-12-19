const ADBLOCK = {
    blocked: [
        "*youtube.com/get_video_info?*adformat=*",
        "*googlevideo.com/videoplayback*",
        "*youtube.com/api/stats/ads/*",
        "*youtube.com/pagead/*",
        "*youtube.com/api/stats*",
        "*youtube.com/get_midroll*",
        "*youtube.com/ptracking*",
        "*.facebook.com/ads/*",
        "*youtube.com/youtubei/v1/player*",
        "*youtube.com/s/player*",
        "*youtube.com/api/timedtext*",
        "*.facebook.com/tr/*",
        "*.fbcdn.net/ads/*",
        "*graph.facebook.com/ads/*",
        "*graph.facebook.com/pixel*",
        "*ads-api.twitter.com/*",
        "*analytics.twitter.com/*",
        "*.twitter.com/i/ads/*",
        "*.ads.yahoo.com*",
        "*.advertising.com*",
        "*.adtechus.com*",
        "*.oath.com*",
        "*.verizonmedia.com*",
        "*.amazon-adsystem.com*",
        "*aax.amazon-adsystem.com/*",
        "*c.amazon-adsystem.com/*",
        "*.adnxs.com*",
        "*.adnxs-simple.com*",
        "*ab.adnxs.com/*",
        "*doubleclick.net*",
        "*googlesyndication.com*",
        "*googleadservices.com*",
        "*.rubiconproject.com*",
        "*.magnite.com*",
        "*.pubmatic.com*",
        "*ads.pubmatic.com/*",
        "*.criteo.com*",
        "*bidder.criteo.com/*",
        "*static.criteo.net/*",
        "*.openx.net*",
        "*.openx.com*",
        "*.indexexchange.com*",
        "*.casalemedia.com*",
        "*.indexexchange.com*",
        "*.adcolony.com*",
        "*.chartboost.com*",
        "*.unityads.unity3d.com*",
        "*.inmobiweb.com*",
        "*.tapjoy.com*",
        "*.applovin.com*",
        "*.vungle.com*",
        "*.ironsrc.com*",
        "*.fyber.com*",
        "*.smaato.net*",
        "*.supersoniads.com*",
        "*.startappservice.com*",
        "*.airpush.com*",
        "*.outbrain.com*",
        "*.taboola.com*",
        "*.revcontent.com*",
        "*.zedo.com*",
        "*.mgid.com*",
        "*/ads/*",
        "*/adserver/*",
        "*/adclick/*",
        "*/banner_ads/*",
        "*/sponsored/*",
        "*/promotions/*",
        "*/tracking/ads/*",
        "*/promo/*",
        "*/affiliates/*",
        "*/partnerads/*",
        "*moatads.com*",
        "*adsafeprotected.com*",
        "*chartbeat.com*",
        "*scorecardresearch.com*",
        "*quantserve.com*",
        "*krxd.net*",
        "*demdex.net*"
    ]
};

const ADRULES = ADBLOCK.blocked.map(pattern => {
    try {
        const regexPattern = pattern
            .replace(/\./g, '\\.')
            .replace(/\?/g, '\\?')
            .replace(/\*/g, '.*');
        return new RegExp('^' + regexPattern + '$', 'i');
    } catch {
        return null;
    }
}).filter(Boolean);

function isAdBlocked(url) {
    const urlStr = url.toString();
    for (const regex of ADRULES) {
        if (regex.test(urlStr)) return true;
    }
    return false;
}

function normalizeServers(servers) {
    const seen = new Set();
    return servers.map(server => ({
        ...server,
        url: normalizeWispUrl(server?.url)
    })).filter(server => {
        if (!server?.url || seen.has(server.url)) return false;
        seen.add(server.url);
        return true;
    });
}

function normalizeWispUrl(url) {
    const value = String(url || '').trim();
    if (!value) return value;
    if (!/^wss?:\/\//i.test(value)) return value;
    return value.endsWith('/') ? value : `${value}/`;
}

const swPath = self.location.pathname;
const basePath = swPath.substring(0, swPath.lastIndexOf('/') + 1);
self.basePath = self.basePath || basePath;

self.$scramjet = {
    files: {
        wasm: "https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/JS/sj.wasm.wasm",
        sync: "https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/JS/sj.sync.js",
    }
};

importScripts("https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/JS/sj.all.js");
importScripts("https://cdn.jsdelivr.net/npm/@mercuryworkshop/bare-mux@2.1.9/dist/index.js");

const { ScramjetServiceWorker } = $scramjetLoadWorker();
const scramjet = new ScramjetServiceWorker({
    prefix: basePath + "sj/"
});

self.addEventListener('install', (e) => self.skipWaiting());
const NT_CACHE = 'nt-cache-v2';

self.addEventListener('activate', (e) => e.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('nt-cache-') && n !== NT_CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
})()));

let wispConfig = {
    wispurl: null,
    servers: [],
    autoswitch: true,
    transport: 'epoxy'
};

let activeTransport = null;
let serverHealth = new Map();
let currentServerStartTime = null;
const MAX_CONSECUTIVE_FAILURES = 2;
const MAX_RETRIES = 3;
const PING_TIMEOUT = 2800;
const ROUTE_MIN_GAIN = 150;
const ROUTE_GAIN_RATIO = 0.6;
const ROUTE_SWITCH_COOLDOWN = 30000;
const ROUTE_CHECK_DEBOUNCE = 4000;

let resolveConfigReady;
const configReadyPromise = new Promise(resolve => resolveConfigReady = resolve);
let lastRouteSwitchAt = 0;
let routeCheckTimer = null;

async function pingServer(url) {
    // Deprecated: the SW cannot open WebSockets; routing trusts page-reported health (routeHealthReport).
    url = normalizeWispUrl(url);
    const start = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PING_TIMEOUT);
    const healthUrl = url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');

    try {
        await fetch(healthUrl, {
            cache: 'no-store',
            mode: 'no-cors',
            signal: controller.signal
        });
        return { url, success: true, latency: Date.now() - start };
    } catch {
        return { url, success: false, latency: null };
    } finally {
        clearTimeout(timeout);
    }
}

// Last WebSocket health reported by the page; fetch probes must not drive switching.
let lastPageHealth = new Map();

function applyPageHealthReport(results) {
    if (!Array.isArray(results)) return;
    const seen = new Set();
    results.forEach(raw => {
        const url = normalizeWispUrl(raw?.url);
        if (!url || seen.has(url)) return;
        seen.add(url);
        const success = raw?.success === true;
        lastPageHealth.set(url, {
            url,
            success,
            latency: Number.isFinite(raw?.latency) ? raw.latency : null
        });
        updateServerHealth(url, success);
    });
}

function updateServerHealth(url, success) {
    const health = serverHealth.get(url) || { consecutiveFailures: 0, successes: 0, lastSuccess: 0 };

    if (success) {
        health.consecutiveFailures = 0;
        health.successes++;
        health.lastSuccess = Date.now();
    } else {
        health.consecutiveFailures++;
    }

    serverHealth.set(url, health);
    return health;
}

function switchToServer(url, latency = null, reason = 'Connection unstable') {
    url = normalizeWispUrl(url);
    if (url === wispConfig.wispurl) return;
    if (Date.now() - lastRouteSwitchAt < ROUTE_SWITCH_COOLDOWN) return;

    lastRouteSwitchAt = Date.now();
    wispConfig.wispurl = url;
    currentServerStartTime = Date.now();

    scramjet.client = null;
    activeTransport = null;

    self.clients.matchAll().then(clients => {
        clients.forEach(client => {
            client.postMessage({
                type: 'wispChanged',
                url: url,
                name: wispConfig.servers.find(s => s.url === url)?.name || 'New Server',
                latency: latency,
                reason: reason
            });
        });
    });
}

function scheduleRouteCheck(delay = ROUTE_CHECK_DEBOUNCE) {
    if (!wispConfig.autoswitch || !wispConfig.servers?.length) return;
    if (routeCheckTimer) clearTimeout(routeCheckTimer);
    routeCheckTimer = setTimeout(() => {
        routeCheckTimer = null;
        proactiveServerCheck();
    }, delay);
}

async function proactiveServerCheck() {
    if (!wispConfig.autoswitch || !wispConfig.servers || wispConfig.servers.length === 0) return;
    if (Date.now() - lastRouteSwitchAt < ROUTE_SWITCH_COOLDOWN) return;
    if (!lastPageHealth.size) return;

    const currentUrl = wispConfig.wispurl;
    const configured = new Set(wispConfig.servers.map(s => normalizeWispUrl(s.url)));
    const results = [...lastPageHealth.values()].filter(r => configured.has(r.url));
    if (!results.length) return;

    const bestWorking = results
        .filter(r => r.success)
        .sort((a, b) => a.latency - b.latency)[0];

    if (bestWorking && bestWorking.url !== currentUrl) {
        const currentResult = results.find(r => r.url === currentUrl);
        const latencyGain = currentResult?.success ? currentResult.latency - bestWorking.latency : 0;
        const shouldSwitch = !currentResult?.success ||
            (latencyGain >= ROUTE_MIN_GAIN && bestWorking.latency <= currentResult.latency * ROUTE_GAIN_RATIO) ||
            (currentResult.latency >= 1200 && latencyGain >= ROUTE_MIN_GAIN);

        if (shouldSwitch) {
            switchToServer(bestWorking.url, bestWorking.latency, !currentResult?.success ? "Current route is offline" : `${latencyGain}ms faster than current route`);
        }
    }
}

self.addEventListener("message", (event) => {
    const { data } = event;

    if (data.type === "config") {
        if (data.wispurl) {
            data.wispurl = normalizeWispUrl(data.wispurl);
            if (data.wispurl !== wispConfig.wispurl) {
                lastRouteSwitchAt = Date.now();
                scramjet.client = null;
                activeTransport = null;
            }
            wispConfig.wispurl = data.wispurl;
            currentServerStartTime = Date.now();
        }
        if (data.servers && data.servers.length > 0) {
            wispConfig.servers = normalizeServers(data.servers);
            scheduleRouteCheck();
        }
        if (typeof data.autoswitch !== 'undefined') {
            wispConfig.autoswitch = data.autoswitch;
            scheduleRouteCheck();
        }
        if (data.transport) {
            if (data.transport !== wispConfig.transport) {
                scramjet.client = null;
                activeTransport = null;
            }
            wispConfig.transport = data.transport;
        }
        if (wispConfig.wispurl && resolveConfigReady) {
            resolveConfigReady();
            resolveConfigReady = null;
        }
    } else if (data.type === "ping") {
        pingServer(wispConfig.wispurl).then(result => {
            self.clients.matchAll().then(clients => {
                clients.forEach(client => {
                    client.postMessage({ type: 'pingResult', ...result });
                });
            });
        });
    } else if (data.type === "routeHealthReport") {
        applyPageHealthReport(data.results);
        scheduleRouteCheck(0);
    } else if (data.type === "routeHealth") {
        // Legacy path: answer from page-reported WS health; unknown servers are offline.
        const urls = Array.isArray(data.urls) ? [...new Set(data.urls.map(normalizeWispUrl).filter(Boolean))] : [];
        const results = urls.map(url => lastPageHealth.get(url) || { url, success: false, latency: null });
        event.ports?.[0]?.postMessage({
            type: 'routeHealthResult',
            results
        });
    } else if (data.type === "transportStatusRequest") {
        event.ports?.[0]?.postMessage(getTransportStatusPayload());
        if (!event.ports?.[0]) notifyTransportStatus();
    }
});

self.addEventListener("fetch", (event) => {
    event.respondWith((async () => {
        if (isAdBlocked(event.request.url)) {
            return new Response(new ArrayBuffer(0), { status: 204 });
        }

        await scramjet.loadConfig();
        if (scramjet.route(event)) {
            return scramjet.fetch(event);
        }

        try {
            const url = new URL(event.request.url);
            const isCacheable = event.request.method === "GET" && 
                (url.pathname.endsWith('NT.html') || 
                 url.pathname.endsWith('.css') || 
                 (url.pathname.endsWith('.js') && !url.pathname.includes('script.js') && !url.pathname.includes('sw.js')) || 
                 url.hostname.includes("cloudflare") || 
                 url.hostname.includes("jsdelivr"));

            if (isCacheable && !url.pathname.includes('/sj/')) {
                const cachedRes = await caches.match(event.request);
                const fetchPromise = fetch(event.request).then(async res => {
                    if (res.ok) {
                        const cache = await caches.open(NT_CACHE);
                        cache.put(event.request, res.clone());
                    }
                    return res;
                }).catch(() => null);

                if (cachedRes) {
                    const clients = await self.clients.matchAll();
                    clients.filter((c) => c.id === event.clientId || c.id === event.resultingClientId).forEach((c) => c.postMessage({ type: 'resource-loaded', url: event.request.url, status: cachedRes.status }));
                    return cachedRes;
                }

                const res = await fetchPromise;
                if (res) {
                    const clients = await self.clients.matchAll();
                    clients.filter((c) => c.id === event.clientId || c.id === event.resultingClientId).forEach((c) => c.postMessage({ type: 'resource-loaded', url: event.request.url, status: res.status }));
                    return res;
                }
            }

            const response = await fetch(event.request);
            const clients = await self.clients.matchAll();
            clients.forEach(client => {
                client.postMessage({
                    type: 'resource-loaded',
                    url: event.request.url,
                    status: response.status
                });
            });
            return response;
        } catch (err) {
            const clients = await self.clients.matchAll();
            clients.forEach(client => {
                client.postMessage({
                    type: 'resource-loaded',
                    url: event.request.url,
                    status: 0
                });
            });
            throw err;
        }
    })());
});

const EPOXY_URL = "https://cdn.jsdelivr.net/npm/@mercuryworkshop/epoxy-transport@2.1.28/dist/index.mjs";
const LIBCURL_URL = "https://cdn.jsdelivr.net/gh/Destroyed12121/sjassets@02f96a39d00e02521dbde4a9a8fff8e536eab28b/library.mjs";

function isTlsError(msg) {
    msg = (msg || '').toLowerCase();
    return msg.includes('tls') || msg.includes('handshake') || (msg.includes('eof') && msg.includes('connect'));
}

function shouldSwapTransport(err) {
    const msg = (err?.message || '').toLowerCase();
    return msg.includes("headers is not iterable") ||
        msg.includes("connect") ||
        msg.includes("eof") ||
        msg.includes("handshake") ||
        msg.includes("reset");
}

function getTransportStatusPayload(type = 'transportStatus', error = '') {
    const isFallback = Boolean(activeTransport && activeTransport !== wispConfig.transport);
    return {
        type,
        selected: wispConfig.transport,
        active: activeTransport,
        fallback: isFallback,
        original: wispConfig.transport,
        fallbackTransport: isFallback ? activeTransport : null,
        error
    };
}

async function notifyTransportStatus(error = '') {
    const clients = await self.clients.matchAll();
    clients.forEach(client => client.postMessage(getTransportStatusPayload('transportStatus', error)));
}

async function notifyTransportFallback(original, fallback, error) {
    const clients = await self.clients.matchAll();
    clients.forEach(client => {
        client.postMessage({
            type: 'transportFallback',
            selected: wispConfig.transport,
            active: fallback,
            fallback: true,
            original,
            fallbackTransport: fallback,
            error: error?.message || String(error || '')
        });
    });
}

let bareMuxConnection = null;

const getTransportUrl = (transport) => transport === "libcurl" ? LIBCURL_URL : EPOXY_URL;
const getTransportOptions = (transport, wispUrl) => {
    wispUrl = normalizeWispUrl(wispUrl);
    return [transport === "libcurl" ? { websocket: wispUrl } : { wisp: wispUrl }];
};

async function setupTransport(transport, wispUrl) {
    if (!bareMuxConnection) {
        bareMuxConnection = new BareMux.BareMuxConnection(basePath + "bareworker.js");
    }

    await bareMuxConnection.setTransport(getTransportUrl(transport), getTransportOptions(transport, wispUrl));
    activeTransport = transport;
    notifyTransportStatus();
    
    scramjet.client = new BareMux.BareClient();
}

scramjet.addEventListener("request", async (e) => {
    e.response = (async () => {
        await configReadyPromise;

        if (!wispConfig.wispurl) {
            return new Response("Wisp URL not configured", { status: 500 });
        }

        if (!scramjet.client) {
            try {
                await setupTransport(wispConfig.transport, wispConfig.wispurl);
            } catch (err) {
                const original = wispConfig.transport;
                const fallback = original === "libcurl" ? "epoxy" : "libcurl";
                try {
                    await setupTransport(fallback, wispConfig.wispurl);
                    await notifyTransportFallback(original, fallback, err);
                } catch {
                    throw err;
                }
            }
        }

        let lastErr;
        let triedTransportSwap = false;
        let triedServerSwap = false;

        for (let i = 0; i <= MAX_RETRIES; i++) {
            try {
                const response = await scramjet.client.fetch(e.url, {
                    method: e.method,
                    body: e.body,
                    headers: e.requestHeaders,
                    credentials: "include",
                    mode: e.mode === "cors" ? e.mode : "same-origin",
                    cache: e.cache,
                    redirect: "manual",
                    duplex: "half",
                });

                self.clients.matchAll().then(clients => {
                    clients.forEach(client => {
                        client.postMessage({
                            type: 'resource-loaded',
                            url: e.url,
                            status: response.status
                        });
                    });
                });

                return response;
            } catch (err) {
                lastErr = err;
                const isRetryable = shouldSwapTransport(err);

                if (isRetryable && e.method === 'GET' && !triedTransportSwap) {
                    triedTransportSwap = true;
                    const original = activeTransport || wispConfig.transport;
                    const fallback = original === "libcurl" ? "epoxy" : "libcurl";
                    try {
                        scramjet.client = null;
                        await setupTransport(fallback, wispConfig.wispurl);
                        await notifyTransportFallback(original, fallback, err);
                        continue;
                    } catch { }
                }

                if (!isRetryable || e.method !== 'GET') break;

                if (isTlsError(err.message) && !triedServerSwap && wispConfig.autoswitch && wispConfig.servers?.length > 1) {
                    triedServerSwap = true;
                    // Fail over on page-reported health; fetch probes misreport WS-only hosts.
                    const candidates = [...lastPageHealth.values()]
                        .filter(r => r.success && normalizeWispUrl(r.url) !== normalizeWispUrl(wispConfig.wispurl))
                        .sort((a, b) => (a.latency ?? Infinity) - (b.latency ?? Infinity));
                    for (const server of wispConfig.servers) {
                        const known = candidates.find(c => normalizeWispUrl(c.url) === normalizeWispUrl(server.url));
                        if (!known) continue;
                        switchToServer(server.url, known.latency, "TLS handshake failure");
                        scramjet.client = null;
                        try {
                            await setupTransport(activeTransport || wispConfig.transport, server.url);
                            continue;
                        } catch { }
                        break;
                    }
                }

                if (i === MAX_RETRIES) break;

                scramjet.client = null;
                await new Promise(r => setTimeout(r, 500 * (i + 1)));
                try {
                    await setupTransport(activeTransport || wispConfig.transport, wispConfig.wispurl);
                } catch { }
            }
        }

        updateServerHealth(wispConfig.wispurl, false);

        if (wispConfig.autoswitch && wispConfig.servers && wispConfig.servers.length > 1 && !triedServerSwap) {
            const currentHealth = serverHealth.get(wispConfig.wispurl);

            if (currentHealth && currentHealth.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
                const candidates = [...lastPageHealth.values()]
                    .filter(r => r.success && normalizeWispUrl(r.url) !== normalizeWispUrl(wispConfig.wispurl))
                    .sort((a, b) => (a.latency ?? Infinity) - (b.latency ?? Infinity));
                for (const candidate of candidates) {
                    const server = wispConfig.servers.find(s => normalizeWispUrl(s.url) === normalizeWispUrl(candidate.url));
                    if (!server) continue;
                    const serverH = serverHealth.get(candidate.url);
                    if (!serverH || serverH.consecutiveFailures < MAX_CONSECUTIVE_FAILURES) {
                        switchToServer(server.url, candidate.latency);
                        break;
                    }
                }
            }
        }

        return new Response("Scramjet Fetch Error: " + lastErr.message, { status: 502 });
    })();
});

