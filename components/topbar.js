// Inline Lucide 0.544.0 icons used by the topbar (and the homepage greeting), so the full Lucide bundle isn't needed.
const TOPBAR_ICONS = {
    zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    film: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/>',
    'gamepad-2': '<line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>',
    play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
    search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
    bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
    code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    'layout-dashboard': '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
    ghost: '<path d="M9 10h.01"/><path d="M15 10h.01"/><path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z"/>'
};

class Topbar {
    constructor() {
        this.rootPrefix = '';
        this.scriptName = 'components/topbar.js';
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

    init() {
        if (!window.PhantomUtils && !document.querySelector('script[src*="utils.js"]')) {
            const utilsScript = document.createElement('script');
            utilsScript.src = this.rootPrefix + 'scripts/core/utils.js';
            document.head.appendChild(utilsScript);
        }

        if (!document.querySelector('link[href*="family=Space+Grotesk"]')) {
            const font = document.createElement('link');
            font.rel = 'stylesheet';
            font.href = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&display=swap';
            document.head.appendChild(font);
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.render());
        } else {
            this.render();
        }
    }

    icon(name) {
        const body = TOPBAR_ICONS[name];
        if (!body) return `<i data-lucide="${name}"></i>`;
        return `<svg class="lucide lucide-${name}" data-lucide="${name}" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
    }

    hydrateIcons(root) {
        let missing = false;
        root.querySelectorAll('i[data-lucide]').forEach(i => {
            const name = i.getAttribute('data-lucide');
            if (!TOPBAR_ICONS[name]) { missing = true; return; }
            const tpl = document.createElement('template');
            tpl.innerHTML = this.icon(name);
            const svg = tpl.content.firstChild;
            for (const attr of i.attributes) {
                if (attr.name === 'class') svg.setAttribute('class', `lucide lucide-${name} ${attr.value}`);
                else if (attr.name !== 'data-lucide') svg.setAttribute(attr.name, attr.value);
            }
            i.replaceWith(svg);
        });
        if (!missing) return;
        if (window.lucide) { lucide.createIcons(); return; }
        if (document.querySelector('script[src*="lucide"]')) return;
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/lucide@0.544.0/dist/umd/lucide.min.js';
        script.integrity = 'sha256-cmRuV07Md28FaUnZFOX0YYgeY5sjaRBoDjiwl9NWFjQ=';
        script.crossOrigin = 'anonymous';
        script.onload = () => { if (window.lucide) lucide.createIcons(); };
        document.head.appendChild(script);
    }


    getPages() {
        const reg = window.SITE_CONFIG?.pages;
        if (Array.isArray(reg) && reg.length) return reg;
        return [
            { key: 'music', name: 'Music', icon: 'music', link: 'pages/music.html', topbar: true },
            { key: 'movies', name: 'Movies', icon: 'film', link: 'pages/movies.html', topbar: true },
            { key: 'games', name: 'Games', icon: 'gamepad-2', link: 'pages/games.html', topbar: true },
            { key: 'watch', name: 'Watch', icon: 'play', link: 'pages/watch.html', topbar: true, badge: 'LEBRON!' },
            { key: 'cloud', name: 'Cloud', icon: 'cloud', link: 'pages/cloud.html', topbar: true },
            { key: 'search', name: 'Search', icon: 'search', link: 'discover/index.html', topbar: true },
            { key: 'chat', name: 'AI Chat', icon: 'bot', link: 'pages/chat.html', topbar: true },
            { key: 'settings', name: 'Settings', icon: 'settings', link: 'pages/settings.html', topbar: true }
        ];
    }

    getDisabled() {
        const list = window.SITE_CONFIG?.disabledPages;
        return new Set(Array.isArray(list) ? list : []);
    }

    getPins() {
        try {
            const pins = JSON.parse(localStorage.getItem('phantom_topbar_pins') || '[]');
            return Array.isArray(pins) ? pins : [];
        } catch { return []; }
    }

    currentPageKey() {
        const path = window.location.pathname;
        return this.getPages().find(p => path.endsWith('/' + p.link) || path === p.link)?.key || null;
    }

    renderDisabledNotice() {
        if (document.getElementById('phantom-disabled-page')) return;
        const overlay = document.createElement('div');
        overlay.id = 'phantom-disabled-page';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#050505;color:#e7e5e4;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font-family:Inter,ui-sans-serif,system-ui,sans-serif;text-align:center;padding:20px;';
        overlay.innerHTML = '<div style="font-size:20px;font-weight:700;">This page is disabled</div>' +
            '<div style="font-size:13px;color:#a8a29e;max-width:420px;">An admin has turned this page off. It will come back if it is re-enabled.</div>' +
            '<a href="' + this.rootPrefix + 'index2.html" style="margin-top:8px;color:#e7e5e4;font-size:13px;">Back to home</a>';
        document.body.appendChild(overlay);
    }

    render() {
        if (document.getElementById('topbar-container')) return;

        if (this.getDisabled().has(this.currentPageKey())) {
            this.renderDisabledNotice();
            return;
        }

        const bar = document.createElement('header');
        bar.id = 'topbar-container';

        const showLoading = () => window.parent?.showLoading?.();
        const label = (name) => window.TextEngine ? TextEngine.obfuscateLabel(name) : name;

        const logo = document.createElement('a');
        logo.className = 'logo-section';
        logo.href = this.rootPrefix + 'index2.html';
        logo.setAttribute('aria-label', 'Phantom home');
        logo.innerHTML = this.icon('zap') + '<span class="logo-word"></span>';
        logo.querySelector('.logo-word').textContent = window.SITE_CONFIG?.brandName || 'phantom';
        logo.onclick = showLoading;

        const nav = document.createElement('nav');
        nav.className = 'nav-buttons';
        nav.setAttribute('aria-label', 'Main');

        const disabled = this.getDisabled();
        const registry = this.getPages().filter(p => !disabled.has(p.key));
        const pins = this.getPins();
        const current = this.currentPageKey();
        const links = registry.filter(p => p.key !== 'settings' && (p.topbar || pins.includes(p.key)));
        const settings = registry.find(p => p.key === 'settings');

        const makeLink = (page) => {
            const link = document.createElement('a');
            link.href = this.rootPrefix + page.link;
            link.className = 'nav-btn';
            link.title = page.name;
            link.setAttribute('aria-label', page.name);
            if (page.key === current) link.setAttribute('aria-current', 'page');
            link.innerHTML = `${this.icon(page.icon)}<span>${label(page.name)}</span>`;
            if (page.badge) {
                const badge = document.createElement('b');
                badge.className = 'nav-badge';
                badge.textContent = page.badge;
                link.appendChild(badge);
            }
            link.onclick = showLoading;
            return link;
        };
        links.forEach(p => nav.appendChild(makeLink(p)));

        const end = document.createElement('div');
        end.className = 'topbar-end';
        end.innerHTML = '<div class="topbar-media" id="topbar-media"></div>' +
            '<span class="topbar-online" id="topbar-online" hidden><span class="topbar-online-dot"></span><span id="topbar-online-count"></span><span class="topbar-online-label">online</span></span>';
        if (settings) end.appendChild(makeLink(settings));

        bar.append(logo, nav, end);
        document.body.prepend(bar);
        document.documentElement.classList.add('has-topbar');
        this.setOnline(this.cachedOnline());

        this.hydrateIcons(document);

        if (!this.mediaLoaded) {
            this.mediaLoaded = true;
            const aeScript = document.createElement('script');
            aeScript.src = this.rootPrefix + 'scripts/media/audio-engine.js';
            document.body.appendChild(aeScript);

            const mpScript = document.createElement('script');
            mpScript.src = this.rootPrefix + 'components/miniplayer.js';
            document.body.appendChild(mpScript);
        }
        window.dispatchEvent(new CustomEvent('phantom-topbar-ready'));
    }

    cachedOnline() {
        try { return JSON.parse(localStorage.getItem('phantom_sync_cache'))?.data?.users; } catch { return undefined; }
    }

    setOnline(total) {
        const wrap = document.getElementById('topbar-online');
        const n = Number(total);
        if (!wrap || !Number.isFinite(n) || n < 1) return;
        document.getElementById('topbar-online-count').textContent = n;
        wrap.title = `${n} online now`;
        wrap.hidden = false;
    }

    destroy() {
        const el = document.getElementById('topbar-container');
        if (!el) return;
        const media = document.getElementById('phantom-miniplayer');
        if (media && el.contains(media)) document.body.appendChild(media);
        el.remove();
    }
}

window.Topbar = new Topbar();

window.addEventListener('phantom-activity-update', (e) => window.Topbar.setOnline(e.detail?.total));
window.addEventListener('phantom-topbar-pins', () => {
    window.Topbar.destroy();
    window.Topbar.render();
});

