(() => {
    'use strict';

    const DEFAULT_WORKER = 'https://cloudmoon.leelive2021.workers.dev/';
    const API_HOSTS = ['https://api.prod.cloudmoonapp.com', 'https://api.cloudmoon.cloudbatata.com'];
    const KEYS = {
        seen: 'cloud_instructions_seen',
        catalog: 'cloud_catalog_v1',
        recent: 'cloud_recent',
        list: 'cloud_list',
        shots: 'cloud_shots'
    };
    const CATALOG_TTL = 60 * 60 * 1000;
    const HERO_INTERVAL = 9000;
    const SLOW_AFTER = 20000;
    const ROW_LIMIT = 24;
    const CATEGORY_ROWS = [
        ['action', 'action'],
        ['anime', 'anime'],
        ['rpg', 'rpgs'],
        ['strategy', 'big brain stuff'],
        ['shooter', 'shooters'],
        ['casual', 'casual'],
        ['simulation', 'simulators'],
        ['sports&racing', 'sports & racing'],
        ['sandbox', 'sandbox'],
        ['tower_defense', 'tower defense']
    ];

    const $ = (id) => document.getElementById(id);

    const store = {
        get(key, fallback) {
            try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
        },
        set(key, value) {
            try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
        }
    };

    const idList = (key) => {
        const value = store.get(key, []);
        return Array.isArray(value) ? value.filter(id => typeof id === 'string') : [];
    };

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    const icon = (name) => {
        const node = el('i', 'fa-solid ' + name);
        node.setAttribute('aria-hidden', 'true');
        return node;
    };

    const fold = (value) => String(value).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

    const categoryLabel = (key) => key === 'rpg' || key === 'moba' || key === 'mmorpg'
        ? key.toUpperCase()
        : key.replace(/[_]/g, ' ').replace(/&/g, ' & ');

    let base = null;
    try {
        const url = new URL(window.SITE_CONFIG?.cloudmoonUrl || DEFAULT_WORKER, window.location.href);
        if (!/^https?:$/.test(url.protocol)) throw new Error('bad protocol');
        if (!url.pathname.endsWith('/')) url.pathname += '/';
        base = url;
    } catch {
        base = null;
    }

    const proxied = (url) => new URL('proxy/' + encodeURIComponent(url), base).href;

    function playUrl(game) {
        const url = new URL(base);
        if (game) url.searchParams.set('game', game.id);
        return url.href;
    }

    async function fetchApi(path) {
        let lastError;
        for (const host of API_HOSTS) {
            try {
                const response = await fetch(proxied(host + path), { signal: AbortSignal.timeout(15000) });
                if (!response.ok) throw new Error('http ' + response.status);
                const body = await response.json();
                if (body.code !== 0 || !body.data) throw new Error('api ' + body.code);
                return body.data;
            } catch (error) {
                lastError = error;
            }
        }
        throw lastError;
    }

    const state = {
        games: [],
        byId: new Map(),
        tab: 'games',
        query: '',
        category: ''
    };

    const isApp = (game) => game.cats.includes('apps');

    // "high::<package>" Pro copies share titles and load headerless, so only the standard entry shows.
    function setCatalog(list) {
        const ids = new Set(list.map(game => game.id));
        state.games = list.filter(game => !(game.id.startsWith('high::') && ids.has(game.id.slice(6))));
        state.byId = new Map(state.games.map(game => [game.id, game]));
    }

    function normalize(list) {
        return list
            .filter(item => item && typeof item.package_name === 'string' && typeof item.title === 'string')
            .map(item => ({
                id: item.package_name,
                title: item.title,
                img: /^https:\/\//.test(item.icon_url) ? item.icon_url : '',
                cats: Array.isArray(item.categories) ? item.categories.filter(c => typeof c === 'string') : [],
                ok: item.status === 1,
                released: Number(item.released_at) || 0
            }));
    }


    async function ping() {
        const button = $('cg-status');
        const text = $('cg-status-text');
        button.dataset.state = 'checking';
        text.textContent = 'checking cloudmoon';
        let online = false;
        try {
            const response = await fetch(new URL('favicon.ico', base), { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(10000) });
            online = response.status < 500;
        } catch {
            online = false;
        }
        button.dataset.state = online ? 'online' : 'down';
        text.textContent = online ? 'cloudmoon is up' : "can't reach cloudmoon";
        return online;
    }


    function loadIcon(img, game, holder) {
        const fail = () => {
            img.remove();
            holder.prepend(el('span', 'cg-card-letter', [...game.title][0] || '?'));
        };
        if (!game.img) return fail();
        img.addEventListener('error', () => {
            if (img.dataset.proxied || !base) return fail();
            img.dataset.proxied = '1';
            img.src = proxied(game.img);
        });
        img.src = game.img;
    }

    function pinButton(game) {
        const button = el('button', 'cg-card-pin');
        button.type = 'button';
        paintPin(button, idList(KEYS.list).includes(game.id), game);
        button.addEventListener('click', () => togglePin(game));
        return button;
    }

    function paintPin(button, on, game) {
        const label = (on ? 'Remove ' : 'Add ') + game.title + (on ? ' from my list' : ' to my list');
        button.classList.toggle('is-on', on);
        button.title = on ? 'Remove from my list' : 'Add to my list';
        button.setAttribute('aria-label', label);
        button.setAttribute('aria-pressed', String(on));
        button.replaceChildren(icon(on ? 'fa-check' : 'fa-plus'));
    }

    function card(game) {
        const wrap = el('div', 'cg-card' + (game.ok ? '' : ' is-down'));
        wrap.dataset.id = game.id;

        const main = el('button', 'cg-card-main');
        main.type = 'button';
        main.title = game.title;

        const art = el('span', 'cg-card-art');
        const img = el('img');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        art.appendChild(img);
        loadIcon(img, game, art);
        if (game.ok) {
            const play = el('span', 'cg-card-play');
            play.appendChild(icon('fa-play'));
            art.appendChild(play);
        } else {
            art.appendChild(el('span', 'cg-card-badge', 'maintenance'));
        }

        const category = game.cats.find(c => c !== 'role_playing');
        main.append(art, el('span', 'cg-card-title', game.title), el('span', 'cg-card-meta', category ? categoryLabel(category) : 'cloud'));
        main.addEventListener('click', () => launch(game));

        wrap.append(main, pinButton(game));
        return wrap;
    }

    function togglePin(game) {
        const list = idList(KEYS.list);
        const on = !list.includes(game.id);
        store.set(KEYS.list, on ? [game.id, ...list].slice(0, 60) : list.filter(id => id !== game.id));
        document.querySelectorAll('.cg-card').forEach(node => {
            if (node.dataset.id !== game.id) return;
            const button = node.querySelector('.cg-card-pin');
            if (button) paintPin(button, on, game);
        });
        refreshPersonalRows();
        paintHeroList();
    }


    function row(key, title, games, onAll) {
        const section = el('section', 'cg-row');
        section.dataset.row = key;

        const head = el('div', 'cg-row-head');
        head.appendChild(el('h2', '', title));
        if (onAll) {
            const all = el('button', 'cg-row-all', 'see all ');
            all.type = 'button';
            all.appendChild(icon('fa-chevron-right'));
            all.addEventListener('click', onAll);
            head.appendChild(all);
        }

        const wrap = el('div', 'cg-row-wrap');
        const track = el('div', 'cg-track');
        games.forEach(game => track.appendChild(card(game)));

        const arrows = [-1, 1].map(direction => {
            const arrow = el('button', 'cg-row-arrow ' + (direction < 0 ? 'is-left' : 'is-right'));
            arrow.type = 'button';
            arrow.tabIndex = -1;
            arrow.setAttribute('aria-label', direction < 0 ? 'Scroll left' : 'Scroll right');
            arrow.appendChild(icon(direction < 0 ? 'fa-chevron-left' : 'fa-chevron-right'));
            arrow.addEventListener('click', () => track.scrollBy({ left: direction * track.clientWidth * 0.85, behavior: 'smooth' }));
            return arrow;
        });

        // Rows can render from cache at parse time, before deferred utils.js, so bind on first use.
        let rail = null;
        const sync = () => (rail ||= window.PhantomUtils?.bindRail?.(section, track, 4))?.();
        section.addEventListener('pointerenter', sync);
        document.addEventListener('DOMContentLoaded', sync, { once: true });

        wrap.append(arrows[0], track, arrows[1]);
        section.append(head, wrap);
        return section;
    }

    const pick = (ids) => ids.map(id => state.byId.get(id)).filter(Boolean);

    function refreshPersonalRows() {
        const browse = $('cg-browse');
        browse.querySelectorAll('[data-row="recent"], [data-row="list"]').forEach(node => node.remove());
        if (state.tab !== 'games' || !state.games.length) return;
        const rows = [];
        const recent = pick(idList(KEYS.recent));
        const list = pick(idList(KEYS.list));
        if (recent.length) rows.push(row('recent', 'jump back in', recent));
        if (list.length) rows.push(row('list', 'my list', list));
        browse.prepend(...rows);
    }

    function footerNote() {
        const note = el('div', 'cg-foot');
        note.appendChild(el('p', '', 'not here? cloudmoon has its own shelves.'));
        const button = el('button', 'cg-btn is-ghost is-small', 'Open CloudMoon');
        button.type = 'button';
        button.addEventListener('click', () => launch(null));
        note.appendChild(button);
        return note;
    }

    function renderSkeleton() {
        const browse = $('cg-browse');
        browse.replaceChildren(...[0, 1].map(() => {
            const section = el('section', 'cg-row');
            const head = el('div', 'cg-row-head');
            head.appendChild(el('span', 'cg-skel cg-skel-head'));
            const track = el('div', 'cg-track');
            for (let i = 0; i < 12; i++) {
                const item = el('div', 'cg-card');
                item.append(el('span', 'cg-card-art cg-skel'), el('span', 'cg-card-title cg-skel'), el('span', 'cg-card-meta cg-skel'));
                track.appendChild(item);
            }
            section.append(head, track);
            return section;
        }));
    }

    function errorBox(message, actions) {
        const box = el('div', 'cg-empty');
        box.append(icon('fa-cloud'), el('p', '', message));
        const buttons = el('div', 'cg-empty-actions');
        actions.forEach(([label, handler, primary]) => {
            const button = el('button', 'cg-btn is-small ' + (primary ? 'is-primary' : 'is-ghost'), label);
            button.type = 'button';
            button.addEventListener('click', handler);
            buttons.appendChild(button);
        });
        box.appendChild(buttons);
        return box;
    }

    function renderBrowse() {
        const browse = $('cg-browse');
        const games = state.games.filter(game => !isApp(game));

        if (state.tab === 'apps') {
            const grid = el('div', 'cg-grid is-inline');
            state.games.filter(isApp).forEach(game => grid.appendChild(card(game)));
            browse.replaceChildren(grid, footerNote());
            return;
        }

        const rows = [];
        rows.push(row('top', 'popular', games.slice(0, ROW_LIMIT)));

        const now = Date.now();
        const fresh = games.filter(g => g.released && g.released <= now).sort((a, b) => b.released - a.released);
        if (fresh.length) rows.push(row('new', 'fresh off the server', fresh.slice(0, ROW_LIMIT)));

        CATEGORY_ROWS.forEach(([key, title]) => {
            const matches = games.filter(g => g.cats.includes(key));
            if (matches.length < 5) return;
            rows.push(row(key, title, matches.slice(0, ROW_LIMIT), () => setCategory(key)));
        });

        browse.replaceChildren(...rows, footerNote());
        refreshPersonalRows();
    }


    function score(game, query) {
        const title = fold(game.title);
        const compact = title.replace(/ /g, '');
        const needle = query.replace(/ /g, '');
        if (title.startsWith(query)) return 0;
        if ((' ' + title).includes(' ' + query)) return 1;
        if (compact.includes(needle)) return 2;
        if (needle.length > 1 && title.split(' ').map(word => word[0]).join('').startsWith(needle)) return 3;
        if (game.cats.some(c => fold(c).startsWith(query))) return 4;
        return -1;
    }

    function results() {
        const query = fold(state.query);
        if (query) {
            return state.games
                .map((game, index) => ({ game, index, rank: score(game, query) }))
                .filter(entry => entry.rank >= 0)
                .sort((a, b) => a.rank - b.rank || a.index - b.index)
                .map(entry => entry.game);
        }
        return state.games.filter(game => game.cats.includes(state.category) && isApp(game) === (state.tab === 'apps'));
    }

    function renderView() {
        const gridMode = Boolean(state.query.trim() || state.category);
        $('cg').classList.toggle('is-grid', gridMode);
        syncHero();
        $('cg-gridview').hidden = !gridMode;
        if (!gridMode) return;

        const grid = $('cg-grid');
        const title = $('cg-grid-title');
        if (!state.games.length) {
            title.textContent = 'search';
            grid.replaceChildren(errorBox("the game list isn't loaded, so there's nothing to search yet.", [['Retry', loadCatalog, true]]));
            return;
        }

        const found = results();
        const label = state.query.trim() ? `"${state.query.trim()}"` : categoryLabel(state.category);
        title.textContent = `${label} · ${found.length}`;
        if (found.length) {
            grid.replaceChildren(...found.map(card));
        } else {
            grid.replaceChildren(errorBox('nothing by that name. try fewer letters, or look inside cloudmoon.', [
                ['Clear search', clearFilters, true],
                ['Open CloudMoon', () => launch(null), false]
            ]));
        }
    }

    function setCategory(key) {
        state.category = key;
        state.query = '';
        $('cg-search').value = '';
        $('cg-category').value = key;
        renderView();
        window.scrollTo({ top: 0 });
    }

    function clearFilters() {
        state.category = '';
        state.query = '';
        $('cg-search').value = '';
        $('cg-category').value = '';
        renderView();
    }

    function fillCategories() {
        const counts = new Map();
        state.games.filter(g => isApp(g) === (state.tab === 'apps')).forEach(game => {
            game.cats.forEach(c => {
                if (c !== 'apps' && c !== 'role_playing') counts.set(c, (counts.get(c) || 0) + 1);
            });
        });
        const select = $('cg-category');
        const options = [...counts]
            .filter(([, count]) => count >= 4)
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([key, count]) => new Option(`${categoryLabel(key)} (${count})`, key));
        select.replaceChildren(new Option('Categories', ''), ...options);
        select.value = state.category;
    }


    const hero = {
        slides: [],
        index: 0,
        timer: 0,
        layer: 0,
        token: 0,
        hovered: false,
        remaining: HERO_INTERVAL,
        startedAt: 0,
        shots: new Map()
    };
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function isLandscape(src) {
        return new Promise(resolve => {
            const img = new Image();
            img.referrerPolicy = 'no-referrer';
            const timer = setTimeout(() => resolve(false), 6000);
            img.onload = () => { clearTimeout(timer); resolve(img.naturalWidth > img.naturalHeight); };
            img.onerror = () => { clearTimeout(timer); resolve(false); };
            img.src = src;
        });
    }

    async function screenshot(game) {
        const cached = store.get(KEYS.shots, {})[game.id];
        if (cached && await isLandscape(cached)) return cached;
        try {
            const data = await fetchApi('/game/info?pkg=' + encodeURIComponent(game.id));
            const shots = [...new Set(data.i18n?.screenshots || [])]
                .filter(shot => typeof shot === 'string' && shot.startsWith('https://'));
            for (const shot of shots.slice(0, 4)) {
                const large = shot.replace(/=w\d+-h\d+(-rw)?$/, '=w1280-h720-rw');
                if (!await isLandscape(large)) continue;
                store.set(KEYS.shots, { ...store.get(KEYS.shots, {}), [game.id]: large });
                return large;
            }
        } catch {
            return '';
        }
        return '';
    }

    function paintHeroList() {
        const game = hero.slides[hero.index];
        const button = $('cg-hero-list');
        button.hidden = !game;
        if (!game) return;
        const on = idList(KEYS.list).includes(game.id);
        button.classList.toggle('is-on', on);
        button.setAttribute('aria-pressed', String(on));
        button.querySelector('i').className = 'fa-solid ' + (on ? 'fa-check' : 'fa-plus');
    }

    function slideShot(game) {
        if (!hero.shots.has(game.id)) hero.shots.set(game.id, screenshot(game));
        return hero.shots.get(game.id);
    }

    async function showSlide(index, first = false) {
        const token = ++hero.token;
        clearTimeout(hero.timer);
        hero.timer = 0;
        const game = hero.slides[index];
        if (!game) return;

        const shot = await slideShot(game);
        if (token !== hero.token) return;
        const loaded = Boolean(shot);
        const section = $('cg-hero');

        const apply = () => {
            if (token !== hero.token) return;
            const art = $('cg-hero-icon');
            art.hidden = loaded || !game.img;
            if (!art.hidden) art.src = game.img;
            const recent = idList(KEYS.recent)[0] === game.id;
            $('cg-hero-title').textContent = game.title;
            const meta = [recent ? 'you played this last' : '', ...game.cats.filter(c => c !== 'role_playing').slice(0, 3).map(categoryLabel)].filter(Boolean);
            $('cg-hero-meta').replaceChildren(...meta.map(text => el('span', 'cg-chip', text)));
            $('cg-hero-play-label').textContent = recent ? 'Jump back in' : 'Play';
            paintHeroList();
            section.classList.remove('is-swapping', 'is-loading');
        };

        hero.index = index;
        section.classList.toggle('no-art', !loaded);
        const images = section.querySelectorAll('.cg-hero-img');
        hero.layer = 1 - hero.layer;
        if (loaded) images[hero.layer].src = shot;
        images.forEach((img, i) => img.classList.toggle('is-active', loaded && i === hero.layer));
        $('cg-hero-pager').querySelectorAll('button').forEach((dot, i) => {
            dot.classList.toggle('is-active', i === index);
            dot.setAttribute('aria-current', String(i === index));
        });
        if (first || reducedMotion.matches) apply();
        else { section.classList.add('is-swapping'); setTimeout(apply, 220); }
        syncHero(true);
    }

    function syncHero(restart = false) {
        const section = $('cg-hero');
        const busy = player.open || $('cg').classList.contains('is-grid');
        const paused = hero.hovered || document.hidden || busy || hero.slides.length < 2;
        section.classList.toggle('is-paused', paused);
        section.classList.toggle('is-static', hero.slides.length < 2);
        if (restart) { clearTimeout(hero.timer); hero.timer = 0; hero.remaining = HERO_INTERVAL; }
        if (paused) {
            if (hero.timer) {
                clearTimeout(hero.timer);
                hero.timer = 0;
                hero.remaining = Math.max(0, hero.remaining - (Date.now() - hero.startedAt));
            }
            return;
        }
        if (!hero.timer) {
            hero.startedAt = Date.now();
            hero.timer = setTimeout(() => { hero.timer = 0; showSlide((hero.index + 1) % hero.slides.length); }, hero.remaining);
        }
    }

    function setupHero() {
        const playable = state.games.filter(g => g.ok && !isApp(g));
        const last = state.byId.get(idList(KEYS.recent)[0]);
        hero.slides = [...new Set([last, ...playable.slice(0, 5)].filter(Boolean))].slice(0, 5);
        hero.index = 0;
        hero.slides.forEach(slideShot);
        const pager = $('cg-hero-pager');
        pager.replaceChildren(...hero.slides.map((game, i) => {
            const dot = el('button', 'cg-pager-dot');
            dot.type = 'button';
            dot.setAttribute('aria-label', 'Show ' + game.title);
            dot.addEventListener('click', () => showSlide(i));
            return dot;
        }));
        if (hero.slides.length) showSlide(0, true);
        else genericHero();
    }

    function genericHero() {
        hero.token++;
        clearTimeout(hero.timer);
        hero.slides = [];
        const section = $('cg-hero');
        section.classList.remove('is-loading');
        section.classList.add('no-art');
        $('cg-hero-icon').hidden = true;
        $('cg-hero-title').textContent = 'play big games. download nothing.';
        $('cg-hero-meta').replaceChildren();
        $('cg-hero-play-label').textContent = 'Open CloudMoon';
        $('cg-hero-pager').replaceChildren();
        paintHeroList();
    }


    function renderCatalog() {
        fillCategories();
        renderBrowse();
        renderView();
        setupHero();
    }

    async function loadCatalog() {
        const cached = store.get(KEYS.catalog, null);
        const usable = Array.isArray(cached?.list) && cached.list.length > 0;
        if (usable && !state.games.length) {
            setCatalog(cached.list);
            renderCatalog();
            if (Date.now() - cached.at < CATALOG_TTL) return;
        }

        if (!state.games.length) {
            $('cg-hero').classList.add('is-loading');
            renderSkeleton();
        }

        try {
            const data = await fetchApi('/game/guest_list');
            const list = normalize(Array.isArray(data.list) ? data.list : []);
            if (!list.length) throw new Error('empty catalog');
            store.set(KEYS.catalog, { at: Date.now(), list });
            const before = JSON.stringify(state.games);
            setCatalog(list);
            if (JSON.stringify(state.games) !== before) renderCatalog();
        } catch {
            if (state.games.length) return;
            genericHero();
            $('cg-browse').replaceChildren(errorBox("the game list didn't load. check your connection and retry. cloudmoon itself may still work.", [
                ['Retry', () => { ping(); loadCatalog(); }, true],
                ['Open CloudMoon', () => launch(null), false]
            ]));
            renderView();
        }
    }


    const help = { pending: null, opener: null };

    function openHelp(then) {
        const modal = $('cloud-instructions-modal');
        help.pending = then || null;
        help.opener = document.activeElement;
        $('close-instructions-modal').textContent = then ? 'got it, play' : 'got it';
        modal.hidden = false;
        requestAnimationFrame(() => {
            modal.classList.add('active');
            $('close-instructions-modal').focus();
        });
    }

    function closeHelp(confirmed) {
        const modal = $('cloud-instructions-modal');
        if (modal.hidden) return;
        const then = help.pending;
        help.pending = null;
        modal.classList.remove('active');
        modal.hidden = true;
        if (confirmed) store.set(KEYS.seen, 1);
        help.opener?.focus?.();
        if (confirmed) then?.();
    }


    const player = {
        open: false,
        game: null,
        frame: null,
        attempt: 0,
        slowTimer: 0,
        confirmTimer: 0,
        loadedAt: 0,
        opener: null
    };

    function overlay(mode, title, text) {
        const node = $('cg-overlay');
        node.dataset.state = mode;
        node.hidden = mode === 'ready';
        $('cg-overlay-title').textContent = title || '';
        $('cg-overlay-text').textContent = text || '';
    }

    function mountFrame() {
        const attempt = ++player.attempt;
        const game = player.game;
        const name = game ? game.title : 'cloudmoon';
        player.frame?.remove();
        clearTimeout(player.slowTimer);
        player.loadedAt = 0;
        let unreachable = false;

        overlay('loading', `warming up ${name}`, 'first load can take a few seconds.');

        const frame = el('iframe', 'cg-frame');
        frame.title = name;
        frame.setAttribute('allow', 'gamepad *; microphone *; clipboard-read; clipboard-write; display-capture; fullscreen');
        frame.allowFullscreen = true;
        frame.referrerPolicy = 'no-referrer-when-downgrade';
        frame.src = playUrl(game);
        frame.addEventListener('load', () => {
            if (attempt !== player.attempt || unreachable) return;
            clearTimeout(player.slowTimer);
            player.loadedAt = Date.now();
            overlay('ready');
            frame.focus();
        });
        player.frame = frame;
        $('cg-stage').prepend(frame);

        player.slowTimer = setTimeout(() => {
            if (attempt !== player.attempt) return;
            overlay('slow', 'still loading', 'the network might be slow or blocking it. retry, or open it in a new tab (top right).');
        }, SLOW_AFTER);

        // iframes don't report network failures, so a separate ping decides whether to show the error.
        ping().then(online => {
            if (online || attempt !== player.attempt) return;
            unreachable = true;
            clearTimeout(player.slowTimer);
            overlay('error', "can't reach cloudmoon", 'your network may be blocking it, or it is down. retry in a minute.');
        });
    }

    function startPlayer(game) {
        player.open = true;
        syncHero();
        player.game = game;
        player.opener = document.activeElement;
        if (game) {
            store.set(KEYS.recent, [game.id, ...idList(KEYS.recent).filter(id => id !== game.id)].slice(0, 12));
        }
        $('cg-player-title').textContent = game ? game.title : 'CloudMoon';
        $('cg-player-newtab').href = playUrl(game);
        $('cg-player').hidden = false;
        document.body.classList.add('cg-locked');
        $('cg').inert = true;
        mountFrame();
        $('cg-player-exit').focus();
    }

    function launch(game) {
        if (!base) {
            window.Notify?.error?.('cloud', 'cloud gaming is not configured correctly.');
            return;
        }
        if (game && !game.ok) {
            window.Notify?.info?.('cloud', `${game.title} is down for maintenance. try another one.`);
            return;
        }
        if (store.get(KEYS.seen, 0)) startPlayer(game);
        else openHelp(() => startPlayer(game));
    }

    function resetExit() {
        clearTimeout(player.confirmTimer);
        const button = $('cg-player-exit');
        button.classList.remove('is-confirm');
        button.querySelector('span').textContent = 'Exit';
    }

    function closePlayer() {
        const button = $('cg-player-exit');
        const inSession = player.loadedAt && Date.now() - player.loadedAt > 30000;
        if (inSession && !button.classList.contains('is-confirm')) {
            button.classList.add('is-confirm');
            button.querySelector('span').textContent = 'End session?';
            player.confirmTimer = setTimeout(resetExit, 3500);
            return;
        }
        resetExit();
        player.attempt++;
        player.open = false;
        syncHero();
        clearTimeout(player.slowTimer);
        player.frame?.remove();
        player.frame = null;
        if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
        $('cg-player').hidden = true;
        $('cg').inert = false;
        document.body.classList.remove('cg-locked');
        refreshPersonalRows();
        if (player.opener?.isConnected) player.opener.focus();
    }


    function init() {
        $('open-instructions-modal').addEventListener('click', () => openHelp());
        $('cg-player-help').addEventListener('click', () => openHelp());
        $('close-instructions-modal').addEventListener('click', () => closeHelp(true));
        const modal = $('cloud-instructions-modal');
        modal.addEventListener('click', event => { if (event.target === modal) closeHelp(false); });
        modal.addEventListener('keydown', event => {
            if (event.key === 'Tab') {
                event.preventDefault();
                $('close-instructions-modal').focus();
            }
        });

        if (!base) {
            genericHero();
            $('cg-status').dataset.state = 'down';
            $('cg-status-text').textContent = 'not configured';
            $('cg-browse').replaceChildren(errorBox('cloud gaming is not configured correctly. whoever runs this copy needs to fix cloudmoonUrl in config.js.', []));
            return;
        }

        $('cg-status').addEventListener('click', ping);
        $('cg-player-exit').addEventListener('click', closePlayer);
        $('cg-player-reload').addEventListener('click', mountFrame);
        $('cg-overlay-retry').addEventListener('click', mountFrame);
        $('cg-overlay-dismiss').addEventListener('click', () => {
            clearTimeout(player.slowTimer);
            overlay('ready');
            player.frame?.focus();
        });
        $('cg-player-full').addEventListener('click', () => {
            const stage = $('cg-stage');
            if (!stage.requestFullscreen) {
                window.Notify?.info?.('cloud', "fullscreen isn't available here. open it in a new tab instead.");
                return;
            }
            stage.requestFullscreen().then(() => player.frame?.focus()).catch(() => {
                window.Notify?.info?.('cloud', 'the browser refused fullscreen. try again.');
            });
        });

        $('cg-hero-play').addEventListener('click', () => launch(hero.slides[hero.index] || null));
        $('cg-hero-list').addEventListener('click', () => {
            const game = hero.slides[hero.index];
            if (game) togglePin(game);
        });
        $('cg-hero-icon').addEventListener('error', event => { event.target.hidden = true; });
        const content = document.querySelector('.cg-hero-content');
        content.addEventListener('pointerenter', () => { hero.hovered = true; syncHero(); });
        content.addEventListener('pointerleave', () => { hero.hovered = false; syncHero(); });
        document.addEventListener('visibilitychange', () => syncHero());

        $('cg-seg').addEventListener('click', event => {
            const button = event.target.closest('[data-tab]');
            if (!button) return;
            state.tab = button.dataset.tab;
            $('cg-seg').querySelectorAll('button').forEach(node => {
                node.classList.toggle('is-active', node === button);
                node.setAttribute('aria-pressed', String(node === button));
            });
            clearFilters();
            if (!state.games.length) return;
            fillCategories();
            renderBrowse();
        });

        const search = $('cg-search');
        let debounce = 0;
        search.addEventListener('input', () => {
            clearTimeout(debounce);
            debounce = setTimeout(() => {
                state.query = search.value;
                state.category = '';
                $('cg-category').value = '';
                renderView();
            }, 80);
        });
        search.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                clearTimeout(debounce);
                clearFilters();
                search.blur();
            } else if (event.key === 'Enter') {
                clearTimeout(debounce);
                state.query = search.value;
                state.category = '';
                renderView();
                if (fold(state.query)) {
                    const [first] = results();
                    if (first) launch(first);
                }
            }
        });

        $('cg-category').addEventListener('change', event => setCategory(event.target.value));
        $('cg-grid-back').addEventListener('click', clearFilters);
        $('cg-random').addEventListener('click', () => {
            const pool = state.games.filter(g => g.ok && isApp(g) === (state.tab === 'apps'));
            launch(pool.length ? pool[Math.floor(Math.random() * pool.length)] : null);
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                if (!$('cloud-instructions-modal').hidden) closeHelp(false);
                return;
            }
            if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || player.open) return;
            if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable) return;
            event.preventDefault();
            search.focus();
        });

        ping();
        loadCatalog();
    }

    init();
})();
