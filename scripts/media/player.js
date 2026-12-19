const params = new URLSearchParams(window.location.search);
const type = params.get('type'), id = params.get('id'), title = params.get('title'), source = params.get('source');
let urlParam = params.get('url');
let imgParam = params.get('img');
let season = params.get('season') || '1', episode = params.get('episode') || '1';

// Callers pass full ?url=...&img=...; they are stashed in localStorage under a per-navigation token (k) and stripped from the address bar.
function playerStoreKey(token) {
    return `phantom_player_data_${token}`;
}
try {
    let token = params.get('k');
    const storeGet = (k) => {
        try { return localStorage.getItem(k); } catch { return null; }
    };
    const storeSet = (k, v) => {
        try { localStorage.setItem(k, v); } catch {}
    };
    if (urlParam || imgParam) {
        if (!token) {
            token = `${Date.now().toString(36)}${Math.floor(Math.random() * 0xffffff).toString(36)}`;
        }
        storeSet(playerStoreKey(token), JSON.stringify({ url: urlParam || '', img: imgParam || '' }));
        params.set('k', token);
    } else if (token) {
        const saved = JSON.parse(storeGet(playerStoreKey(token)) || 'null');
        if (saved) {
            if (!urlParam && saved.url) urlParam = saved.url;
            if (!imgParam && saved.img) imgParam = saved.img;
        }
    }
} catch {}
function cleanPlayerUrl() {
    try {
        if (!params.get('url') && !params.get('img')) return;
        const clean = new URLSearchParams();
        for (const k of ['type', 'id', 'title', 'season', 'episode', 'source', 'developer', 'author', 'k']) {
            const v = params.get(k);
            if (v !== null) clean.set(k, v);
        }
        const next = `${window.location.pathname}${clean.toString() ? `?${clean.toString()}` : ''}${window.location.hash || ''}`;
        window.history.replaceState(null, '', next);
    } catch {}
}
function getShareableUrl() {
    // Resume needs the full URL, so re-attach restored values.
    try {
        const u = new URL(window.location.href);
        if (urlParam && !u.searchParams.get('url')) u.searchParams.set('url', urlParam);
        if (imgParam && !u.searchParams.get('img')) u.searchParams.set('img', imgParam);
        return u.href;
    } catch {
        return window.location.href;
    }
}

// Not exported: settings.html keeps its own copy so it doesn't need player.js.
const PROVIDERS = [
    { id: 'vidsrc_su', name: 'Vidsrc.su', urls: { movie: 'https://vidsrc.su/movie/{id}?autoplay=true', tv: 'https://vidsrc.su/tv/{id}/{season}/{episode}?autoplay=true&autonextepisode=true' } },
];

    const GAME_CDN_ALLOWLIST = [
        'https://cdn.jsdelivr.net/gh/Destroyed12121/',
        'https://raw.githack.com/gmshelf/'
    ];

    function isAllowlistedGameUrl(url) {
        try {
            const absolute = new URL(String(url || ''), window.location.href).href;
            return GAME_CDN_ALLOWLIST.some((prefix) => absolute.startsWith(prefix));
        } catch {
            return false;
        }
    }

    function getNpmFallback(url) {
        const m = url.match(/cdn\.jsdelivr\.net\/gh\/[^/]+\/([^/@]+)/);
        const fallback = m ? url.replace(/cdn\.jsdelivr\.net\/gh\/[^/]+\/[^/@]+/, `cdn.jsdelivr.net/npm/${m[1]}`) : null;
        return fallback && isAllowlistedGameUrl(url) ? fallback : null;
    }

const isPlayerPage = document.getElementById('game-frame') !== null;

