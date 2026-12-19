(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const HISTORY_KEY = 'browsing_history';
    const SHORTCUTS_KEY = 'shortcuts';
    const HIDDEN_KEY = 'nt_hidden_shortcuts';
    const ICON_CDN = 'https://cdn.jsdelivr.net/gh/simple-icons/simple-icons/icons/';
    const DEFAULT_SHORTCUTS = [
        { id: 'youtube', name: 'YouTube', url: 'https://youtube.com', icon: 'youtube', color: '#ff0000' },
        { id: 'github', name: 'GitHub', url: 'https://github.com', icon: 'github', color: 'var(--text)' },
        { id: 'discord', name: 'Discord', url: 'https://discord.com', icon: 'discord', color: '#5865f2' },
        { id: 'x', name: 'X', url: 'https://x.com', icon: 'x', color: 'var(--text)' },
        { id: 'reddit', name: 'Reddit', url: 'https://reddit.com', icon: 'reddit', color: '#ff4500' },
        { id: 'spotify', name: 'Spotify', url: 'https://spotify.com', icon: 'spotify', color: '#1ed760' },
        { id: 'netflix', name: 'Netflix', url: 'https://netflix.com', icon: 'netflix', color: '#e50914' },
        { id: 'twitch', name: 'Twitch', url: 'https://twitch.tv', icon: 'twitch', color: '#9146ff' },
        { id: 'gmail', name: 'Gmail', url: 'https://mail.google.com', icon: 'gmail', color: '#ea4335' }
    ];

    const readJSON = (key, fallback) => {
        try {
            return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback;
        } catch {
            return fallback;
        }
    };

    const writeJSON = (key, value) => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch { }
    };

    const hostOf = url => {
        try {
            return new URL(url).hostname.replace(/^www\./, '');
        } catch {
            return '';
        }
    };

    const faviconFor = url => {
        const host = hostOf(url);
        return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` : '';
    };

    const looksLikeUrl = value => /^(https?:\/\/|about:)/i.test(value)
        || (!/\s/.test(value) && /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(value));

    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };

    const icon = className => {
        const node = el('i', className);
        node.setAttribute('aria-hidden', 'true');
        return node;
    };

    function nav(url, newTab = false) {
        if (window.parent !== window) window.parent.postMessage({ type: 'navigate', url, newTab }, location.origin);
        else location.href = `index.html#${encodeURIComponent(url)}`;
    }

    function freshSetting(key) {
        const stored = readJSON('phantom_settings', {});
        return stored[key] !== undefined ? stored[key] : window.Settings?.get(key);
    }

    function historyEnabled() {
        const setting = freshSetting('browsingHistoryEnabled');
        if (typeof setting === 'boolean') return setting;
        return localStorage.getItem('browsing_history_enabled') !== 'false';
    }


    function clock() {
        const now = new Date();
        const hour = now.getHours();
        $('time-icon').className = hour >= 6 && hour < 18 ? 'fa-regular fa-sun' : 'fa-regular fa-moon';
        $('today').textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
        $('clock').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        setTimeout(clock, 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
    }

    function greet() {
        const pool = (window.SITE_CONFIG?.quotes?.browse || []).filter(q => typeof q === 'string' && q.length <= 16);
        $('greeting').textContent = pool.length ? pool[Math.floor(Math.random() * pool.length)] : 'go anywhere.';
    }


    function bindSearch() {
        const form = $('searchForm');
        const input = $('search-input');
        const engine = $('engine');

        const saved = freshSetting('searchEngine');
        if (saved && [...engine.options].some(option => option.value === saved)) engine.value = saved;
        engine.addEventListener('change', () => window.Settings?.set('searchEngine', engine.value));

        const submit = () => {
            const query = input.value.trim();
            if (query) nav(looksLikeUrl(query) ? query : engine.value + encodeURIComponent(query));
        };

        form.addEventListener('submit', e => {
            e.preventDefault();
            submit();
        });
        form.addEventListener('click', e => {
            if (!e.target.closest('.nt-engine')) input.focus();
        });

        window.SuggestionsHelper?.init(input, $('suggestions'), submit, {
            history: true,
            onEscape: () => {
                input.value = '';
            }
        });

        document.addEventListener('keydown', e => {
            if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
            if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
            e.preventDefault();
            input.focus();
        });
    }


    function customShortcuts() {
        const list = readJSON(SHORTCUTS_KEY, []);
        return Array.isArray(list) ? list : [];
    }

    function renderShortcuts() {
        const hidden = new Set(readJSON(HIDDEN_KEY, []));
        const defaults = DEFAULT_SHORTCUTS.filter(item => !hidden.has(item.id)).map(item => ({ ...item, builtIn: true }));
        const custom = customShortcuts()
            .map((item, index) => ({ name: String(item?.name || ''), url: String(item?.url || ''), index }))
            .filter(item => item.name && item.url);

        $('shortcuts').replaceChildren(...defaults.map(buildTile), ...custom.map(buildTile), buildAddTile());
        $('restore-defaults').hidden = hidden.size === 0;
    }

    function buildTile(shortcut) {
        const wrap = el('div', 'nt-tile-wrap');
        const tile = el('button', 'nt-tile');
        tile.type = 'button';
        tile.title = shortcut.url.replace(/^https?:\/\//i, '');

        const box = el('span', 'nt-icon');
        if (shortcut.icon) {
            box.style.setProperty('--c', shortcut.color);
            const glyph = el('span', 'nt-glyph');
            glyph.style.setProperty('--m', `url("${ICON_CDN}${shortcut.icon}.svg")`);
            box.append(glyph);
        } else {
            const letter = () => el('span', 'nt-letter', shortcut.name.charAt(0).toUpperCase());
            const src = faviconFor(shortcut.url);
            if (src) {
                const img = new Image();
                img.alt = '';
                img.referrerPolicy = 'no-referrer';
                img.onerror = () => img.replaceWith(letter());
                img.src = src;
                box.append(img);
            } else {
                box.append(letter());
            }
        }

        tile.append(box, el('span', 'nt-label', shortcut.name));
        tile.addEventListener('click', e => nav(shortcut.url, e.ctrlKey || e.metaKey));
        tile.addEventListener('mousedown', e => {
            if (e.button === 1) e.preventDefault();
        });
        tile.addEventListener('auxclick', e => {
            if (e.button !== 1) return;
            e.preventDefault();
            nav(shortcut.url, true);
        });

        const remove = el('button', 'nt-tile-x');
        remove.type = 'button';
        remove.title = 'Remove';
        remove.setAttribute('aria-label', `Remove ${shortcut.name}`);
        remove.append(icon('fa-solid fa-xmark'));
        remove.addEventListener('click', () => removeShortcut(shortcut));

        wrap.append(tile, remove);
        return wrap;
    }

    function buildAddTile() {
        const wrap = el('div', 'nt-tile-wrap');
        const tile = el('button', 'nt-tile is-add');
        tile.type = 'button';
        tile.setAttribute('aria-expanded', String(!$('add-form').hidden));
        tile.setAttribute('aria-controls', 'add-form');
        const box = el('span', 'nt-icon');
        box.append(icon('fa-solid fa-plus'));
        tile.append(box, el('span', 'nt-label', 'Add'));
        tile.addEventListener('click', () => toggleAddForm(true));
        wrap.append(tile);
        return wrap;
    }

    function removeShortcut(shortcut) {
        if (shortcut.builtIn) {
            const hidden = new Set(readJSON(HIDDEN_KEY, []));
            hidden.add(shortcut.id);
            writeJSON(HIDDEN_KEY, [...hidden]);
        } else {
            const list = customShortcuts();
            list.splice(shortcut.index, 1);
            writeJSON(SHORTCUTS_KEY, list);
        }
        renderShortcuts();
    }

    function toggleAddForm(open) {
        const form = $('add-form');
        form.hidden = !open;
        document.querySelector('.nt-tile.is-add')?.setAttribute('aria-expanded', String(open));
        if (open) $('add-name').focus();
        else form.reset();
    }

    function bindShortcuts() {
        $('add-form').addEventListener('submit', e => {
            e.preventDefault();
            const name = $('add-name').value.trim();
            let url = $('add-url').value.trim();
            if (!name || !url) return;
            if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
            try {
                url = new URL(url).href;
            } catch {
                $('add-url').setCustomValidity('Enter a web address like example.com');
                $('add-url').reportValidity();
                return;
            }
            writeJSON(SHORTCUTS_KEY, [...customShortcuts(), { name, url }]);
            toggleAddForm(false);
            renderShortcuts();
        });
        $('add-url').addEventListener('input', e => e.target.setCustomValidity(''));
        $('add-cancel').addEventListener('click', () => toggleAddForm(false));
        $('add-form').addEventListener('keydown', e => {
            if (e.key === 'Escape') toggleAddForm(false);
        });
        $('restore-defaults').addEventListener('click', () => {
            localStorage.removeItem(HIDDEN_KEY);
            renderShortcuts();
        });
    }


    function relativeTime(timestamp) {
        const diff = Date.now() - Number(timestamp || 0);
        if (!timestamp || diff < 60000) return 'now';
        if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
        if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
        return `${Math.floor(diff / 86400000)}d`;
    }

    function readHistory() {
        if (!historyEnabled()) return [];
        const list = readJSON(HISTORY_KEY, []);
        return Array.isArray(list) ? list.filter(item => item?.url) : [];
    }

    function renderRecent() {
        const items = readHistory().slice(0, 4);
        $('recent').hidden = items.length === 0;
        $('recent-list').replaceChildren(...items.map(item => {
            const li = el('li');
            const button = el('button', 'nt-recent-item');
            button.type = 'button';
            button.title = item.url;

            const iconBox = el('span', 'nt-recent-icon');
            const src = faviconFor(item.url);
            if (src) {
                const img = new Image();
                img.alt = '';
                img.referrerPolicy = 'no-referrer';
                img.onerror = () => img.replaceWith(icon('fa-solid fa-globe'));
                img.src = src;
                iconBox.append(img);
            } else {
                iconBox.append(icon('fa-solid fa-globe'));
            }

            const shortUrl = item.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
            const text = el('span', 'nt-recent-text');
            text.append(el('span', 'nt-recent-title', item.title || hostOf(item.url) || shortUrl), el('span', 'nt-recent-url', shortUrl));

            button.append(iconBox, text);
            button.addEventListener('click', e => nav(item.url, e.ctrlKey || e.metaKey));
            button.addEventListener('auxclick', e => {
                if (e.button !== 1) return;
                e.preventDefault();
                nav(item.url, true);
            });

            const remove = el('button', 'nt-recent-x');
            remove.type = 'button';
            remove.title = 'Remove from history';
            remove.setAttribute('aria-label', `Remove ${item.title || shortUrl} from history`);
            remove.append(icon('fa-solid fa-xmark'));
            remove.addEventListener('click', () => {
                writeJSON(HISTORY_KEY, readJSON(HISTORY_KEY, []).filter(entry => entry?.url !== item.url));
                renderRecent();
            });

            li.append(button, el('span', 'nt-recent-time', relativeTime(item.timestamp)), remove);
            return li;
        }));
    }

    function bindRecent() {
        const clear = $('clear-recent');
        let armTimer = null;
        clear.addEventListener('click', () => {
            if (!clear.classList.contains('is-armed')) {
                clear.classList.add('is-armed');
                clear.textContent = 'Clear all?';
                armTimer = setTimeout(() => {
                    clear.classList.remove('is-armed');
                    clear.textContent = 'Clear';
                }, 3000);
                return;
            }
            clearTimeout(armTimer);
            clear.classList.remove('is-armed');
            clear.textContent = 'Clear';
            localStorage.removeItem(HISTORY_KEY);
            renderRecent();
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        window.Settings?.apply?.();
        clock();
        greet();
        bindSearch();
        bindShortcuts();
        bindRecent();
        renderShortcuts();
        renderRecent();

        window.addEventListener('storage', e => {
            if ([null, HISTORY_KEY, 'phantom_settings', 'browsing_history_enabled'].includes(e.key)) renderRecent();
            if ([null, SHORTCUTS_KEY, HIDDEN_KEY].includes(e.key)) renderShortcuts();
        });
    });
})();
