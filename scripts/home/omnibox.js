(function () {
    const home = window.PhantomHome;
    const box = document.getElementById('omnibox');
    const input = document.getElementById('search-input');
    const list = document.getElementById('omnibox-results');
    const panel = box.querySelector('.suggestions');
    const hint = document.getElementById('completion');
    const help = document.getElementById('complete-hint');
    const close = document.getElementById('dismiss-search');
    const TMDB_KEY = '2713804610e1e236b1cf44bfac3a7776';
    const movies = new Map();
    const aliases = { yt: 'YouTube', ig: 'Instagram', twitter: 'X', gh: 'GitHub', tt: 'TikTok', gpt: 'ChatGPT' };
    const sites = (window.PhantomSites || []).map(site => ({
        title: site.name, sub: new URL(site.url).hostname.replace(/^www\./, ''),
        icon: site.icon.includes(' ') ? site.icon : `fa-solid ${site.icon}`,
        href: home.discover(site.url), kind: 'site', featured: site.featured
    }));
    let items = [], active = -1, selectedHref, suffix, timer, controller, generation = 0;

    function address(query) {
        if (/\s/.test(query)) return null;
        try {
            const url = new URL(/^https?:\/\//i.test(query) ? query : `https://${query}`);
            return /\.[a-z]{2,}$/i.test(url.hostname) ? url : null;
        } catch { return null; }
    }

    function websites(query) {
        const prefix = query.toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, '');
        if (!prefix) return [];
        return sites.filter(site => site.sub.startsWith(prefix) || site.title.toLowerCase().startsWith(prefix)
            || aliases[prefix] === site.title).sort((a, b) => Number(b.sub.startsWith(prefix)) - Number(a.sub.startsWith(prefix))).slice(0, 3);
    }

    function matchGames(games, query) {
        const key = window.Gloader.normalize(query);
        if (key.length < 2) return [];
        const matches = [];
        for (const game of games) {
            const name = game.normalized || window.Gloader.normalize(game.name);
            const pos = name.indexOf(key);
            if (pos < 0 || !game.url) continue;
            matches.push({ game, score: (pos === 0 ? 0 : 1000) + name.length });
        }
        return matches.sort((a, b) => a.score - b.score).slice(0, 4).map(match => home.gameItem(match.game));
    }

    async function matchMedia(query, signal) {
        const params = new URLSearchParams({ api_key: TMDB_KEY, include_adult: false, query });
        const response = await fetch(`https://api.themoviedb.org/3/search/multi?${params}`, { signal });
        if (!response.ok) return [];
        const { results } = await response.json();
        const matches = results.filter(r => ['movie', 'tv'].includes(r.media_type) && (r.title || r.name)).slice(0, 4).map(data => {
            const type = data.media_type;
            const title = data.title || data.name;
            const year = (data.release_date || data.first_air_date || '').slice(0, 4);
            const poster = size => data.poster_path ? `https://image.tmdb.org/t/p/w${size}${data.poster_path}` : '';
            const page = new URLSearchParams({ type, id: data.id, title, img: poster(342) });
            if (type === 'tv') { page.set('season', 1); page.set('episode', 1); }
            return { kind: 'media', title, sub: [type === 'tv' ? 'Series' : 'Movie', year].filter(Boolean).join(' · '),
                icon: 'fa-solid fa-film', img: poster(92), href: `pages/player.html?${page}`, data };
        });
        if (movies.size >= 50) movies.delete(movies.keys().next().value);
        movies.set(query, matches);
        return matches;
    }

    function option(item, index) {
        const link = document.createElement('a');
        link.href = item.href;
        link.id = `omni-opt-${index}`;
        link.dataset.index = index;
        link.dataset.kind = item.kind;
        link.tabIndex = -1;
        link.setAttribute('role', 'option');
        const title = document.createElement('strong');
        title.textContent = item.title;
        const sub = document.createElement('span');
        sub.textContent = item.sub;
        link.append(home.thumbnail(item), title, sub);
        return link;
    }

    function complete() {
        const site = items[active];
        const text = input.value;
        const prefix = text.replace(/^(https?:\/\/)?(www\.)?/i, '');
        suffix = site?.kind === 'site' && prefix && site.sub.startsWith(prefix.toLowerCase())
            && input.selectionStart === text.length && !input.scrollLeft ? site.sub.slice(prefix.length) : '';
        hint.replaceChildren();
        help.hidden = !suffix;
        if (!suffix) return;
        const typed = document.createElement('span');
        typed.textContent = text;
        hint.append(typed, suffix);
    }

    function select(index, navigate = false) {
        active = index;
        if (navigate) selectedHref = items[index]?.href;
        list.querySelectorAll('[role=option]').forEach((el, i) => el.setAttribute('aria-selected', String(i === active)));
        if (active < 0) input.removeAttribute('aria-activedescendant');
        else {
            const id = `omni-opt-${active}`;
            input.setAttribute('aria-activedescendant', id);
            const el = document.getElementById(id);
            const { top, bottom } = el.getBoundingClientRect();
            const bounds = list.getBoundingClientRect();
            if (top < bounds.top) list.scrollTop += top - bounds.top - 6;
            if (bottom > bounds.bottom) list.scrollTop += bottom - bounds.bottom + 6;
        }
        complete();
    }

    function render(groups, initial = 0) {
        items = [];
        const content = document.createDocumentFragment();
        for (const [label, rows] of groups) {
            if (!rows.length) continue;
            const group = document.createElement('div');
            if (label) {
                group.setAttribute('role', 'group');
                group.setAttribute('aria-label', label);
                const title = document.createElement('h3');
                title.textContent = label;
                group.append(title);
            }
            if (label === 'Popular sites') group.className = 'quick-sites';
            for (const item of rows) {
                group.append(option(item, items.length));
                items.push(item);
            }
            content.append(group);
        }
        list.replaceChildren(content);
        const choice = items.findIndex(item => item.href === selectedHref);
        select(choice >= 0 ? choice : initial);
    }

    function position() {
        if (panel.hidden) return;
        const view = window.visualViewport;
        const height = view?.height || innerHeight;
        const origin = box.parentElement.getBoundingClientRect().bottom - box.offsetHeight - (view?.offsetTop || 0);
        const top = Math.max(12, (document.getElementById('topbar-container')?.offsetHeight || 0) + 12 - (view?.offsetTop || 0), Math.min(origin, height - Math.min(436, height * 0.78)));
        box.style.setProperty('--lift', `${top - origin}px`);
        panel.style.maxHeight = `${Math.max(96, height - top - box.offsetHeight - 16)}px`;
    }

    function cancel() {
        generation++;
        clearTimeout(timer);
        controller?.abort();
    }

    function dismiss() {
        cancel();
        panel.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        document.body.classList.remove('searching');
        box.style.removeProperty('--lift');
        hint.replaceChildren();
        items = [];
        if (box.contains(document.activeElement)) document.activeElement.blur();
    }

    function update() {
        cancel();
        const version = generation;
        const query = input.value.trim();
        selectedHref = null;
        list.scrollTop = 0;
        panel.hidden = false;
        document.body.classList.add('searching');
        input.setAttribute('aria-expanded', 'true');
        close.setAttribute('aria-label', input.value ? 'Clear search' : 'Close search');
        position();
        if (!query) {
            const recent = home.recents().map(item => ({ ...item, sub: [item.sub, window.GameStats.timeAgo(item.time)].filter(Boolean).join(' · ') }));
            return render([['Popular sites', sites.filter(site => site.featured)], ['Recent', recent]], -1);
        }

        const url = address(query);
        const engine = window.Settings?.get('searchEngine') || 'https://www.bing.com/search?q=';
        const web = { kind: 'web', icon: 'fa-solid fa-magnifying-glass', title: query, sub: 'Search the web', href: home.discover(engine + encodeURIComponent(query)) };
        const destinations = websites(query);
        if (url) {
            const host = url.hostname.replace(/^www\./, '');
            if (destinations[0]?.sub === host) destinations.shift();
            destinations.unshift({ kind: 'url', icon: 'fa-solid fa-globe', title: query, sub: 'Open in Discover', href: home.discover(url.href) });
        }
        let games = [], media = movies.get(query) || [];
        const paint = () => {
            if (version !== generation) return;
            const text = query.toLowerCase();
            const rank = item => {
                const name = item.title.toLowerCase();
                if (name === text) return 0;
                if (name.startsWith(text + ' ') || name.startsWith(text + ':')) return 1;
                if (name.startsWith(text)) return 2;
                return 3;
            };
            const matches = [...games, ...media].sort((a, b) => rank(a) - rank(b) || Number(!!b.img) - Number(!!a.img));
            const top = destinations[0] || (matches.length && rank(matches[0]) < 3 ? matches[0] : web);
            const rows = [top, web, ...destinations, ...matches];
            render([['', [...new Set(rows)]]]);
        };
        paint();
        if (query.length < 2) return;
        home.catalog.then(data => {
            if (generation !== version) return;
            games = matchGames(data, query);
            if (games.length) paint();
        });
        if (url || /^https?:\/\//i.test(query) || movies.has(query)) return;
        timer = setTimeout(async () => {
            controller = new AbortController();
            try { media = await matchMedia(query, controller.signal); } catch { return; }
            if (media.length) paint();
        }, 220);
    }

    function go(item) {
        if (!item) return;
        if (item.data) {
            try { sessionStorage.setItem('currentMovie', JSON.stringify(item.data)); } catch {}
        }
        dismiss();
        window.location.href = item.href;
    }

    box.querySelector('form').addEventListener('submit', e => {
        e.preventDefault();
        go(items[active]);
    });
    box.querySelector('form').addEventListener('click', e => {
        if (!close.contains(e.target)) input.focus({ preventScroll: true });
    });
    input.addEventListener('focus', update);
    input.addEventListener('input', update);
    input.addEventListener('selectionchange', complete);
    input.addEventListener('keydown', e => {
        if (e.isComposing) return;
        if (!input.value && items.length && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault();
            const count = list.querySelectorAll('.quick-sites a').length;
            if (!count) return;
            const step = e.key === 'ArrowRight' ? 1 : -1;
            const next = active < 0 || active >= count ? (step > 0 ? 0 : count - 1) : active + step;
            select((next + count) % count, true);
        } else if (e.key === 'ArrowRight' && suffix && !e.shiftKey && !e.ctrlKey && input.selectionStart === input.value.length) {
            e.preventDefault();
            input.value += suffix;
            update();
        } else if (['ArrowUp', 'ArrowDown'].includes(e.key) && items.length) {
            e.preventDefault();
            const next = e.key === 'ArrowDown' ? active + 1 : active < 0 ? items.length - 1 : active - 1;
            select((next + items.length) % items.length, true);
        }
    });
    box.addEventListener('keydown', e => { if (!e.isComposing && e.key === 'Escape') dismiss(); });
    close.addEventListener('click', () => {
        if (!input.value) return dismiss();
        input.value = '';
        if (document.activeElement === input) update();
        else input.focus();
    });
    list.addEventListener('mousedown', e => e.preventDefault());
    list.addEventListener('click', e => {
        const link = e.target.closest('[role=option]');
        if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(items[Number(link.dataset.index)]);
    });
    document.addEventListener('pointerdown', e => { if (!panel.hidden && !box.contains(e.target)) dismiss(); });
    document.addEventListener('focusin', e => { if (!panel.hidden && !box.contains(e.target)) dismiss(); });
    document.addEventListener('keydown', e => {
        if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
        if (e.target.matches('input, textarea, select') || e.target.isContentEditable) return;
        e.preventDefault();
        input.focus({ preventScroll: true });
        input.select();
    });
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
})();