if (isPlayerPage) {
    const frame = document.getElementById('game-frame'), titleEl = document.getElementById('player-title'), descEl = document.getElementById('player-desc'), metaEl = document.getElementById('player-meta'), relayToggle = document.getElementById('relay-toggle');
    const chatContainer = document.getElementById('chat-container'), chatFrame = document.getElementById('chat-frame'), btnChat = document.getElementById('btn-chat');
    const loadingEl = document.getElementById('player-loading'), loadingTitleEl = document.getElementById('player-loading-title'), loadingStatusEl = document.getElementById('player-loading-status'), loadingEyebrowEl = document.getElementById('player-loading-eyebrow'), loadingBackdrop = document.getElementById('player-loading-backdrop');
    const sourcePanel = document.getElementById('source-panel'), sourceList = document.getElementById('source-list'), sourceMenuValue = document.getElementById('source-menu-value');
    const btnSourcePanel = document.getElementById('btn-source-panel'), btnLoadingRescue = document.getElementById('btn-loading-rescue');
    const frameWrapper = document.getElementById('frame-wrapper'), playerBar = document.getElementById('player-bar');
    const isGameType = type === 'game' || type === 'video' || type === 'gnmath';
    let gameTracker = null;
    const playerMenu = document.getElementById('player-menu'), playerMenuMain = document.getElementById('player-menu-main'), btnPlayerMenu = document.getElementById('btn-player-menu');

    let currentUrl = '', curProvIdx = 0, currentGameHtml = '';
    let gameRelayTried = false;
    const providerHealth = {};
    const prefsKey = 'phantom_player_prefs';
    const prefs = JSON.parse(localStorage.getItem(prefsKey) || '{}');
    let relayGameFrame = null;
    let relayChatFrame = null;
    let relayFrameScriptPromise = null;

    function savePrefs() {
        localStorage.setItem(prefsKey, JSON.stringify(prefs));
    }

    function ensureRelayFrame() {
        if (window.RelayFrame) return Promise.resolve(window.RelayFrame);
        if (relayFrameScriptPromise) return relayFrameScriptPromise;

        relayFrameScriptPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = '../discover/frame.js';
            script.onload = () => window.RelayFrame ? resolve(window.RelayFrame) : reject(new Error('RelayFrame did not initialize'));
            script.onerror = () => reject(new Error('Failed to load RelayFrame'));
            document.head.appendChild(script);
        });

        return relayFrameScriptPromise;
    }

    function clearRelaySlot(slot) {
        const current = slot === 'chat' ? relayChatFrame : relayGameFrame;
        if (current?.frame) current.frame.remove();
        if (slot === 'chat') {
            relayChatFrame = null;
            if (chatFrame) chatFrame.style.display = '';
        } else {
            relayGameFrame = null;
            frame.style.display = 'block';
        }
    }

    async function loadRelayedFrame(targetUrl, targetFrame, slot, options = {}) {
        await ensureRelayFrame();
        clearRelaySlot(slot);

        const container = targetFrame.parentElement;
        targetFrame.style.display = 'none';

        const relayed = await window.RelayFrame.createFrame('', container, {
            id: `${targetFrame.id || slot}-relay`,
            className: options.className ?? targetFrame.className,
            allow: options.allow || targetFrame.allow || 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-read; clipboard-write',
            sandbox: options.sandbox,
            allowFullscreen: true
        });

        relayed.frame.style.width = '100%';
        relayed.frame.style.height = '100%';
        relayed.frame.style.border = 'none';
        relayed.frame.style.background = 'transparent';

        if (slot === 'chat') relayChatFrame = relayed;
        else relayGameFrame = relayed;

        relayed.frame.addEventListener('load', () => {
            if (options.quiet) return;
            setPlayerStatus('Ready', 'ready');
            hideLoadingSoon(550);
            if (type !== 'movie' && type !== 'tv') switcher.clear();
        }, { once: true });

        relayed.go(targetUrl);
        return relayed;
    }

    function getActiveContentFrame() {
        return relayGameFrame?.frame?.isConnected ? relayGameFrame.frame : frame;
    }

    // Movie/TV embeds refuse to play with any sandbox flag; games stay sandboxed and top-navigation is never allowed.
    const MOVIE_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-presentation';
    const GAME_SANDBOX = 'allow-scripts allow-forms allow-popups';
    const ORIGIN_SHIM = '<script>!function(){window.addEventListener("keydown",function(e){var t=e.target&&e.target.tagName;if([32,37,38,39,40].indexOf(e.keyCode)>-1&&t!=="INPUT"&&t!=="TEXTAREA"&&t!=="SELECT"&&!(e.target&&e.target.isContentEditable))e.preventDefault()},{passive:false});window.addEventListener("error",function(e){try{parent.postMessage({type:"phantom-game-error",message:(String((e&&e.message)||"game error")+" @ "+String((e&&e.filename)||"").split("/").pop()+":"+((e&&e.lineno)||0)).slice(0,160)},"*")}catch(_){}});function t(e){var n={};return{getItem:function(t){return e+t in n?n[e+t]:null},setItem:function(t,r){n[e+t]=String(r)},removeItem:function(t){delete n[e+t]},clear:function(){for(var t in n)0===t.indexOf(e)&&delete n[t]},key:function(t){var r=Object.keys(n).filter(function(t){return 0===t.indexOf(e)});return t<r.length?r[t].slice(e.length):null},get length(){return Object.keys(n).filter(function(t){return 0===t.indexOf(e)}).length}}}try{void document.cookie}catch(e){var c="";try{Object.defineProperty(document,"cookie",{configurable:!0,get:function(){return c},set:function(e){c=String(e).split(";")[0]}})}catch(e){}}try{Object.defineProperty(navigator,"serviceWorker",{configurable:!0,value:{register:function(){return Promise.resolve({scope:"",update:function(){return Promise.resolve()},unregister:function(){return Promise.resolve(!0)}})},getRegistration:function(){return Promise.resolve(void 0)},getRegistrations:function(){return Promise.resolve([])},addEventListener:function(){},removeEventListener:function(){},ready:Promise.resolve({active:null})}})}catch(e){}try{Object.defineProperty(window,"caches",{configurable:!0,value:{open:function(){return Promise.resolve({match:function(){return Promise.resolve(void 0)},put:function(){return Promise.resolve()},addAll:function(){return Promise.resolve()},keys:function(){return Promise.resolve([])},delete:function(){return Promise.resolve(!0)}})},has:function(){return Promise.resolve(!1)},delete:function(){return Promise.resolve(!0)},keys:function(){return Promise.resolve([])},match:function(){return Promise.resolve(void 0)}}})}catch(e){}try{void window.localStorage.length}catch(e){try{Object.defineProperty(window,"localStorage",{configurable:!0,value:t("ls:")})}catch(e){}}try{void window.sessionStorage.length}catch(e){try{Object.defineProperty(window,"sessionStorage",{configurable:!0,value:t("ss:")})}catch(e){}}}();</script>';
    const MOVIE_ALLOW = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    // The real ytgame SDK waits for a YouTube host handshake that never arrives here.
    const YTGAME_STUB = '<script>if(!window.ytgame){window.ytgame={SDK_VERSION:"standalone",IN_PLAYABLES_ENV:false,SdkError:function(t){this.errorType=t;this.message=""},SdkErrorType:{UNDEFINED:0,GAMEAPI_UNDEFINED:1},game:{firstFrameReady:function(){},gameReady:function(){},loadData:function(){try{return Promise.resolve(localStorage.getItem("phantom-ytgame-save")||"")}catch(e){return Promise.resolve("")}},saveData:function(d){try{localStorage.setItem("phantom-ytgame-save",d)}catch(e){}return Promise.resolve()}},engagement:{sendScore:function(){return Promise.resolve()}},ads:{requestAd:function(){return Promise.resolve(3)},requestInterstitialAd:function(){return Promise.resolve()},AdResult:{UNKNOWN:0,SHOWED:1,REJECTED:3,DISMISSED:2}},health:{logError:function(){},logWarning:function(){}},system:{getLanguage:function(){return Promise.resolve("en")},isAudioEnabled:function(){return true},onAudioEnabledChange:function(){return function(){}},onPause:function(){return function(){}},onResume:function(){return function(){}}}};window.ytgamehelper={myConsoleLog:function(){}}}</script>';

    function applyMovieSandbox(targetFrame) {
        const el = targetFrame || frame;
        if (!el) return;
        el.removeAttribute('sandbox');
        el.setAttribute('allow', MOVIE_ALLOW);
    }

    function applyGameSandbox(targetFrame) {
        const el = targetFrame || frame;
        if (!el) return;
        el.setAttribute('sandbox', GAME_SANDBOX);
    }

    function mediaKey() {
        if (source === 'twitch') return `twitch_${id || 'live'}`;
        if (type === 'tv') return `${type}_${id}_s${season}_e${episode}`;
        return `${type || 'media'}_${id || title || urlParam || 'unknown'}`;
    }

    function providerPrefKey() {
        return `phantom_provider_${type || 'media'}_${id || 'global'}`;
    }

    function relayUserDisabled() {
        return prefs.relay === false || params.get('relay') === 'false';
    }

    function setRelayPreference(active) {
        prefs.relay = !!active;
        savePrefs();
    }

    function setPlayerStatus() {
        // No-op: kept for existing callers.
    }

    function setSourceSummary(label) {
        if (sourceMenuValue && label) sourceMenuValue.textContent = label;
    }

    let loadingHideTimer = null;
    function setLoading(active, message, eyebrow = null) {
        if (!loadingEl) return;
        clearTimeout(loadingHideTimer);
        if (loadingTitleEl) loadingTitleEl.textContent = titleEl?.textContent || title || 'Loading...';
        if (loadingStatusEl && message) loadingStatusEl.textContent = message;
        if (loadingEyebrowEl) loadingEyebrowEl.textContent = eyebrow || (active ? 'Loading' : 'Ready');
        const needsAction = active && /issue|missing|failed|stalled/i.test(eyebrow || '');
        if (btnLoadingRescue) btnLoadingRescue.hidden = !needsAction;
        const loadingClose = document.getElementById('btn-loading-close');
        if (loadingClose) loadingClose.hidden = !needsAction;
        loadingEl.classList.toggle('needs-action', needsAction);
        loadingEl.classList.toggle('active', active);
        if (active) hideNotice();
        gameTracker?.setReady(!active);
    }

    function hideLoadingSoon(delay) {
        clearTimeout(loadingHideTimer);
        loadingHideTimer = setTimeout(() => setLoading(false, 'Ready', 'Ready'), delay);
    }

    const noticeEl = document.getElementById('player-notice'), noticeTextEl = document.getElementById('player-notice-text');
    let noticeTimer = null;
    function showNotice(message) {
        if (!noticeEl || !noticeTextEl) return;
        noticeTextEl.textContent = message;
        noticeTextEl.title = message;
        noticeEl.hidden = false;
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(hideNotice, 7000);
    }
    function hideNotice() {
        clearTimeout(noticeTimer);
        if (noticeEl) noticeEl.hidden = true;
    }
    document.getElementById('player-notice-close')?.addEventListener('click', hideNotice);
    document.getElementById('player-notice-reload')?.addEventListener('click', () => { hideNotice(); rescuePlayback(); });

    function setArtwork(url) {
        if (!url) return;
        if (loadingBackdrop) loadingBackdrop.style.backgroundImage = `url("${String(url).replace(/"/g, '%22')}")`;
    }

    function renderSourceHealth() {
        if (!sourceList) return;
        relayToggle?.setAttribute('aria-checked', String(!!relayToggle.classList.contains('active')));
        if (type === 'game' || type === 'video' || type === 'gnmath') {
            sourceList.innerHTML = '';
            return;
        }
        if (source === 'twitch') {
            const relayActive = relayToggle?.classList.contains('active');
            sourceList.innerHTML = `
                <div class="player-source-item">
                    <strong>Primary Source</strong>
                    <span class="player-source-badge active">Active</span>
                </div>
                <button class="player-source-item" type="button" data-relay-toggle="true">
                    <strong>Proxy Mode</strong>
                    <span class="player-source-badge ${relayActive ? 'trying' : 'ready'}">${relayActive ? 'On' : 'Off'}</span>
                </button>
            `;
            sourceList.querySelector('[data-relay-toggle]')?.addEventListener('click', () => {
                if (!relayToggle) return;
                relayToggle.classList.toggle('active');
                setRelayPreference(relayToggle.classList.contains('active'));
                renderSourceHealth();
                source === 'twitch' ? loadTwitch(id) : loadGame(currentUrl || urlParam, true);
            });
            return;
        }

        sourceList.innerHTML = PROVIDERS.map((p, idx) => {
            const health = providerHealth[p.id] || (idx === curProvIdx ? 'active' : 'backup');
            const label = idx === curProvIdx && health !== 'failed' ? 'Current' : (health === 'trying' ? 'Loading' : health === 'failed' ? 'Tried' : 'Use');
            return `
                <button class="player-source-item" type="button" data-provider="${p.id}">
                    <strong>${p.name}</strong>
                    <span class="player-source-badge ${health}">${label}</span>
                </button>
            `;
        }).join('') + `
            <button class="player-source-item" type="button" data-relay-toggle="true">
                <strong>Proxy</strong>
                <span class="player-source-badge ${relayToggle?.classList.contains('active') ? 'trying' : 'ready'}">${relayToggle?.classList.contains('active') ? 'On' : 'Off'}</span>
            </button>
        `;

        sourceList.querySelectorAll('[data-provider]').forEach((item) => {
            item.addEventListener('click', () => {
                const pid = item.getAttribute('data-provider');
                const idx = PROVIDERS.findIndex(p => p.id === pid);
                if (idx !== -1) curProvIdx = idx;
                const sel = document.getElementById('provider-select');
                if (sel) sel.value = pid;
                setMenuOpen(false);
                localStorage.setItem(providerPrefKey(), pid);
                switcher.retry = 0;
                loadProvider(pid);
            });
        });

        sourceList.querySelector('[data-relay-toggle]')?.addEventListener('click', () => {
            if (!relayToggle) return;
            relayToggle.classList.toggle('active');
            setRelayPreference(relayToggle.classList.contains('active'));
            renderSourceHealth();
            loadProvider(PROVIDERS[curProvIdx].id);
        });
    }

    function markProvider(id, status) {
        if (id) providerHealth[id] = status;
        renderSourceHealth();
    }

    class SmartSwitcher {
        constructor() { 
            this.retry = 0; 
            this.triedRelay = false;
            this.confirmed = false;
            if (frame) frame.onload = () => {
                try { if (frame.contentWindow.location.href.includes('about:blank')) return; } catch(e) {}
                if (type === 'game' || type === 'video') { this.clear(); }
                else { this.confirm(); }
            };
            if (frame) frame.onerror = () => { this.fail(); };
        }
        confirm() { this.confirmed = true; this.clear(); }
        clear() { clearTimeout(this.tm); this.tm = null; }

        // fetch(no-cors) always resolves opaque so it can't detect a down provider; rely on iframe load/error plus the anti-stall timeout.
        async precheck(url) {
            if (type === 'game' || type === 'video' || type === 'movie' || type === 'tv') return true;
            const rawUrl = url.includes('embed.html#') ? url.split('embed.html#')[1] : url;
            try {
                new URL(rawUrl);
            } catch (e) { return false; }
            return new Promise((resolve) => {
                let settled = false;
                const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
                const probe = document.createElement('iframe');
                probe.style.display = 'none';
                probe.setAttribute('aria-hidden', 'true');
                probe.tabIndex = -1;
                const timer = setTimeout(() => { probe.remove(); done(true); }, 3000);
                probe.onload = () => { clearTimeout(timer); probe.remove(); done(true); };
                probe.onerror = () => { clearTimeout(timer); probe.remove(); done(false); };
                try { probe.src = rawUrl; } catch (e) { clearTimeout(timer); done(false); return; }
                document.body.appendChild(probe);
                // Framing-blocked embeds may never fire onload/onerror; the 3s timeout resolves healthy.
            });
        }

        start() { 
            this.clear(); 
            this.confirmed = false;
            this.tm = setTimeout(() => this.fail(), 15000); 
        }

        fail() {
            if (this.confirmed) return;
            const isYT = currentUrl && (currentUrl.includes('youtube.com') || currentUrl.includes('youtube-nocookie.com'));
            if (type === 'video' || isYT) return; 
            
            if (window.Settings && window.Settings.get('autoSwitch') === false) {
                 setPlayerStatus('Source stalled', 'error');
                 setLoading(true, 'This route stalled. Use Reload to try again.', 'Source issue');
                 window.Notify?.error('Error', 'Source failed to load.');
                 return;
            }
            if (type === 'game') return;

            if (relayToggle && !relayToggle.classList.contains('active') && !this.triedRelay && !relayUserDisabled()) {
                 setPlayerStatus('Trying alternate route', 'loading');
                 setLoading(true, 'The first route stalled, so Phantom is trying relay mode.', 'Trying relay');
                 window.Notify?.info('Relay', 'Trying relay mode... (Disable in settings)');
                 this.triedRelay = true;
                 relayToggle.classList.add('active');
                 setRelayPreference(true);
                 renderSourceHealth();
                 loadProvider(PROVIDERS[curProvIdx].id, true);
                 return;
            }

            if (++this.retry >= PROVIDERS.length) {
                markProvider(PROVIDERS[curProvIdx]?.id, 'failed');
                setPlayerStatus('All sources failed', 'error');
                setLoading(true, 'Every source stalled. Use Reload to try again.', 'Source issue');
                window.Notify?.error('Failed', 'All providers exhausted. (Disable in settings)');
                this.retry = 0;
                return;
            }

            const nextName = PROVIDERS[(curProvIdx + 1) % PROVIDERS.length].name;
            markProvider(PROVIDERS[curProvIdx]?.id, 'failed');
            setPlayerStatus(`Trying ${nextName}`, 'loading');
            setLoading(true, `Trying ${nextName}, a backup playback source.`, 'Trying source');
            window.Notify?.info('Switching', `Trying ${nextName}... (Disable in settings)`);
            this.triedRelay = false;
            this.next();
        }

        next() {
            curProvIdx = (curProvIdx + 1) % PROVIDERS.length;
            const s = document.getElementById('provider-select');
            if (s) s.value = PROVIDERS[curProvIdx].id;
            loadProvider(PROVIDERS[curProvIdx].id, true);
        }

        toggleRelay() {
            if (relayToggle) {
                relayToggle.classList.toggle('active');
                renderSourceHealth();
                source === 'twitch' ? loadTwitch(id) : (type === 'game' ? loadGame(currentUrl, true) : loadProvider(PROVIDERS[curProvIdx].id, true)); 
            } 
        }
    }
    const switcher = new SmartSwitcher();

    function init() {
        document.body.classList.add(`player-type-${type || 'media'}`);
        titleEl.textContent = title || (type === 'game' ? 'Game' : 'Movie');
        const applyBrandName = () => {
            const name = window.SITE_CONFIG?.fullName || window.SITE_CONFIG?.name || 'Phantom';
            const label = titleEl.textContent || title || 'Player';
            document.title = type === 'game' ? label : `${label} — ${name}`;
            return name;
        };
        applyBrandName();
        window.addEventListener('settings-changed', applyBrandName);
        let lastGameErr = '', lastGameErrAt = 0;
        window.addEventListener('message', (e) => {
            try {
                if (!e.data || e.data.type !== 'phantom-game-error' || e.source !== frame.contentWindow) return;
                if (/^script error\.?\s*(@|$)/i.test(String(e.data.message || ''))) return;
                const now = Date.now();
                if (e.data.message === lastGameErr && now - lastGameErrAt < 3000) return;
                lastGameErr = e.data.message; lastGameErrAt = now;
                if (!loadingEl?.classList.contains('active')) showNotice(`Game error: ${e.data.message}`);
            } catch {}
        });
        window.addEventListener('message', (e) => {
            if (e.origin === window.location.origin && (e.data?.type === 'settings-update' || e.data === 'updateCloak')) applyBrandName();
        });
        setupBackLink();
        cleanPlayerUrl();
        const crumbTitle = document.getElementById('player-crumb-title');
        if (crumbTitle) crumbTitle.textContent = titleEl.textContent;
        if (loadingTitleEl) loadingTitleEl.textContent = titleEl.textContent;
        if (metaEl) {
            // Season/episode live here so they stay out of stored titles.
            const meta = source === 'twitch' ? 'Live' : type === 'tv' ? `S${season} · E${episode}` : ({ movie: 'Movie', game: 'Game', gnmath: 'Game', video: 'Video' }[type] || '');
            metaEl.textContent = meta;
            metaEl.hidden = !meta;
        }
        setArtwork(imgParam);
        const posterEl = document.getElementById('player-poster');
        const showPoster = !!imgParam && !isGameType;
        if (posterEl) {
            if (showPoster) { posterEl.src = imgParam; posterEl.hidden = false; }
            else posterEl.hidden = true;
        }
        const thumbEl = document.getElementById('player-thumb');
        if (thumbEl && imgParam && isGameType) {
            thumbEl.onerror = () => { thumbEl.hidden = true; };
            thumbEl.src = imgParam;
            thumbEl.hidden = false;
        }
        setupEpisodeNav();
        setupTheater();
        setPlayerStatus('Loading', 'loading');
        setLoading(true, 'Loading source...', 'Loading');
        const proxyMenuItem = document.getElementById('player-proxy-item');
        const supportsProviders = type === 'movie' || type === 'tv';
        const supportsDirectProxy = source === 'twitch';
        if (btnSourcePanel) btnSourcePanel.style.display = supportsProviders ? 'grid' : 'none';
        if (proxyMenuItem) {
            proxyMenuItem.style.display = supportsDirectProxy ? 'grid' : 'none';
            proxyMenuItem.addEventListener('click', (e) => {
                if (relayToggle && e.target !== relayToggle) relayToggle.click();
            });
        }

        if (source === 'twitch') {
            btnChat.style.display = 'grid';
            btnChat.onclick = () => toggleChat();
            const chatTop = document.getElementById('btn-chat-top');
            if (chatTop) {
                chatTop.style.display = 'inline-flex';
                chatTop.onclick = () => toggleChat();
            }

            const chatOpen = prefs[`chat_${mediaKey()}`] !== false;
            chatContainer.style.display = chatOpen ? 'block' : 'none';
            btnChat.classList.toggle('active', chatOpen);
            chatTop?.classList.toggle('active', chatOpen);

            if (relayToggle) {
                relayToggle.classList.add('active');
                const relayParam = params.get('relay');
                if (relayParam === 'false') relayToggle.classList.remove('active');
                if (prefs.relay === false) relayToggle.classList.remove('active');
                relayToggle.onclick = () => {
                    relayToggle.classList.toggle('active');
                    setRelayPreference(relayToggle.classList.contains('active'));
                    switcher.retry = 0;
                    renderSourceHealth();
                    loadTwitch(id);
                };
            }
            loadTwitch(id);
        } else if (type === 'game' || type === 'video' || type === 'gnmath') {
            if (type === 'game' || type === 'gnmath') document.getElementById('btn-download').style.display = 'grid';
            if (urlParam) loadGame(urlParam);
        } else {
            document.getElementById('movie-controls').style.display = 'none';
            const sel = document.getElementById('provider-select');
            PROVIDERS.forEach(p => sel.add(new Option(p.name, p.id)));
            sel.onchange = () => {
                const idx = PROVIDERS.findIndex(p => p.id === sel.value);
                if (idx !== -1) curProvIdx = idx;
                localStorage.setItem(providerPrefKey(), sel.value);
                switcher.retry = 0;
                window.Notify?.info('Source Changed', `Now using ${PROVIDERS[idx].name}`);
                loadProvider(sel.value);
            };
            if (relayToggle) {
                relayToggle.onclick = () => {
                    relayToggle.classList.toggle('active');
                    setRelayPreference(relayToggle.classList.contains('active'));
                    switcher.retry = 0;
                    renderSourceHealth();
                    loadProvider(PROVIDERS[curProvIdx].id);
                };
            }
            const savedProvider = localStorage.getItem(providerPrefKey());
            const userDefaultProvider = savedProvider || window.Settings?.get('defaultProvider');
            const defaultProvider = userDefaultProvider && PROVIDERS.find(p => p.id === userDefaultProvider) ? userDefaultProvider : PROVIDERS[0].id;
            const defaultIdx = PROVIDERS.findIndex(p => p.id === defaultProvider);
            if (defaultIdx !== -1) curProvIdx = defaultIdx;
            if (sel) sel.value = defaultProvider;
            loadProvider(defaultProvider);
        }
        let movieData = {};
        try { movieData = JSON.parse(sessionStorage.getItem('currentMovie') || '{}') || {}; } catch {}
        if (movieData.id && id && String(movieData.id) !== String(id)) movieData = {};
        const developer = params.get('developer') || params.get('author') || movieData.developer || movieData.author || movieData.creator || '';
        const developerEl = document.getElementById('player-developer');
        if (developerEl && developer) {
            developerEl.textContent = `by ${developer}`;
            developerEl.hidden = false;
        }

        descEl.textContent = isGameType ? '' : (movieData.overview || '');
        document.getElementById('player-detail')?.toggleAttribute('hidden', !descEl.textContent.trim());
        if (type === 'game' || type === 'gnmath') gameTracker = createGameTracker();

        // Ambiance stays on; keep the manager's default and never let UI turn it off.
        if (window.Ambiance && !window.Ambiance.enabled) window.Ambiance.toggle();

        if (sourcePanel && btnSourcePanel) {
            btnSourcePanel.onclick = () => {
                const shouldOpen = sourcePanel.hidden;
                setSourcePanelOpen(shouldOpen);
                renderSourceHealth();
            };
            document.getElementById('source-panel-back')?.addEventListener('click', () => {
                setSourcePanelOpen(false);
            });
        }

        [btnLoadingRescue].forEach(btn => {
            if (btn) btn.onclick = () => rescuePlayback();
        });

        document.getElementById('btn-loading-close')?.addEventListener('click', () => {
            setLoading(false);
        });

        frame.addEventListener('load', () => {
            const frameSrc = frame.getAttribute('src') || '';
            if (!currentUrl || currentUrl === 'about:blank' || frameSrc === 'about:blank') return;
            setPlayerStatus('Ready', 'ready');
            hideLoadingSoon(550);
            if (type !== 'movie' && type !== 'tv') switcher.clear();
        });

        videoFrame?.addEventListener('loadeddata', () => {
            setPlayerStatus('Ready', 'ready');
            setLoading(false, 'Ready', 'Ready');
            switcher.clear();
        });

        renderSourceHealth();
        setupRails();
        initCinemaControls();
    }

    // Counts only active play (loaded, visible, focused) in ms flushed as whole seconds; a same-k reload isn't a new play.
    function createGameTracker() {
        const stats = window.GameStats;
        const key = urlParam || title || '';
        const game = { name: title || titleEl?.textContent, url: urlParam, img: imgParam, developer: params.get('developer') || params.get('author') || '' };
        const historyOn = () => stats?.historyOn() ?? true;

        const statsEl = document.getElementById('player-stats');
        const statEls = { session: 'stat-session', total: 'stat-total', opens: 'stat-opens', last: 'stat-last' };
        Object.keys(statEls).forEach((k) => { statEls[k] = document.getElementById(statEls[k]); });

        const navKey = `phantom_game_nav_${params.get('k') || key}`;
        let previousLastPlayed = 0;
        let navSeen = null;
        try { navSeen = sessionStorage.getItem(navKey); } catch {}
        if (navSeen !== null) {
            previousLastPlayed = Number(navSeen) || 0;
        } else {
            try { previousLastPlayed = stats?.get(key)?.lastPlayed || 0; } catch {}
            try { stats?.recordOpen(game); } catch {}
            try { sessionStorage.setItem(navKey, String(previousLastPlayed)); } catch {}
        }

        let ready = !loadingEl?.classList.contains('active');
        let sessionMs = 0, pendingMs = 0, lastTick = performance.now(), wasActive = false;
        let stored = null;
        const readStored = () => { try { stored = stats?.get(key) || null; } catch { stored = null; } };
        readStored();

        const isActive = () => ready && document.visibilityState === 'visible' && document.hasFocus();
        const clock = (ms) => {
            const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
            return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
        };

        const render = () => {
            if (statEls.session) statEls.session.textContent = clock(sessionMs);
            const showStats = historyOn() && !!stats && !!stored;
            if (statsEl) statsEl.hidden = !showStats;
            if (!showStats) return;
            statEls.total.textContent = stats.formatPlaytime((stored.playSec || 0) + pendingMs / 1000);
            statEls.opens.textContent = String(stored.opens || 1);
            statEls.last.textContent = previousLastPlayed ? stats.timeAgo(previousLastPlayed) : 'First time';
        };

        const tick = () => {
            const now = performance.now();
            if (wasActive) {
                const delta = Math.min(now - lastTick, 5000);
                sessionMs += delta;
                pendingMs += delta;
            }
            lastTick = now;
            wasActive = isActive();
            render();
        };

        const flush = () => {
            tick();
            const secs = Math.floor(pendingMs / 1000);
            if (secs <= 0) return;
            pendingMs -= secs * 1000;
            try { stats?.addPlaySeconds(key, secs); } catch {}
            readStored();
            render();
        };

        setInterval(tick, 1000);
        setInterval(flush, 15000);
        document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? flush() : tick()));
        window.addEventListener('focus', tick);
        window.addEventListener('blur', tick);
        window.addEventListener('pagehide', flush);
        window.addEventListener('beforeunload', flush);
        window.addEventListener('storage', (e) => { if (e.key === 'phantom_game_stats_v1') { readStored(); render(); } });
        render();

        return {
            setReady(value) {
                if (ready === !!value) return;
                tick();
                ready = !!value;
                wasActive = isActive();
                render();
            }
        };
    }

    function setupBackLink() {
        const backLink = document.querySelector('.player-back');
        if (!backLink) return;
        const dest = source === 'twitch' ? ['watch.html', 'Twitch']
            : (type === 'video' && /(?:youtube\.com|youtube-nocookie\.com|youtu\.be)/i.test(urlParam || '')) ? ['watch.html', 'YouTube']
            : isGameType ? ['games.html', 'Games']
            : (type === 'movie' || type === 'tv') ? ['movies.html', 'Movies']
            : ['../index2.html', 'Home'];
        backLink.setAttribute('href', dest[0]);
        backLink.setAttribute('aria-label', `Back to ${dest[1]}`);
        const label = document.getElementById('player-back-label');
        if (label) label.textContent = dest[1];
        backLink.addEventListener('click', (e) => {
            try {
                const ref = document.referrer ? new URL(document.referrer) : null;
                if (ref && ref.origin === window.location.origin && !ref.pathname.endsWith('player.html') && window.history.length > 1) {
                    e.preventDefault();
                    window.history.back();
                }
            } catch {}
        });
    }

    function setupEpisodeNav() {
        const nav = document.getElementById('player-ep-nav');
        if (!nav || type !== 'tv' || !id) return;
        nav.hidden = false;
        const ep = Math.max(1, parseInt(episode, 10) || 1);
        const go = (next) => {
            try {
                const u = new URL(window.location.href);
                u.searchParams.set('season', season);
                u.searchParams.set('episode', String(next));
                window.location.href = u.href;
            } catch {}
        };
        const prev = document.getElementById('btn-prev-ep'), next = document.getElementById('btn-next-ep');
        if (prev) {
            prev.disabled = ep <= 1;
            prev.onclick = () => go(ep - 1);
        }
        if (next) {
            next.title = `Episode ${ep + 1}`;
            next.onclick = () => go(ep + 1);
        }
    }

    function setTheater(on) {
        document.body.classList.toggle('theater-mode', on);
        document.getElementById('btn-theater')?.setAttribute('aria-pressed', String(on));
    }

    function setupTheater() {
        setTheater(prefs.theater === true);
        document.getElementById('btn-theater')?.addEventListener('click', () => {
            prefs.theater = !document.body.classList.contains('theater-mode');
            savePrefs();
            setTheater(prefs.theater);
            if (prefs.theater) frameWrapper?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        });
    }

    function playerCard({ href, title: cardTitle, img, fallbackImg, placeholderIcon = 'fa-solid fa-gamepad', sub, progress, onOpen }) {
        const card = document.createElement('a');
        card.className = 'player-card';
        card.href = href;
        const thumb = document.createElement('span');
        thumb.className = 'player-card-thumb';
        const showPlaceholder = () => {
            const gradients = [['#f43f5e', '#e11d48'], ['#3b82f6', '#2563eb'], ['#10b981', '#059669'], ['#8b5cf6', '#7c3aed'], ['#f59e0b', '#d97706'], ['#ec4899', '#db2777'], ['#6366f1', '#4f46e5'], ['#14b8a6', '#0d9488']];
            const [c1, c2] = gradients[String(cardTitle || 'x').length % gradients.length];
            const ph = document.createElement('span');
            ph.className = 'player-card-placeholder';
            ph.style.background = `linear-gradient(135deg,${c1},${c2})`;
            const icon = document.createElement('i');
            icon.className = placeholderIcon;
            icon.setAttribute('aria-hidden', 'true');
            ph.appendChild(icon);
            const bar = thumb.querySelector('.player-card-progress');
            thumb.replaceChildren(ph);
            if (bar) thumb.appendChild(bar);
        };
        if (img) {
            const im = document.createElement('img');
            im.src = img;
            im.alt = '';
            im.loading = 'lazy';
            im.decoding = 'async';
            im.onerror = () => {
                if (fallbackImg && !im.dataset.fallbackTried) {
                    im.dataset.fallbackTried = '1';
                    im.src = fallbackImg;
                } else showPlaceholder();
            };
            thumb.appendChild(im);
        } else if (fallbackImg) {
            const im = document.createElement('img');
            im.src = fallbackImg;
            im.alt = '';
            im.loading = 'lazy';
            im.decoding = 'async';
            im.onerror = showPlaceholder;
            thumb.appendChild(im);
        } else showPlaceholder();
        const pct = Number(progress?.percentage) || 0;
        if (pct > 0) {
            const bar = document.createElement('span');
            bar.className = 'player-card-progress';
            const fill = document.createElement('i');
            fill.style.width = `${Math.min(100, pct)}%`;
            bar.appendChild(fill);
            thumb.appendChild(bar);
        }
        const t = document.createElement('span');
        t.className = 'player-card-title';
        t.textContent = cardTitle || 'Untitled';
        card.append(thumb, t);
        if (sub) {
            const s = document.createElement('span');
            s.className = 'player-card-sub';
            s.textContent = sub;
            card.appendChild(s);
        }
        if (onOpen) card.addEventListener('click', onOpen);
        return card;
    }

    function enhanceRail(track) {
        if (!track || track.dataset.controlsBound) return;
        track.dataset.controlsBound = 'true';

        let pointerDown = false;
        let wheelRaf = 0;
        const cancelWheel = () => {
            cancelAnimationFrame(wheelRaf);
            wheelRaf = 0;
            track._wheelTarget = null;
            track._wheelAnimating = false;
        };

        const update = () => {
            if (pointerDown) return;
            const max = track.scrollWidth - track.clientWidth;
            if (max > 4 && max - track.scrollLeft < track.clientWidth * 1.5) track._loadMore?.();
        };
        track._railUpdate = update;
        const stepWheel = () => {
            const target = track._wheelTarget;
            if (target == null) {
                track._wheelAnimating = false;
                wheelRaf = 0;
                return;
            }
            const diff = target - track.scrollLeft;
            if (Math.abs(diff) < 0.6) {
                track.scrollLeft = target;
                track._wheelTarget = null;
                track._wheelAnimating = false;
                wheelRaf = 0;
                update();
                return;
            }
            track.scrollLeft += diff * 0.16;
            wheelRaf = requestAnimationFrame(stepWheel);
        };

        // Wheel scrolls the rail sideways only while it can move; at either end the page scrolls.
        track.addEventListener('wheel', (event) => {
            if (event.ctrlKey || event.metaKey) return;
            if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
            let delta = event.deltaY;
            if (event.deltaMode === 1) delta *= 16;
            else if (event.deltaMode === 2) delta *= track.clientWidth;
            if (!delta) return;

            const max = track.scrollWidth - track.clientWidth;
            if (max <= 4) return;
            const start = track._wheelTarget ?? track.scrollLeft;
            if ((delta > 0 && start >= max - 2) || (delta < 0 && start <= 2)) return;
            const target = Math.max(0, Math.min(max, start + delta));
            if (Math.abs(target - start) < 1) return;

            event.preventDefault();
            track._wheelTarget = target;
            if (!track._wheelAnimating) {
                track._wheelAnimating = true;
                wheelRaf = requestAnimationFrame(stepWheel);
            }
        }, { passive: false });

        track.addEventListener('pointerdown', () => {
            pointerDown = true;
            cancelWheel();
        });
        const endPointer = () => {
            if (!pointerDown) return;
            pointerDown = false;
            update();
        };
        window.addEventListener('pointerup', endPointer);
        window.addEventListener('pointercancel', endPointer);

        track.addEventListener('scroll', () => {
            if (!track._wheelAnimating) track._wheelTarget = null;
            update();
        }, { passive: true });
        window.addEventListener('resize', update);
        requestAnimationFrame(update);
    }

    function renderRail(sectionId, trackId, titleId, linkId, titleText, linkHref, linkText, cards, games, showLink = false) {
        const section = document.getElementById(sectionId), track = document.getElementById(trackId);
        if (!section || !track || !cards.length) return false;
        document.getElementById(titleId).textContent = titleText;
        const link = linkId ? document.getElementById(linkId) : null;
        if (link) {
            link.hidden = !showLink;
            if (showLink) {
                link.href = linkHref;
                link.textContent = linkText;
            }
        }
        track.classList.toggle('is-games', !!games);
        track.replaceChildren(...cards);
        section.hidden = false;
        enhanceRail(track);
        track._railUpdate?.();
        return true;
    }

    function browseAllCard() {
        const card = document.createElement('a');
        card.className = 'player-card player-card-end';
        card.href = 'movies.html';
        const thumb = document.createElement('span');
        thumb.className = 'player-card-thumb';
        const icon = document.createElement('i');
        icon.className = 'fa-solid fa-arrow-right';
        icon.setAttribute('aria-hidden', 'true');
        thumb.appendChild(icon);
        const titleEl = document.createElement('span');
        titleEl.className = 'player-card-title';
        titleEl.textContent = 'Browse all';
        const sub = document.createElement('span');
        sub.className = 'player-card-sub';
        sub.textContent = 'Open Movies page';
        card.append(thumb, titleEl, sub);
        return card;
    }

    function setupRails() {
        const historyOn = () => window.GameStats?.historyOn() ?? true;

        if (isGameType && type !== 'video') {
            if (historyOn()) {
                const cards = (window.GameStats?.recent() || [])
                    .filter((g) => g.url && g.url !== urlParam && g.name !== title)
                    .slice(0, 12)
                    .map((g) => playerCard({
                        href: `player.html?type=game&title=${encodeURIComponent(g.name || '')}&url=${encodeURIComponent(g.url)}${g.img ? `&img=${encodeURIComponent(g.img)}` : ''}${g.developer ? `&developer=${encodeURIComponent(g.developer)}` : ''}`,
                        title: g.name,
                        img: g.img,
                        fallbackImg: g.coverFallback || '',
                        sub: (g.timestamp && window.GameStats?.timeAgo(g.timestamp)) || g.developer || ''
                    }));
                renderRail('rail-recent', 'rail-recent-track', 'rail-recent-title', 'rail-recent-link', 'Jump back in', 'games.html', 'All games', cards, true);
            }
            loadDiscoverGames();
        } else if (type === 'movie' || type === 'tv') {
            if (historyOn() && window.ContinueWatching) {
                const cards = window.ContinueWatching.read()
                    .filter((item) => ['movie', 'tv'].includes(item.type) && item.url)
                    .filter((item) => {
                        try { return new URL(item.url, window.location.href).searchParams.get('id') !== String(id); } catch { return true; }
                    })
                    .slice(0, 12)
                    .map((item) => {
                        const pct = Number(item.progress?.percentage) || 0;
                        const sub = item.type === 'tv' && (item.season || item.episode) ? `S${item.season || 1} · E${item.episode || 1}` : (pct ? `${pct}% watched` : 'Resume');
                        return playerCard({ href: item.url, title: item.title, img: item.poster, sub, progress: item.progress });
                    });
                renderRail('rail-recent', 'rail-recent-track', 'rail-recent-title', null, 'Continue watching', '', '', cards, false);
            }
            loadSimilarMedia();
            loadDiscoverMedia();
        }
    }

    async function loadDiscoverGames() {
        if (!window.Gloader?.load) return;
        try {
            const all = await window.Gloader.load('multi');
            if (!Array.isArray(all) || !all.length) return;
            const pool = all.filter((g) => g && g.url && g.url !== urlParam && g.name !== title && g.type !== 'ugs' && !g.url.includes('UGS-Files'));
            if (!pool.length) return;
            const seed = [...String(title || '')].reduce((a, c) => a + c.charCodeAt(0), 0);
            const offset = pool.length > 12 ? seed % (pool.length - 12) : 0;
            const cards = pool.slice(offset, offset + 12).map((g) => playerCard({
                href: `player.html?type=game&title=${encodeURIComponent(g.name || '')}&url=${encodeURIComponent(g.url)}${g.img ? `&img=${encodeURIComponent(g.img)}` : ''}${g.developer ? `&developer=${encodeURIComponent(g.developer)}` : ''}`,
                title: g.name,
                img: g.img,
                fallbackImg: g.coverFallback || '',
                sub: g.developer || ''
            }));
            renderRail('rail-discover', 'rail-discover-track', 'rail-discover-title', 'rail-discover-link', 'More games', 'games.html', 'All games', cards, true, true);
        } catch {}
    }

    const TMDB_KEY = '2713804610e1e236b1cf44bfac3a7776';

    async function fetchTmdb(path) {
        const res = await fetch(`https://api.themoviedb.org/3${path}${path.includes('?') ? '&' : '?'}api_key=${TMDB_KEY}`);
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
    }

    function mediaRailCard(m, mediaType = type) {
        const name = m.title || m.name || 'Untitled';
        const p = new URLSearchParams({ type: mediaType, id: m.id, title: name });
        const poster = m.poster_path ? `https://image.tmdb.org/t/p/w342${m.poster_path}` : '';
        if (poster) p.set('img', poster);
        const year = (m.release_date || m.first_air_date || '').slice(0, 4);
        const rating = m.vote_average ? `★ ${m.vote_average.toFixed(1)}` : '';
        return playerCard({
            href: `player.html?${p.toString()}`,
            title: name,
            img: poster,
            placeholderIcon: 'fa-solid fa-film',
            sub: [year, rating].filter(Boolean).join(' · '),
            onOpen: () => { try { sessionStorage.setItem('currentMovie', JSON.stringify({ ...m, media_type: mediaType })); } catch {} }
        });
    }

    async function loadSimilarMedia() {
        if (!id) return;
        try {
            const data = await fetchTmdb(`/${type}/${encodeURIComponent(id)}/recommendations?page=1`);
            const cards = (data.results || [])
                .filter((m) => String(m.id) !== String(id))
                .slice(0, 12)
                .map((m) => mediaRailCard(m));
            renderRail('rail-similar', 'rail-similar-track', 'rail-similar-title', null, 'More like this', '', '', cards, false);
        } catch {}
    }

    async function loadDiscoverMedia() {
        const track = document.getElementById('rail-discover-track');
        if (!track) return;
        const maxPages = 3;
        const seen = new Set([String(id)]);
        let page = 1, totalPages = 1, loading = false, done = false;

        const finish = () => {
            done = true;
            if (!track.querySelector('.player-card-end')) track.appendChild(browseAllCard());
            track._railUpdate?.();
        };

        const loadNextPage = async () => {
            if (loading || done) return;
            if (page > Math.min(totalPages, maxPages)) { finish(); return; }
            loading = true;
            try {
                const data = await fetchTmdb(`/${type}/popular?page=${page}`);
                totalPages = Number(data.total_pages) || page;
                const cards = [];
                for (const m of data.results || []) {
                    const key = String(m.id);
                    if (seen.has(key)) continue;
                    seen.add(key);
                    cards.push(mediaRailCard(m));
                }
                if (page === 1) {
                    const rendered = renderRail('rail-discover', 'rail-discover-track', 'rail-discover-title', 'rail-discover-link', type === 'tv' ? 'Popular shows' : 'Popular movies', 'movies.html', 'All movies & shows', cards, false, true);
                    if (!rendered) { done = true; return; }
                    track._loadMore = loadNextPage;
                } else if (cards.length) {
                    track.append(...cards);
                }
                page++;
                track._railUpdate?.();
                if (page > Math.min(totalPages, maxPages)) finish();
            } catch {
                done = true;
            } finally {
                loading = false;
            }
        };

        track._loadMore = loadNextPage;
        await loadNextPage();
    }

    function setMenuOpen(open) {
        if (!playerMenu || !btnPlayerMenu) return;
        playerMenu.hidden = !open;
        btnPlayerMenu.setAttribute('aria-expanded', String(open));
        btnPlayerMenu.classList.toggle('active', open);
        if (open) placeMenu();
        else setSourcePanelOpen(false);
    }

    // The bar sits near the fold, so open upward when there is no room below.
    function placeMenu() {
        if (!playerMenu || playerMenu.hidden || !btnPlayerMenu) return;
        playerMenu.classList.remove('opens-up');
        const btnRect = btnPlayerMenu.getBoundingClientRect();
        const menuHeight = playerMenu.offsetHeight;
        const spaceBelow = window.innerHeight - btnRect.bottom;
        if (spaceBelow < menuHeight + 16 && btnRect.top > spaceBelow) playerMenu.classList.add('opens-up');
    }
    window.addEventListener('resize', placeMenu);
    window.addEventListener('scroll', placeMenu, { passive: true });

    function setSourcePanelOpen(open) {
        if (!sourcePanel) return;
        sourcePanel.hidden = !open;
        if (playerMenuMain) playerMenuMain.hidden = open;
        btnPlayerMenu?.classList.toggle('active', open);
        placeMenu();
    }

    function initCinemaControls() {
        btnPlayerMenu?.addEventListener('click', (event) => {
            event.stopPropagation();
            setMenuOpen(playerMenu?.hidden !== false);
        });
        document.addEventListener('click', (event) => {
            if (playerBar && !playerBar.contains(event.target)) setMenuOpen(false);
        });
        window.addEventListener('blur', () => setMenuOpen(false));
        playerMenu?.addEventListener('click', (event) => {
            const item = event.target.closest('button.player-menu-item');
            if (item && item.id !== 'btn-source-panel') setMenuOpen(false);
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                setMenuOpen(false);
                setSourcePanelOpen(false);
            }
        });
    }

    function rescuePlayback() {
        [btnLoadingRescue, document.getElementById('btn-reload')].forEach(btn => btn?.classList.add('is-working'));
        setPlayerStatus('Reloading', 'loading');
        setLoading(true, 'Refreshing source...', 'Retrying');
        window.Notify?.info('Reloading', 'Refreshing source...');
        switcher.retry = 0;

        setTimeout(() => {
            [btnLoadingRescue, document.getElementById('btn-reload')].forEach(btn => btn?.classList.remove('is-working'));
        }, 1200);

        if (source === 'twitch') {
            if (relayToggle && !relayToggle.classList.contains('active') && !relayUserDisabled()) {
                relayToggle.classList.add('active');
                setRelayPreference(true);
            }
            renderSourceHealth();
            loadTwitch(id);
            return;
        }

        if (type === 'game' || type === 'video' || type === 'gnmath') {
            const target = currentUrl || urlParam;
            if (target && target.includes('Games-lib') && !gameRelayTried && !relayGameFrame) {
                gameRelayTried = true;
                setLoading(true, 'Trying the relay proxy for this game...', 'Trying relay');
                loadRelayedFrame(target, frame, 'game').catch(() => loadGame(target));
                return;
            }
            loadGame(target);
            return;
        }

        if (relayToggle && !relayToggle.classList.contains('active') && !relayUserDisabled()) {
            relayToggle.classList.add('active');
            setRelayPreference(true);
            renderSourceHealth();
            loadProvider(PROVIDERS[curProvIdx].id);
            return;
        }

        markProvider(PROVIDERS[curProvIdx]?.id, 'failed');
        switcher.next();
    }

    const videoFrame = document.getElementById('video-frame');
    let hlsPlayer = null;
    let ytPlayer = null;
    let ytInterval = null;
    let videoProgressInterval = null;

    function teardownPlaybackBranches() {
        // Tear down video/HLS/YouTube state first so a stale player can't keep playing audio.
        try { if (hlsPlayer) { hlsPlayer.destroy(); } } catch (e) {}
        hlsPlayer = null;
        try { if (ytInterval) { clearInterval(ytInterval); } } catch (e) {}
        ytInterval = null;
        try { if (ytPlayer && typeof ytPlayer.stopVideo === 'function') { ytPlayer.stopVideo(); } } catch (e) {}
        try { if (ytPlayer && typeof ytPlayer.destroy === 'function') { ytPlayer.destroy(); } } catch (e) {}
        ytPlayer = null;
        clearVideoProgressTimer();
        if (videoFrame) {
            try { videoFrame.pause(); } catch (e) {}
            try { videoFrame.removeAttribute('src'); } catch (e) {}
            try { videoFrame.load(); } catch (e) {}
            videoFrame.style.display = 'none';
        }
    }

     if (window.YouTubeHelper && window.YouTubeHelper.ensureApi) {
        window.YouTubeHelper.ensureApi();
    } else {
        const tag = document.createElement('script');
        tag.src = "https://www.youtube.com/iframe_api";
        const firstScriptTag = document.getElementsByTagName('script')[0];
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
    }

    const oldYTReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
        if (oldYTReady) oldYTReady();
        console.log('Player YouTube API Ready');
    };

    function getProgressKey() {
        let k = (type === 'game' || type === 'video') ? urlParam : id;
        if (type === 'tv' && season && episode) k = `${id}_s${season}_e${episode}`;
        return k;
    }

    function getSavedProgress() {
        const key = getProgressKey();
        if (key) {
            try {
                const data = localStorage.getItem(`progress_${key}`);
                return data ? JSON.parse(data) : null;
            } catch (e) {
                return null;
            }
        }
        return null;
    }

    function saveProgress(cur, dur) {
        if (!dur || dur <= 0 || cur <= 5) return;
        const key = getProgressKey();
        if (!key) return;

        localStorage.setItem(`progress_${key}`, JSON.stringify({ currentTime: cur, duration: dur }));

        window.ContinueWatching?.upsert({
            id: String(key),
            title: titleEl?.textContent || title || 'Video',
            poster: imgParam || '',
            url: getShareableUrl(),
            type: type || 'video',
            season: type === 'tv' ? Number(season) || undefined : undefined,
            episode: type === 'tv' ? Number(episode) || undefined : undefined,
            progress: { percentage: Math.floor((cur / dur) * 100) }
        });
    }

    function clearVideoProgressTimer() {
        if (videoProgressInterval) {
            clearInterval(videoProgressInterval);
            videoProgressInterval = null;
        }
    }

    function startVideoProgressTimer() {
        clearVideoProgressTimer();
        videoProgressInterval = setInterval(() => {
            saveProgress(videoFrame.currentTime, videoFrame.duration);
        }, 2000);
    }

    function stripRelayPrefix(url) {
        if (!url) return url;
        const markers = ['discover/embed.html#', 'browse/embed.html#'];
        for (const marker of markers) {
            const idx = url.indexOf(marker);
            if (idx !== -1) {
                const rawUrl = url.slice(idx + marker.length);
                try {
                    return decodeURIComponent(rawUrl);
                } catch (e) {
                    return rawUrl;
                }
            }
        }
        return url;
    }

    function isDirectVideoUrl(url) {
        try {
            const path = new URL(url, window.location.href).pathname.toLowerCase();
            return /\.(mp4|webm|ogg|ogv|mov)$/i.test(path);
        } catch (e) {
            return /\.(mp4|webm|ogg|ogv|mov)(?:$|\?)/i.test(url);
        }
    }

    async function ensureHLS() {
        if (window.Hls) return true;
        return new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.7/hls.min.js';
            s.onload = () => resolve(true);
            s.onerror = () => resolve(false);
            document.head.appendChild(s);
        });
    }

    async function loadGame(url, silent = false) {
        if (!url) {
            setPlayerStatus('Missing URL', 'error');
            setLoading(true, 'This item does not have a playable URL yet.', 'Missing source');
            window.Notify?.error('Player', 'Missing playback URL.');
            return;
        }
        currentUrl = url;
        currentGameHtml = '';
        if (!silent) { switcher.retry = 0; gameRelayTried = false; }
        switcher.start();
        setPlayerStatus('Loading', 'loading');
        setSourceSummary(source === 'twitch' ? 'Twitch' : (type === 'video' ? 'Video' : 'Game file'));
        setLoading(true, type === 'game' || type === 'gnmath' ? 'Loading game...' : 'Loading video...', 'Loading');

        const gameImg = imgParam;
        if (gameImg) window.Ambiance?.setSource(gameImg);
        setArtwork(gameImg);

        clearRelaySlot('game');
        frame.removeAttribute('srcdoc');
        // Twitch direct iframe and YouTube need storage access; srcdoc games stay opaque.
        if (source === 'twitch') applyMovieSandbox(frame);
        else applyGameSandbox(frame);
        frame.style.display = 'block';
        frame.width = "100%";
        frame.height = "100%";
        teardownPlaybackBranches();
        frame.style.display = 'block';

        const saved = getSavedProgress();
        const startOffset = saved ? saved.currentTime : 0;

        const isHLS = url.includes('.m3u8') || url.includes('twitch.leelive2021.workers.dev');
        const isDirectVideo = isDirectVideoUrl(url);
        const isGNMath = type === 'gnmath';

        if (isHLS || isDirectVideo) {
            frame.style.display = 'none';
            videoFrame.style.display = 'block';

            const initVideo = () => {
                if (startOffset > 0) videoFrame.currentTime = startOffset;
                // Try autoplay with sound, fall back to muted when blocked.
                try {
                    const playPromise = videoFrame.play();
                    if (playPromise && typeof playPromise.catch === 'function') {
                        playPromise.catch(() => {
                            try { videoFrame.muted = true; } catch (e) {}
                            try { videoFrame.play()?.catch?.(() => {}); } catch (e) {}
                        });
                    }
                } catch (e) {
                    try { videoFrame.muted = true; videoFrame.play(); } catch (err) {}
                }
                setPlayerStatus('Ready', 'ready');
                setLoading(false, 'Ready', 'Ready');
                startVideoProgressTimer();
            };

            if (isDirectVideo) {
                videoFrame.src = url;
                videoFrame.addEventListener('loadedmetadata', initVideo, { once: true });
            } else {
                const hlsReady = await ensureHLS();
                if (hlsReady && Hls.isSupported()) {
                    hlsPlayer = new Hls();
                    hlsPlayer.loadSource(url);
                    hlsPlayer.attachMedia(videoFrame);
                    hlsPlayer.on(Hls.Events.MANIFEST_PARSED, initVideo);
                } else if (videoFrame.canPlayType('application/vnd.apple.mpegurl')) {
                    videoFrame.src = url;
                    videoFrame.addEventListener('loadedmetadata', initVideo, { once: true });
                }
            }

            videoFrame.onpause = () => saveProgress(videoFrame.currentTime, videoFrame.duration);
            videoFrame.onended = clearVideoProgressTimer;
            window.Ambiance?.setSource(videoFrame);
        } else {
            let finalUrl = url;
            const isYT = url.includes('youtube.com') || url.includes('youtube-nocookie.com');

            if (isYT) {
                const separator = finalUrl.includes('?') ? '&' : '?';
                finalUrl += `${separator}enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`;
            }

            if (startOffset > 0 && !finalUrl.includes('twitch.tv')) {
                const separator = finalUrl.includes('?') ? '&' : '?';
                const param = isYT ? 'start' : 't';
                finalUrl = `${finalUrl}${separator}${param}=${Math.floor(startOffset)}`;
            }

            frame.style.display = 'block';

            if (url.includes('discover/embed.html')) {
                frame.src = finalUrl;
                return;
            }

            if (isYT || finalUrl.includes('youtube.com') || finalUrl.includes('youtube-nocookie.com') || finalUrl.includes('youtu.be')) {
                applyMovieSandbox(frame);
                frame.src = finalUrl;
                frame.onload = () => {
                    if (window.YT && YT.Player) {
                        ytPlayer = new YT.Player(frame, {
                            events: {
                                'onStateChange': (event) => {
                                    if (event.data === YT.PlayerState.PLAYING) {
                                        if (!ytInterval) {
                                            ytInterval = setInterval(() => {
                                                if (ytPlayer && ytPlayer.getCurrentTime) {
                                                    const cur = ytPlayer.getCurrentTime();
                                                    const dur = ytPlayer.getDuration();
                                                    if (dur > 0) saveProgress(cur, dur);
                                                }
                                            }, 2000);
                                        }
                                    } else {
                                        clearInterval(ytInterval);
                                        ytInterval = null;
                                    }
                                }
                            }
                        });
                    }
                };
                return;
            }

            if (source === 'twitch' || finalUrl.includes('player.twitch.tv') || finalUrl.includes('twitch.tv/embed/')) {
                applyMovieSandbox(frame);
                frame.src = finalUrl;
                return;
            }

            if (!isAllowlistedGameUrl(finalUrl)) {
                try {
                    await loadRelayedFrame(finalUrl, frame, 'game');
                } catch (relayError) {
                    console.error('Relay game load failed:', relayError);
                    clearRelaySlot('game');
                    setPlayerStatus('Blocked source', 'error');
                    setLoading(true, 'This game source is not allowlisted for direct loading.', 'Source issue');
                }
                return;
            }

            window.Ambiance?.setSource(imgParam);

            let res;
            try {
                res = await fetch(url);
                if (!res.ok) throw new Error();
            } catch {
                const npmUrl = getNpmFallback(url);
                if (npmUrl) {
                    setPlayerStatus('Trying backup CDN', 'loading');
                    setLoading(true, 'Trying backup CDN...', 'Backup source');
                    window.Notify?.info('Switching Source', 'Trying backup CDN...');
                    try {
                        res = await fetch(npmUrl);
                        if (!res.ok) throw new Error();
                        url = npmUrl;
                    } catch {
                        setPlayerStatus('Could not load', 'error');
                        setLoading(true, 'This game did not respond. Try reloading it.', 'Source issue');
                        return;
                    }
                } else {
                    setPlayerStatus('Could not load', 'error');
                    setLoading(true, 'This game did not respond. Try reloading it.', 'Source issue');
                    return;
                }
            }

            try {
                let h = await res.text();

                if (h.includes('404: Not Found') || /^couldn't find the requested file/i.test(h.trimStart()) || h.length < 100) throw new Error('CDN error');

                const head = h.replace(/^\uFEFF/, '').trimStart();
                const startsHtml = /^<(?:!doctype|html|head|body|script|link|meta|div|!--)/i.test(head);
                if (!startsHtml || !/<\/(?:html|body|script|div)>/i.test(h)) throw new Error('Not HTML content');

                // Third-party asset hosts map onto the first-party Games-lib mirror.
                h = h.replaceAll('cdn.jsdelivr.net/gh/genizy/assets@main/', 'cdn.jsdelivr.net/gh/Destroyed12121/Games-lib@main/');
                h = h.replaceAll('cdn.jsdelivr.net/gh/wnasmile/LAMAR@main/', 'cdn.jsdelivr.net/gh/Destroyed12121/Games-lib@main/');
                h = h.replaceAll('rawcdn.githack.com/bubbls/youtube-playables/main/', 'cdn.jsdelivr.net/gh/bubbls/youtube-playables@main/');

                try {
                    const cache = await caches.open('phantom-games-v1');
                    cache.put(url, new Response(h, { headers: { 'Content-Type': 'text/html' } }));
                } catch (e) {}

                const baseUrl = url.substring(0, url.lastIndexOf('/') + 1);
                if (url.includes('Games-lib')) {
                    h = h.replace(/(src|href)=(['"])\/(?!\/)/g, '$1=$2./');
                    h = h.replace(/(url\()(['"]?)\/(?!\/)/g, '$1$2./');
                }

                if (isGNMath) {
                    h = sanitizeGameHTML(h);
                } else {
                    // Non-gnmath allowlisted games keep sanitize hardening; srcdoc stays same-origin game HTML only.
                    h = sanitizeGameHTML(h);
                }

                const baseTag = `<base href="${baseUrl}">`;
                if (!h.includes('<base ')) {
                    if (h.includes('<head>')) h = h.replace('<head>', `<head>${baseTag}`);
                    else if (h.includes('<html>')) h = h.replace('<html>', `<html><head>${baseTag}</head>`);
                    else h = `<head>${baseTag}</head>` + h;
                }

                frame.onload = () => {
                    switcher.clear();
                    setPlayerStatus('Ready', 'ready');
                    hideLoadingSoon(350);
                };
                const ytStub = /ytgame/.test(h) ? YTGAME_STUB : '';
                h = h.replace(/<script[^>]*\bsrc=["'][^"']*ytgame\.js["'][^>]*>\s*<\/script>/gi, '');
                if (/<head[^>]*>/i.test(h)) h = h.replace(/<head[^>]*>/i, (m) => m + ORIGIN_SHIM + ytStub);
                else h = '<head>' + ORIGIN_SHIM + ytStub + '</head>' + h;
                applyGameSandbox(frame);
                frame.removeAttribute('src');
                frame.srcdoc = h;
                currentGameHtml = h;
            } catch (e) {
                try { (await caches.open('phantom-games-v1')).delete(url); } catch {}
                const missing = e && e.message === 'CDN error';
                setPlayerStatus('Could not load', 'error');
                setLoading(true, missing ? 'This game file is missing from the game server.' : 'The game file was invalid. Try reloading it.', 'Source issue');
            }
        }
    }

    function sanitizeGameHTML(raw) {
        let output = raw.replace(/#sidebarad1\s*,\s*\n?#sidebarad2[\s\S]*?\.sidebar-frame\s*\{[\s\S]*?\}/g, '');
        output = output.replace(/<div\s+id=["']sidebarad[12]["'][^>]*>[\s\S]*?<\/div>\s*(<\/div>)?/g, '');
        output = output.replace(/<style>[^<]*#sidebarad[\s\S]*?<\/style>/g, '');

        return output.replace(/<script(\s[^>]*)?>[\s\S]*?<\/script>/gi, (original) => {
            if (/\ssrc\s*=/i.test(original)) return original;

            const content = original.replace(/<script[^>]*>/i, '').replace(/<\/script>/i, '');
            let auditScore = 0;

            const strictFilters = [
                /eval\s*\(\s*(atob|unescape|decodeURI|String\.fromCharCode)\s*\(/i,
                /new\s+Function\s*\(\s*["'`][^"'`]{30,}/,
                /eval\s*\(\s*function\s*\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[rd]\s*\)/, // p.a.c.k.e.r
                /(\[\]|\!\[\])\s*\+\s*(\[\]|\!\[\])\s*\+\s*(\[\]|\!\[\])/, // JSFuck
                /ﾟωﾟ|ﾟΘﾟ|ﾟｰﾟ/, // Aaencode
                /\[['"`](?:\\x[0-9a-f]{2}){3,}['"`]\]/i, // Obfuscated property access
                /\batob\s*\([^)]*\)\s*[,;)]\s*(eval|Function)\b/i
            ];

            for (const filter of strictFilters) {
                if (filter.test(content)) return '';
            }

            const tallyMatches = (pat) => (content.match(pat) || []).length;
            
            auditScore += Math.min(tallyMatches(/_0x[a-f0-9]{3,}/gi) * 3, 30);
            auditScore += Math.min(tallyMatches(/\\x[0-9a-f]{2}/gi) * 2, 20);
            auditScore += Math.min(tallyMatches(/\\u[0-9a-f]{4}/gi) * 2, 20);
            
            if (/String\s*\.\s*fromCharCode\s*\(/.test(content)) auditScore += 15;
            if (/\batob\s*\(/.test(content)) auditScore += 10;
            if (/\bbtoa\s*\(/.test(content)) auditScore += 5;
            if (/\bunescape\s*\(/.test(content)) auditScore += 10;
            if (/\beval\s*\(/.test(content)) auditScore += 15;

            auditScore += tallyMatches(/[^\s,;(){}\[\]"'`]{200,}/g) * 8;
            auditScore += tallyMatches(/[A-Za-z0-9+/=]{60,}/g) * 5;
            auditScore += tallyMatches(/(?:\d+\s*,\s*){10,}\d+/g) * 8;

            const nonAlnum = tallyMatches(/[^a-zA-Z0-9\s]/g);
            if (content.length > 200 && (nonAlnum / content.length) > 0.6) auditScore += 20;

            // Minified game bundles score ~40 on heuristics alone; strict-filter hits above still strip outright.
            return auditScore >= 60 ? '' : original;
        });
    }

    async function loadTwitch(channel) {
        const name = String(channel || '').trim().replace(/^@/, '');
        if (!name) {
            setLoading(true, 'No Twitch channel was provided.', 'Missing source');
            return;
        }
        const useRelay = relayToggle?.classList.contains('active');
        const encodedParent = encodeURIComponent(window.location.hostname || 'localhost');
        const encodedChannel = encodeURIComponent(name);

        // Twitch embeds never go through RelayFrame/Scramjet (/discover/sj/ 404s from /pages/); proxy mode uses the HLS worker.
        clearRelaySlot('chat');
        clearRelaySlot('game');
        if (chatFrame) {
            chatFrame.setAttribute('allow', 'autoplay; clipboard-read; clipboard-write; fullscreen');
            chatFrame.src = `https://www.twitch.tv/embed/${encodedChannel}/chat?parent=${encodedParent}&darkpopout`;
        }

        if (useRelay) {
            loadGame(`https://twitch.leelive2021.workers.dev/?channel=${encodedChannel}`);
            return;
        }

        const streamUrl = `https://player.twitch.tv/?channel=${encodedChannel}&parent=${encodedParent}`;
        currentUrl = streamUrl;
        switcher.start();
        setSourceSummary('Twitch');
        setLoading(true, 'Loading stream...', 'Loading');
        if (imgParam) window.Ambiance?.setSource(imgParam);
        setArtwork(imgParam);
        teardownPlaybackBranches();
        frame.removeAttribute('srcdoc');
        applyMovieSandbox(frame);
        frame.style.display = 'block';
        frame.src = streamUrl;
    }

    function toggleChat() {
        const isVisible = chatContainer.style.display !== 'none';
        chatContainer.style.display = isVisible ? 'none' : 'block';
        btnChat.classList.toggle('active', !isVisible);
        document.getElementById('btn-chat-top')?.classList.toggle('active', !isVisible);
        prefs[`chat_${mediaKey()}`] = !isVisible;
        savePrefs();
    }

    async function loadProvider(pid, silent = false) {
        const p = PROVIDERS.find(x => x.id === pid);
        if (!p) return;
        setSourceSummary(p.name);
        if (!silent) { switcher.retry = 0; switcher.triedRelay = false; }
        markProvider(pid, 'trying');
        setPlayerStatus(p.name, 'loading');
        setLoading(true, `Loading ${p.name}...`, 'Loading source');
        let u = (type === 'movie' ? p.urls.movie : p.urls.tv).replace('{id}', id).replace('{tmdb_id}', id).replace('{season}', season).replace('{episode}', episode);

        const saved = getSavedProgress();
        if (saved && saved.currentTime > 5) {
            const separator = u.includes('?') ? '&' : '?';
            u += `${separator}t=${Math.floor(saved.currentTime)}`;
        }

        const useRelay = relayToggle?.classList.contains('active');

        const reachable = await switcher.precheck(u);
        if (!reachable) {
            markProvider(pid, 'failed');
            setPlayerStatus(`${p.name} unreachable`, 'error');
            window.Notify?.info('Unreachable', `${p.name} URL malformed, skipping...`);
            switcher.triedRelay = false;
            switcher.retry++;
            if (switcher.retry >= PROVIDERS.length) {
                window.Notify?.error('Failed', 'All providers unreachable. (Disable in settings)');
                switcher.retry = 0;
                return;
            }
            switcher.next();
            return;
        }

        switcher.start();
        currentUrl = u;
        teardownPlaybackBranches();
        localStorage.setItem(providerPrefKey(), pid);
        markProvider(pid, 'active');
        setPlayerStatus(p.name, 'loading');
        setLoading(true, `Loading ${p.name}...`, 'Loading source');

        if (useRelay) {
            try {
                // Relayed provider iframes have a real origin; their sandbox stays untouched.
                await loadRelayedFrame(u, frame, 'game', { sandbox: null });
            } catch (err) {
                console.error('Relay provider failed:', err);
                clearRelaySlot('game');
                setPlayerStatus('Relay failed', 'error');
                setLoading(true, 'Relay mode failed. Retrying direct source...', 'Relay issue');
                applyMovieSandbox(frame);
                frame.src = 'about:blank';
                setTimeout(() => { frame.src = u; }, 10);
            }
        } else {
            clearRelaySlot('game');
            applyMovieSandbox(frame);
            frame.src = 'about:blank';
            setTimeout(() => { frame.src = u; }, 10);
        }

        const imgVal = imgParam;
        if (imgVal) window.Ambiance?.setSource(imgVal);
        setArtwork(imgVal);
    }

    document.getElementById('btn-reload').onclick = () => {
        rescuePlayback();
    };
    function syncTheaterState() {
        const fullscreen = document.fullscreenElement === frameWrapper || document.webkitFullscreenElement === frameWrapper;
        const btn = document.getElementById('btn-fullscreen');
        document.body.classList.toggle('is-fullscreen', fullscreen);
        btn?.querySelector('i')?.classList.toggle('fa-compress', fullscreen);
        btn?.querySelector('i')?.classList.toggle('fa-expand', !fullscreen);
        const label = btn?.querySelector('span');
        if (label) label.textContent = fullscreen ? 'Exit' : 'Fullscreen';
    }

    document.getElementById('btn-fullscreen').onclick = () => {
        if (document.fullscreenElement || document.webkitFullscreenElement) {
            if (document.exitFullscreen) document.exitFullscreen();
            else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } else {
            const req = frameWrapper.requestFullscreen?.() || frameWrapper.webkitRequestFullscreen?.();
            if (req && req.catch) req.catch(() => window.Notify?.error('Fullscreen', 'Failed to enter fullscreen'));
        }
    };
    document.addEventListener('fullscreenchange', syncTheaterState);
    document.addEventListener('webkitfullscreenchange', syncTheaterState);
    document.getElementById('btn-newtab').onclick = () => {
        // Game URLs serve as text/plain and can't render by direct navigation.
        if (currentGameHtml) {
            try {
                const win = window.open('about:blank', '_blank');
                if (win) {
                    win.document.write(`<!DOCTYPE html><html><head><title>${document.title}</title><style>*{margin:0;padding:0;height:100%;overflow:hidden}iframe{width:100%;height:100%;border:0}</style></head><body></body></html>`);
                    win.document.close();
                    const ifr = win.document.createElement('iframe');
                    ifr.setAttribute('sandbox', GAME_SANDBOX);
                    win.document.body.appendChild(ifr);
                    ifr.srcdoc = currentGameHtml;
                    return;
                }
            } catch {}
        }
        const openUrl = stripRelayPrefix(currentUrl || getActiveContentFrame().src);
        if (!openUrl) return;
        // Match site cloaking: blob mode uses a blob URL, anything else opens cloaked in about:blank.
        const mode = window.Settings?.get('cloakMode');
        if (window.Cloaking?.tryPopup) {
            window.Cloaking.tryPopup(openUrl);
        } else if (mode === 'blob') {
            const blob = new Blob([`<!DOCTYPE html><html><head><title>${document.title}</title><style>*{margin:0;padding:0;height:100%;overflow:hidden}iframe{width:100%;height:100%;border:0}</style></head><body><iframe src="${openUrl}"></iframe></body></html>`], { type: 'text/html' });
            const blobUrl = URL.createObjectURL(blob);
            window.open(blobUrl, '_blank');
            setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
        } else {
            const win = window.open('about:blank', '_blank');
            try {
                win.document.write(`<!DOCTYPE html><html><head><title>${document.title}</title><style>*{margin:0;padding:0;height:100%;overflow:hidden}iframe{width:100%;height:100%;border:0}</style></head><body><iframe src="${openUrl}"></iframe></body></html>`);
                win.document.close();
            } catch {}
        }
    };
    // Cross-origin hrefs ignore download, so save a same-origin blob (base tag keeps assets on the CDN).
    document.getElementById('btn-download').onclick = async () => {
        const name = `${(titleEl?.textContent || 'phantom-download').replace(/[^\w.-]+/g, '-')}.html`;
        let html = currentGameHtml;
        if (!html) {
            const sourceUrl = stripRelayPrefix(currentUrl || urlParam || '');
            if (!sourceUrl) return;
            try {
                const res = await fetch(sourceUrl);
                if (!res.ok) throw new Error(String(res.status));
                html = await res.text();
                const baseTag = `<base href="${sourceUrl.substring(0, sourceUrl.lastIndexOf('/') + 1)}">`;
                if (!/<base\s/i.test(html)) html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + baseTag) : baseTag + html;
            } catch {
                window.Notify?.error('Download', 'Could not download this game yet. Try again once it has loaded.');
                return;
            }
        }
        const blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
        window.Notify?.success?.('Download', `Saved ${name}`);
    };
    if (type === 'game' || type === 'gnmath') {
        window.addEventListener('keydown', (e) => {
            if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) return;
            if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName) || e.target.isContentEditable) return;
            e.preventDefault();
        }, { passive: false });
    }
    window.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable) return;
        const k = (e.key || '').toLowerCase();
        if (k === 'f') document.getElementById('btn-fullscreen').click();
        if (k === 't') document.getElementById('btn-theater')?.click();
        if (k === 'r') document.getElementById('btn-reload').click();
        if (k === 'c' && btnChat.style.display !== 'none') btnChat.click();
    });

    init();
}
