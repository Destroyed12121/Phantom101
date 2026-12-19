class Footer {
    constructor() {
        this.STORAGE_KEY = 'phantom_settings';
        this.rootPrefix = '';
        this.scriptName = 'components/footer.js';
        this.config = window.SITE_CONFIG || {};
        this.settings = this.getSettings();
        this.chatLoaded = false;
        this.countdownSeconds = 180;
        this.counterDeadline = 0;
        this.countdownInterval = null;
        this.countdownVisible = !('IntersectionObserver' in window);
        this.counterRefreshTs = 0;
        this.counterRefreshInterval = null;

        this.detectPrefix();
        this.init();
    }

    detectPrefix() {
        if (typeof window.PHANTOM_ROOT === 'string') {
            this.rootPrefix = window.PHANTOM_ROOT;
            return;
        }
        if (window.PhantomUtils) {
            this.rootPrefix = window.PhantomUtils.detectRootPrefix(this.scriptName);
            return;
        }
        const scripts = document.getElementsByTagName('script');
        for (let i = 0; i < scripts.length; i++) {
            const src = scripts[i].getAttribute('src');
            if (src && src.includes(this.scriptName)) {
                this.rootPrefix = src.split(this.scriptName)[0];
                break;
            }
        }
    }

    getSettings() {
        if (window.Settings) {
            return window.Settings.getAll();
        }
        let stored = {};
        try { stored = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '{}'); } catch { }
        return { ...(this.config.defaults || {}), ...stored };
    }

    init() {
        if (!document.querySelector('link[href*="styles/components/modals.css"]')) {
            const modalLink = document.createElement('link');
            modalLink.rel = 'stylesheet';
            modalLink.href = `${this.rootPrefix}styles/components/modals.css`;
            document.head.appendChild(modalLink);
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => {
                this.render();
                this.createOfflineBanner();
            });
        } else {
            this.render();
            this.createOfflineBanner();
        }

        this.setupEventListeners();
        if (window.__PHANTOM_COUNTER_ACTIVE && window.__PHANTOM_COUNTER_ACTIVE !== 'footer' && window.__PHANTOM_COUNTER_TIMER) {
            clearInterval(window.__PHANTOM_COUNTER_TIMER);
        }
        window.__PHANTOM_COUNTER_ACTIVE = 'footer';
        window.__SJ_VERIFIED = true;
        this.startCountdown();
        this.updateCounter(true);
        this.startCounterRefreshWatch();
        this.trackTabs();
    }

    render() {
        if (document.getElementById('site-footer')) return;

        const discordUrl = this.getSafeUrl(this.config.discord?.inviteUrl || '#', '#');
        const version = this.escapeHtml(this.config.version || '1.0.0');
        const footer = document.createElement('footer');
        footer.id = 'site-footer';
        footer.innerHTML = `
            <style>
                #site-footer {
                    margin-top: 0px;
                    padding: 20px;
                    border-top: 1px solid var(--border, #1f1f1f);
                    text-align: center;
                    background: transparent;
                }
                #site-footer .footer-links {
                    display: flex;
                    gap: 16px;
                    justify-content: center;
                    margin-bottom: 8px;
                    flex-wrap: wrap;
                }
                #site-footer .footer-link {
                    font-size: 13px;
                    color: var(--text-muted, #71717a);
                    text-decoration: none;
                    transition: color 0.15s;
                    font-family: 'Inter', sans-serif;
                    cursor: pointer;
                }
                #site-footer .footer-link:hover {
                    color: var(--text, #e4e4e7);
                }
                #site-footer .footer-meta {
                    font-size: 12px;
                    color: var(--text-dim, #52525b);
                    font-family: 'Inter', sans-serif;
                }
                #site-footer .footer-version {
                    cursor: pointer;
                    font-weight: 600;
                }
                #site-footer .footer-version:hover {
                    color: var(--text-muted, #71717a);
                }
                #site-footer .online-count {
                    color: #34d399;
                    font-weight: 500;
                }
                .offline-toast {
                    position: fixed;
                    bottom: 24px;
                    right: 24px;
                    padding: 14px 18px;
                    background: rgba(18, 18, 18, 0.85);
                    backdrop-filter: blur(16px) saturate(180%);
                    -webkit-backdrop-filter: blur(16px) saturate(180%);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    border-radius: 14px;
                    z-index: 20000;
                    opacity: 0;
                    transform: translateY(20px);
                    transition: opacity 0.4s ease, transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
                    pointer-events: none;
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
                    max-width: 280px;
                }
                .offline-toast.show {
                    opacity: 1;
                    transform: translateY(0);
                    pointer-events: auto;
                }
                .offline-toast-dot {
                    width: 10px;
                    height: 10px;
                    border-radius: 50%;
                    background: #f59e0b;
                    flex-shrink: 0;
                    animation: offline-pulse 2s ease-in-out infinite;
                }
                @keyframes offline-pulse {
                    0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.4); }
                    50% { opacity: 0.7; box-shadow: 0 0 0 6px rgba(245, 158, 11, 0); }
                }
                .offline-toast-text {
                    display: flex;
                    flex-direction: column;
                    gap: 2px;
                }
                .offline-toast-title {
                    font-size: 0.8rem;
                    font-weight: 600;
                    color: #e4e4e7;
                    font-family: 'Inter', sans-serif;
                }
                .offline-toast-sub {
                    font-size: 0.68rem;
                    color: rgba(255, 255, 255, 0.4);
                    font-family: 'Inter', sans-serif;
                }
                .announce-banner {
                    position: fixed;
                    top: 88px;
                    left: 50%;
                    transform: translate(-50%, -12px);
                    z-index: 99999;
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    max-width: min(520px, calc(100vw - 32px));
                    padding: 12px 14px;
                    background: rgba(18, 18, 18, 0.9);
                    backdrop-filter: blur(16px) saturate(180%);
                    -webkit-backdrop-filter: blur(16px) saturate(180%);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    border-radius: 14px;
                    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
                    opacity: 0;
                    transition: opacity 0.35s ease, transform 0.35s ease;
                    pointer-events: none;
                }
                .announce-banner.show {
                    opacity: 1;
                    transform: translate(-50%, 0);
                    pointer-events: auto;
                }
                @media (max-width: 600px) {
                    .announce-banner { top: 76px; max-width: calc(100vw - 24px); }
                }
                .announce-banner img {
                    width: 44px;
                    height: 44px;
                    object-fit: cover;
                    border-radius: 10px;
                    flex: none;
                }
                .announce-text {
                    font-size: 0.82rem;
                    line-height: 1.45;
                    color: #e4e4e7;
                    font-family: 'Inter', sans-serif;
                    word-break: break-word;
                }
                .announce-close {
                    flex: none;
                    background: transparent;
                    border: 0;
                    color: #a1a1aa;
                    font-size: 15px;
                    cursor: pointer;
                    padding: 4px 6px;
                    line-height: 1;
                }
                .announce-close:hover { color: #fff; }
                .modal-overlay.changelog-overlay {
                    align-items: flex-start;
                    padding: 88px 16px 24px;
                    z-index: 100000;
                    visibility: visible;
                    transition: opacity 0.2s ease;
                }
                .modal-overlay.changelog-overlay:not(.show) { pointer-events: none; }
                .changelog-overlay .modal {
                    width: min(760px, 100%);
                    max-height: calc(100dvh - 112px);
                    display: flex;
                    flex-direction: column;
                }
                .changelog-overlay .modal-header { padding: 20px 24px 16px; }
                .changelog-overlay .modal-body {
                    flex: 1 1 auto;
                    min-height: 0;
                    overscroll-behavior: contain;
                    padding: 20px 24px 8px;
                    scrollbar-width: thin;
                    scrollbar-color: rgba(var(--accent-rgb, 255, 255, 255), 0.25) transparent;
                }
                .changelog-overlay .modal-footer { padding: 12px 24px; }
                .changelog-title {
                    margin: 0;
                    font-size: 1.25rem;
                    font-weight: 700;
                    letter-spacing: -0.02em;
                    line-height: 1.2;
                    text-wrap: balance;
                }
                .changelog-list {
                    columns: 2;
                    column-gap: 40px;
                }
                .changelog-group {
                    break-inside: avoid;
                    margin: 0 0 22px;
                    padding: 0 0 0 18px;
                    display: grid;
                    gap: 5px;
                    font-size: 0.9375rem;
                    line-height: 1.55;
                    color: var(--text, #e8e8e8);
                    text-wrap: pretty;
                }
                .changelog-group:last-child { margin-bottom: 12px; }
                .changelog-group li::marker { color: rgba(var(--accent-rgb, 255, 255, 255), 0.35); }
                .changelog-group li.is-lead { margin-bottom: 2px; }
                .changelog-group li.is-lead::marker { color: var(--accent, #fff); }
                .changelog-group strong {
                    font-weight: 650;
                    color: var(--accent, #fff);
                }
                .changelog-discord {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    font-size: 0.8125rem;
                    font-weight: 500;
                    color: #8a92f7;
                    text-decoration: none;
                    border-radius: 6px;
                }
                .changelog-discord:hover { color: #a9b0fa; text-decoration: underline; text-underline-offset: 3px; }
                .changelog-discord:focus-visible,
                .changelog-overlay .modal-close:focus-visible { outline: 2px solid var(--accent, #fff); outline-offset: 2px; }
                @media (max-width: 700px) {
                    .changelog-list { columns: 1; }
                    .changelog-overlay .modal-header,
                    .changelog-overlay .modal-body,
                    .changelog-overlay .modal-footer { padding-left: 16px; padding-right: 16px; }
                }
                @media (max-width: 600px) {
                    .modal-overlay.changelog-overlay { padding: 76px 12px 12px; }
                    .changelog-overlay .modal { max-height: calc(100dvh - 88px); }
                }
            </style>
            <div class="footer-links">
                <a href="${this.rootPrefix}pages/settings.html" class="footer-link"><i class="fa-solid fa-gear"></i> ${window.TextEngine ? TextEngine.obfuscateLabel('Settings') : 'Settings'}</a>
                <a id="footer-changelog" class="footer-link" href="#" role="button"><i class="fa-solid fa-clock-rotate-left"></i> ${window.TextEngine ? TextEngine.obfuscateLabel('Changelog') : 'Changelog'}</a>
                <a href="${discordUrl}" target="_blank" rel="noopener noreferrer" class="footer-link"><i class="fa-brands fa-discord"></i> ${window.TextEngine ? TextEngine.obfuscateLabel('Discord') : 'Discord'}</a>
                <a href="${this.rootPrefix}pages/info/legal.html" class="footer-link">${window.TextEngine ? TextEngine.obfuscateLabel('Terms and Privacy') : 'Terms and Privacy'}</a>
                <a href="${this.rootPrefix}pages/info/about.html" class="footer-link">${window.TextEngine ? TextEngine.obfuscateLabel('About') : 'About'}</a>
            </div>
            <span class="footer-meta">
                <span class="footer-version" id="footer-version">v${version}</span>
                 · 
                <span class="online-count" id="footer-online-count">--</span> online
                <span id="footer-refresh-countdown" style="margin-left: 4px; opacity: 0.6;"></span>
            </span>
        `;

        document.body.appendChild(footer);

        document.getElementById('footer-changelog').onclick = (e) => this.openChangelog(e);
        document.getElementById('footer-version').onclick = (e) => this.openChangelog(e);
        this.showChangelogAfterUpdate();
        this.observeCountdown();

        this.initChat();
    }

    showChangelogAfterUpdate() {
        const version = this.config.version || '';
        if (!version) return;

        const key = 'phantom_last_changelog_version';
        const lastSeen = localStorage.getItem(key);
        if (lastSeen === version) return;

        localStorage.setItem(key, version);
        setTimeout(() => {
            if (window.Notify) {
                window.Notify.info(`Phantom ${version} is ready`, 'See what changed from the footer.', 6000);
            }
        }, 600);
    }

    setupEventListeners() {
        window.addEventListener('online', () => {
            const banner = document.getElementById('offline-toast');
            if (banner) banner.classList.remove('show');
        });
        window.addEventListener('offline', () => {
            const banner = document.getElementById('offline-toast');
            if (banner) banner.classList.add('show');
        });

        window.addEventListener('storage', (e) => {
            if (e.key === this.STORAGE_KEY) {
                this.settings = this.getSettings();
                this.initChat();
            }
        });

        window.addEventListener('settings-changed', (e) => {
            this.settings = e.detail;
            this.initChat();
        });

        document.addEventListener('keydown', (e) => this.handlePanicKey(e), true);

        window.addEventListener('pagehide', () => this.disposeSession());
        window.addEventListener('pageshow', (event) => {
            if (!event.persisted) return;
            this.trackTabs();
            this.updateCounter();
            this.startCounterRefreshWatch();
        });
        document.addEventListener('visibilitychange', () => this.onVisibility());
    }

    // Hidden tabs skip the countdown text and refresh poll; presence /sync still fires on its deadline.
    onVisibility() {
        if (this.countdownInterval) this.scheduleCountdown();
        if (document.hidden) {
            if (this.counterRefreshInterval) clearInterval(this.counterRefreshInterval);
            this.counterRefreshInterval = null;
            return;
        }
        if (this.countdownVisible) this.renderCountdown();
        this.checkCounterRefresh();
        this.startCounterRefreshWatch();
    }

    handlePanicKey(e) {
        if (!this.settings.panicKey) return;
        const keys = this.settings.panicModifiers || ['ctrl', 'shift'];
        const triggerKey = (this.settings.panicKey || '').toLowerCase();
        const pressedKey = (e.key || '').toLowerCase();

        const ctrlMatch = keys.includes('ctrl') === (e.ctrlKey || e.metaKey);
        const shiftMatch = keys.includes('shift') === e.shiftKey;
        const altMatch = keys.includes('alt') === e.altKey;

        if (ctrlMatch && shiftMatch && altMatch && pressedKey === triggerKey) {
            e.preventDefault();
            this.triggerPanic();
        }
    }

    triggerPanic() {
        const url = this.settings.panicUrl || 'https://classroom.google.com';
        try { window.top.location.replace(url); } catch { window.location.replace(url); }
    }

    startCountdown() {
        if (window.PHANTOM_COUNTER_DISABLED === true) return;
        this.counterDeadline = Date.now() + this.countdownSeconds * 1000;
        this.renderCountdown();
        this.scheduleCountdown();
    }

    stopCountdown() {
        if (this.countdownInterval) clearInterval(this.countdownInterval);
        this.countdownInterval = null;
    }

    countdownLive() {
        return !document.hidden && this.countdownVisible;
    }

    scheduleCountdown() {
        this.stopCountdown();
        if (window.PHANTOM_COUNTER_DISABLED === true || !this.counterDeadline) return;
        const wait = this.countdownLive() ? 1000 : Math.max(1000, this.counterDeadline - Date.now());
        this.countdownInterval = setInterval(() => this.tickCountdown(), wait);
    }

    tickCountdown() {
        if (this.countdownLive()) this.renderCountdown();
        else this.countdownSeconds = Math.max(0, Math.ceil((this.counterDeadline - Date.now()) / 1000));
        if (this.countdownSeconds <= 0) {
            this.stopCountdown();
            this.updateCounter();
        }
    }

    renderCountdown() {
        if (!this.counterDeadline) return;
        this.countdownSeconds = Math.max(0, Math.ceil((this.counterDeadline - Date.now()) / 1000));
        const text = `(Refreshing in ${this.countdownSeconds}s)`;
        for (const id of ['footer-refresh-countdown', 'page-refresh-countdown']) {
            const el = document.getElementById(id);
            if (el && el.textContent !== text) el.textContent = text;
        }
    }

    observeCountdown() {
        if (!('IntersectionObserver' in window) || this.countdownObserver) return;
        const onScreen = new Set();
        this.countdownObserver = new IntersectionObserver((entries) => {
            for (const e of entries) e.isIntersecting ? onScreen.add(e.target) : onScreen.delete(e.target);
            const visible = onScreen.size > 0;
            if (visible === this.countdownVisible) return;
            this.countdownVisible = visible;
            if (visible) this.renderCountdown();
            if (this.countdownInterval) this.scheduleCountdown();
        });
        for (const id of ['footer-refresh-countdown', 'page-refresh-countdown']) {
            const el = document.getElementById(id);
            if (el) this.countdownObserver.observe(el);
        }
    }

    startCounterRefreshWatch() {
        if (this.counterRefreshInterval) clearInterval(this.counterRefreshInterval);
        this.counterRefreshInterval = null;
        if (document.hidden) return;
        this.counterRefreshInterval = setInterval(() => this.checkCounterRefresh(), 5000);
    }

    async checkCounterRefresh() {
        if (window.PHANTOM_COUNTER_DISABLED === true || this.counterRefreshChecking) return;
        this.counterRefreshChecking = true;
        try {
            const res = await fetch('https://xternal.leelive2021.workers.dev/counter-refresh', {
                cache: 'no-store', signal: AbortSignal.timeout(10000)
            });
            if (!res.ok) return;
            const data = await res.json();
            if (Number(data.refresh_ts || 0) > this.counterRefreshTs) await this.updateCounter();
        } catch {} finally {
            this.counterRefreshChecking = false;
        }
    }

    async updateCounter(isInitialLoad = false) {
        if (window.PHANTOM_COUNTER_DISABLED === true || this.counterSyncPending) return;
        
        const now = Math.floor(Date.now() / 1000);
        try {
            const killed = JSON.parse(localStorage.getItem('phantom_counter_killed') || 'null');
            if (killed && (now - killed.ts) < 3600) {
                window.PHANTOM_COUNTER_DISABLED = true;
                return;
            }
        } catch(e) {}

        this.counterSyncPending = true;
        try {
            let data = null;
            let fromCache = false;
            if (isInitialLoad) {
                try {
                    const cached = JSON.parse(localStorage.getItem('phantom_sync_cache') || 'null');
                    if (cached && cached.expires > now) {
                        data = cached.data;
                        data.next = cached.expires - now;
                        fromCache = true;
                    }
                } catch(e) {}
            }

            if (!data) {
                const sessionId = this.getSessionId();
                const activityParam = window.phantomActivity ? `&activity=${encodeURIComponent(window.phantomActivity)}` : '';
                const uid = this.getUserId();
                const identityGeneration = localStorage.getItem('phantom_identity_generation') || '';
                const url = `https://xternal.leelive2021.workers.dev/sync?sid=${encodeURIComponent(sessionId)}&origin=${encodeURIComponent(window.location.hostname)}&uid=${encodeURIComponent(uid)}&idv=${encodeURIComponent(identityGeneration)}${activityParam}`;
                const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
                if (!res.ok) throw new Error('Counter sync failed');
                data = await res.json();
                
                if (data.isbanned === "yes") {
                    if (data.msg) {
                        this.showAccessDenied(data.msg);
                    } else {
                        window.location.href = data.fallback || 'https://google.com';
                    }
                    return;
                }

                if (await this.applyCacheReset(data.c_v)) return;

                this.applyRemoteConfig(data);

                if (data.next) {
                    const cacheData = { ...data };
                    delete cacheData.assigned_uid;
                    localStorage.setItem('phantom_sync_cache', JSON.stringify({
                        expires: now + data.next,
                        data: cacheData
                    }));
                }
            }

            if (data.msg) this.showAnnouncement(data.msg);
            else if (!fromCache) this.clearAnnouncement();

            this.applyIdentity(data);

            this.counterRefreshTs = Number(data.refresh_ts || 0);

            if (data.activity) {
                window.dispatchEvent(new CustomEvent('phantom-activity-update', {
                    detail: { activity: data.activity, total: data.users }
                }));
            }

            if (data.news && Array.isArray(data.news.items)) {
                try { localStorage.setItem('phantom_news_shared', JSON.stringify(data.news)); } catch (e) {}
                window.dispatchEvent(new CustomEvent('phantom-news-update', { detail: data.news }));
            }

            if (data.disabled) {
                localStorage.setItem('phantom_counter_killed', JSON.stringify({ ts: now }));
                window.PHANTOM_COUNTER_DISABLED = true;
                this.stopCountdown();
                if (this.counterRefreshInterval) clearInterval(this.counterRefreshInterval);
                return;
            }

            localStorage.removeItem('phantom_counter_killed');

            const footerEl = document.getElementById('footer-online-count');
            const pageEl = document.getElementById('page-online-count');
            const userCount = data.users !== undefined ? data.users : '--';
            if (footerEl) footerEl.textContent = userCount;
            if (pageEl) pageEl.textContent = userCount;

            this.countdownSeconds = data.next || 30;
            this.startCountdown();
        } catch (e) {
            this.countdownSeconds = 180;
            this.startCountdown();
        } finally {
            this.counterSyncPending = false;
        }
    }

    // Admin "Reset all cache" sends a newer c_v; clear caches once and reload. User data stays.
    async applyCacheReset(version) {
        const next = Number(version) || 0;
        const KEY = 'phantom_cache_reset_v';
        let seen;
        try { seen = localStorage.getItem(KEY); } catch { return false; }
        if (seen === null) {
            try { localStorage.setItem(KEY, String(next)); } catch { }
            return false;
        }
        if (!next || next <= Number(seen)) return false;
        try { localStorage.setItem(KEY, String(next)); } catch { return false; }

        if ('caches' in window) {
            try { await Promise.all((await caches.keys()).map(k => caches.delete(k))); } catch { }
        }
        const cacheKey = /cache|_catalog_|_shots$|^phantom_server_config|^phantom_news_shared$/i;
        try {
            Object.keys(localStorage).filter(k => k !== KEY && cacheKey.test(k)).forEach(k => localStorage.removeItem(k));
        } catch { }
        try {
            Object.keys(sessionStorage).filter(k => /cache|popularity/i.test(k)).forEach(k => sessionStorage.removeItem(k));
        } catch { }
        location.reload();
        return true;
    }

    applyRemoteConfig(data) {
        if (!data || !data.cfg) return;
        try {
            if (data.scheduled_at) {
                const when = new Date(data.scheduled_at * 1000);
                console.info('Phantom config staged for ' + when.toLocaleString() + '; keeping current config until then.');
                return;
            }
            const uid = String(data.duid || '');
            const raw = JSON.stringify(data.cfg);
            if (localStorage.getItem('phantom_server_config') !== raw) {
                localStorage.setItem('phantom_server_config', raw);
                if (uid) localStorage.setItem('phantom_server_config_uid', uid);
            }

            if (window.SITE_CONFIG && typeof data.cfg === 'object') {
                const merge = (target, source) => {
                    for (const key in source) {
                        if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
                            if (!target[key]) target[key] = {};
                            merge(target[key], source[key]);
                        } else {
                            target[key] = source[key];
                        }
                    }
                };
                merge(window.SITE_CONFIG, data.cfg);
                // AI chat listens for this to re-clamp to admin-enabled models.
                window.dispatchEvent(new CustomEvent('phantom-server-config', { detail: data.cfg }));
            }

            const fallbackAvailable = data.cfg?.defaults?.musicRelayFallbackAvailable;
            if (typeof fallbackAvailable === 'boolean' && window.Settings) {
                window.Settings.set('musicRelayFallbackAvailable', fallbackAvailable);
            }
        } catch (e) {
            console.warn('Failed to apply remote config:', e);
        }
    }

    applyIdentity(data) {
        // Matches xternal.js /sync: assigned_uid is returned only when the server allocates one.
        if (!data) return;
        const assignedUid = String(data.assigned_uid || localStorage.getItem('phantom_user_id') || '');
        if (data.identity_generation) {
            localStorage.setItem('phantom_identity_generation', String(data.identity_generation));
        }
        if (!/^\d+$/.test(assignedUid)) return;

        const previousUid = localStorage.getItem('phantom_user_id');
        localStorage.setItem('phantom_user_id', assignedUid);
        try {
            const chatUser = JSON.parse(localStorage.getItem('phantom_chat_user') || '{}');
            chatUser.uid = assignedUid;
            localStorage.setItem('phantom_chat_user', JSON.stringify(chatUser));
        } catch {}
        window.PHANTOM_USER_ID = assignedUid;

        if (previousUid !== assignedUid) {
            window.dispatchEvent(new CustomEvent('phantom-identity-changed', {
                detail: {
                    uid: assignedUid,
                    previousUid: previousUid || null,
                    generation: String(data.identity_generation || '')
                }
            }));
        }
    }

    getSessionId() {
        let id = localStorage.getItem('phantom_session_id');
        if (!id) {
            id = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
            localStorage.setItem('phantom_session_id', id);
        }
        return id;
    }

    getUserId() {
        try {
            const chatUser = JSON.parse(localStorage.getItem('phantom_chat_user') || '{}');
            if (chatUser.uid) return chatUser.uid;
        } catch {}
        let uid = localStorage.getItem('phantom_user_id');
        if (!uid) {
            // First visit: a non-numeric temp ID makes /sync allocate a numeric UID; never send 'anon', the worker returns no assigned_uid for it.
            uid = Math.random().toString(36).slice(2) + Date.now().toString(36);
            localStorage.setItem('phantom_user_id', uid);
        }
        return uid;
    }

    trackTabs() {
        const key = 'phantom_active_tabs';
        let current = parseInt(localStorage.getItem(key) || '0');
        localStorage.setItem(key, (current + 1).toString());
    }

    disposeSession() {
        this.stopCountdown();
        if (this.counterRefreshInterval) clearInterval(this.counterRefreshInterval);
        const key = 'phantom_active_tabs';
        let open = parseInt(localStorage.getItem(key) || '1') - 1;
        if (open < 0) open = 0;
        localStorage.setItem(key, open.toString());

        if (open === 0) {
            const leaveUrl = `https://xternal.leelive2021.workers.dev/sync?action=leave&sid=${encodeURIComponent(this.getSessionId())}&origin=${encodeURIComponent(window.location.hostname)}&uid=${encodeURIComponent(this.getUserId())}`;
            if (navigator.sendBeacon) navigator.sendBeacon(leaveUrl);
            else fetch(leaveUrl, { keepalive: true }).catch(() => {});
        }
    }

    whenIdle(fn, timeout) {
        const schedule = () => {
            if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout });
            else setTimeout(fn, 1500);
        };
        if (document.readyState === 'complete') schedule();
        else window.addEventListener('load', schedule, { once: true });
    }

    initChat() {
        if (this.chatIdle) { this.loadChatScript(); return; }
        if (this.chatScheduled) return;
        this.chatScheduled = true;
        this.whenIdle(() => {
            this.chatIdle = true;
            this.loadChatScript();
        }, 4000);
    }

    loadChatScript() {
        const enabled = this.settings.discordWidget !== false;
        if (enabled && !this.chatLoaded && !document.querySelector('script[src*="phantomchat.js"]')) {
            const s = document.createElement('script');
            s.src = `${this.rootPrefix}scripts/community/phantomchat.js`;
            s.async = true;
            s.onload = () => { this.chatLoaded = true; };
            document.body.appendChild(s);
        }
    }

    openChangelog(e) {
        if (e) e.preventDefault();
        if (document.querySelector('.changelog-overlay')) return;
        const changes = this.config.changelog || ['No changes listed'];
        const discordUrl = this.getSafeUrl(this.config.discord?.inviteUrl || '#', '#');

        // An entry that opens with **bold** starts a group; plain entries follow it.
        const groups = [];
        for (const c of changes) {
            const lead = /^\s*\*\*/.test(c);
            if (lead || !groups.length) groups.push([]);
            groups[groups.length - 1].push({ text: c, lead });
        }
        const list = groups.map(g => `
            <ul class="changelog-group">
                ${g.map(item => `<li${item.lead ? ' class="is-lead"' : ''}>${this.formatAnnouncement(item.text)}</li>`).join('')}
            </ul>`).join('');

        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay changelog-overlay';
        overlay.innerHTML = `
            <div class="modal glass" role="dialog" aria-modal="true" aria-labelledby="changelog-title">
                <div class="modal-header">
                    <h3 class="modal-title changelog-title" id="changelog-title">What's New</h3>
                    <button type="button" class="modal-close" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="modal-body">
                    <div class="changelog-list">${list}</div>
                </div>
                <div class="modal-footer">
                    <a class="changelog-discord" href="${discordUrl}" target="_blank" rel="noopener noreferrer">
                        <i class="fa-brands fa-discord"></i> Join Discord
                    </a>
                </div>
            </div>
        `;
        const returnFocus = document.activeElement;
        const closeBtn = overlay.querySelector('.modal-close');
        const onKey = (ev) => {
            if (ev.key === 'Escape') { ev.preventDefault(); close(); return; }
            if (ev.key !== 'Tab') return;
            const items = overlay.querySelectorAll('button, a[href]');
            const first = items[0], last = items[items.length - 1];
            if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
            else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
        };
        const close = () => {
            document.removeEventListener('keydown', onKey, true);
            overlay.classList.remove('show');
            setTimeout(() => overlay.remove(), 200);
            returnFocus?.focus?.({ preventScroll: true });
        };

        document.body.appendChild(overlay);
        document.addEventListener('keydown', onKey, true);
        closeBtn.onclick = close;
        overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
        closeBtn.focus({ preventScroll: true });
        requestAnimationFrame(() => overlay.classList.add('show'));
    }

    formatAnnouncement(text) {
        if (!text) return '';
        const escaped = this.escapeHtml(text);
        return escaped
            .replace(/(https?:\/\/[^\s<]+)/gi, (url) => {
                const href = this.getSafeUrl(url.replace(/&amp;/g, '&'), '#');
                return `<a href="${href}" target="_blank" rel="noopener noreferrer" style="color:var(--accent);">${url}</a>`;
            })
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    }

    escapeHtml(value) {
        return String(value || '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[ch]);
    }

    getSafeUrl(value, fallback) {
        if (!value || value === '#') return fallback;
        try {
            const url = new URL(value, window.location.href);
            if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:') return this.escapeHtml(url.href);
        } catch {}
        return fallback;
    }

    showAnnouncement(message) {
        const text = String(message || '').trim();
        if (!text) return;
        try {
            if (localStorage.getItem('phantom_announce_dismissed') === text) return;
            localStorage.setItem('phantom_announce_pending', text);
        } catch {}
        const existing = document.getElementById('announce-banner');
        if (existing) {
            if (this.currentAnnouncement === text) return;
            existing.remove();
        }
        if (!document.body) return;
        this.currentAnnouncement = text;
        let bodyText = text, imgUrl = '';
        const match = text.match(/\s*(https?:\/\/\S+?)(?:[?&]picture(?:$|[&#]\S*))?\s*$/);
        if (match && /[?&]picture(?:$|[&#])/.test(match[0])) {
            imgUrl = match[1].replace(/[?&]picture(?:$|[&#].*)?$/, '');
            bodyText = text.slice(0, match.index).trim();
        }
        const banner = document.createElement('div');
        banner.id = 'announce-banner';
        banner.className = 'announce-banner';
        if (imgUrl) {
            const safe = this.getSafeUrl(imgUrl, '');
            if (safe) {
                const img = document.createElement('img');
                img.src = safe;
                img.alt = '';
                banner.appendChild(img);
            }
        }
        const txt = document.createElement('div');
        txt.className = 'announce-text';
        txt.textContent = bodyText;
        banner.appendChild(txt);
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'announce-close';
        close.textContent = '✕';
        close.setAttribute('aria-label', 'Dismiss announcement');
        close.onclick = () => this.dismissAnnouncement(text);
        banner.appendChild(close);
        document.body.appendChild(banner);
        requestAnimationFrame(() => banner.classList.add('show'));
    }

    dismissAnnouncement(text) {
        try {
            localStorage.setItem('phantom_announce_dismissed', text);
        } catch {}
        this.clearAnnouncement();
    }

    clearAnnouncement() {
        try {
            localStorage.removeItem('phantom_announce_pending');
        } catch {}
        this.currentAnnouncement = null;
        const banner = document.getElementById('announce-banner');
        if (banner) banner.remove();
    }

    showAccessDenied(message) {
        document.body.textContent = '';
        const wrapper = document.createElement('div');
        wrapper.style.cssText = 'display:flex;justify-content:center;align-items:center;height:100vh;background:#0a0a0a;color:#fff;font-family:sans-serif;text-align:center;';
        const box = document.createElement('div');
        const title = document.createElement('h1');
        title.style.cssText = 'color:#ef4444;margin-bottom:12px;';
        title.textContent = 'Access Denied';
        const text = document.createElement('p');
        text.style.color = '#a1a1aa';
        text.textContent = message;
        box.appendChild(title);
        box.appendChild(text);
        wrapper.appendChild(box);
        document.body.appendChild(wrapper);
    }

    createOfflineBanner() {
        if (document.getElementById('offline-toast')) return;
        const toast = document.createElement('div');
        toast.id = 'offline-toast';
        toast.className = 'offline-toast';
        toast.innerHTML = `<div class="offline-toast-dot"></div><div class="offline-toast-text"><span class="offline-toast-title">You're offline</span><span class="offline-toast-sub">Cached games & pages still available</span></div>`;
        document.body.appendChild(toast);
        const isDebug = new URLSearchParams(window.location.search).has('debug');
        if (!navigator.onLine || isDebug) toast.classList.add('show');
    }
}

if (!window.Footer) window.Footer = new Footer();
