const Games = {
    lib: 'multi',
    allGames: [],
    filteredGames: [],
    byUrl: new Map(),
    GAMES_PER_PAGE: 48,
    RECENT_LIMIT: 6,
    shown: 48,
    liked: [],
    recent: [],
    isLoading: false,
    term: '',
    filter: 'all',
    likedOnly: false,
    popularityData: { year: {}, month: {}, week: {}, day: {} },
    live: new Map(),

    FILTERS: [
        { id: 'all', label: 'everything' },
        { id: 'port', label: 'ports', tags: ['port'] },
        { id: 'flash', label: 'flash', tags: ['flash'] },
        { id: 'emulated', label: 'emulated', tags: ['emulator', 'n64', 'gba', 'nds', 'nes', 'psx', 'dos'] },
        { id: 'fnf', label: 'friday night funkin', tags: ['fnf'] }
    ],

    $(id) { return document.getElementById(id); },

    readList(key) {
        const rows = window.PhantomUtils?.readJSON?.(key, []);
        return Array.isArray(rows) ? rows.filter(g => g && g.url) : [];
    },

    historyOn() { return window.GameStats?.historyOn() ?? window.Settings?.get('historyEnabled') !== false; },

    norm(name) { return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, ''); },

    async init() {
        this.liked = this.readList('liked_games');
        this.recent = this.readList('recent_games');
        this.lib = window.Settings?.get('gameLibrary') || 'multi';
        if (this.lib === 'lib1') this.lib = 'gnmath';
        if (this.lib === 'lib2') this.lib = 'ugs';
        const enabledLibs = window.Gloader?.librariesEnabled ? window.Gloader.librariesEnabled() : null;
        if (enabledLibs && window.Gloader.libraryLoaders) {
            const knownLibs = Object.keys(window.Gloader.libraryLoaders());
            document.querySelectorAll('#lib-select option').forEach(opt => {
                if (knownLibs.includes(opt.value) && !enabledLibs.includes(opt.value)) opt.remove();
            });
            if (knownLibs.includes(this.lib) && !enabledLibs.includes(this.lib)) this.lib = 'multi';
        }

        this.setupListeners();
        this.readSession('games_popularity_v1', (data) => { this.popularityData = data; });
        // Drawn before the catalog loads so the strip never pushes the grid down later.
        this.renderRecent();
        if (!await this.loadGames()) return;
        this.restoreView();
        window.addEventListener('pagehide', () => this.saveView());
        this.checkRedirect();
        this.loadPopularity();
    },

    readSession(key, use) {
        try {
            const data = JSON.parse(sessionStorage.getItem(key) || 'null');
            if (data && typeof data === 'object') use(data);
        } catch {}
    },

    saveView() {
        try {
            sessionStorage.setItem('games_view_v1', JSON.stringify({
                lib: this.lib,
                term: this.term,
                filter: this.filter,
                likedOnly: this.likedOnly,
                sort: this.$('sort-select')?.value || '',
                shown: this.shown,
                y: Math.round(window.scrollY)
            }));
        } catch {}
    },

    restoreView() {
        const nav = performance.getEntriesByType?.('navigation')?.[0];
        if (nav?.type !== 'back_forward') return;
        this.readSession('games_view_v1', (v) => {
            if (v.lib !== this.lib) return;
            this.restored = true;
            this.term = String(v.term || '');
            const search = this.$('search-input');
            if (search) search.value = this.term;
            if (this.FILTERS.some(f => f.id === v.filter)) this.filter = v.filter;
            this.likedOnly = !!v.likedOnly;
            const sort = this.$('sort-select');
            if (sort && v.sort && [...sort.options].some(o => o.value === v.sort)) sort.value = v.sort;
            this.shown = Math.max(this.GAMES_PER_PAGE, Number(v.shown) || 0);
            this.paintLikedToggle();
            this.renderChips();
            this.update();
            requestAnimationFrame(() => window.scrollTo({ top: Number(v.y) || 0, behavior: 'auto' }));
        });
    },

    async loadPopularity() {
        await this.fetchPopularity();
        try { sessionStorage.setItem('games_popularity_v1', JSON.stringify(this.popularityData)); } catch {}
        const sort = this.$('sort-select')?.value;
        const untouched = !this.restored && !this.term && this.shown === this.GAMES_PER_PAGE && !this.$('games-grid')?.matches(':focus-within');
        if (untouched && sort?.startsWith('trending')) this.update();
    },

    async fetchPopularity() {
        const durations = ['year', 'month', 'week', 'day'];
        const repos = [
            { url: 'gh/Destroyed12121/html@main/files', regex: /^\/(\d+)[^/]*\.html$/, prefix: '' },
            { url: 'gh/Destroyed12121/ugs-singlefile@main/files', regex: /^\/(?:UGS-Files\/)?(.+)\.html$/, prefix: 'ugs:' },
            { url: 'gh/Destroyed12121/Games-lib@main/files', regex: /^\/(.+)\/index\.html$/, prefix: 'pz:' }
        ];

        await Promise.all(durations.map(async (d) => {
            for (const repo of repos) {
                try {
                    const res = await fetch(`https://data.jsdelivr.com/v1/stats/packages/${repo.url}?period=${d}`);
                    const data = await res.json();
                    data.forEach(f => {
                        const m = f.name.match(repo.regex);
                        if (m) this.popularityData[d][repo.prefix + m[1]] = f.hits?.total || 0;
                    });
                } catch (e) {}
            }
        }));
    },

    async loadGames() {
        if (this.isLoading) return false;
        if (!window.Gloader) {
            this.renderLoadError();
            return false;
        }

        this.isLoading = true;
        this.setLoadingState(true);
        try {
            const games = await window.Gloader.load(this.lib);
            if (!games.length) throw new Error('No games were returned');
            this.setCatalog(games);
            return true;
        } catch (e) {
            window.Notify?.error('Error', 'Failed to load games');
            this.renderLoadError();
            return false;
        } finally {
            this.isLoading = false;
            this.setLoadingState(false);
        }
    },

    setCatalog(games) {
        this.allGames = games;
        this.byUrl = new Map(games.map(g => [g.url, g]));
        this.fuse = null;
        this.shown = this.GAMES_PER_PAGE;
        if (!games.some(g => this.matches(g, this.filter))) this.filter = 'all';
        this.renderChips();
        this.renderRecent();
        this.update();
    },

    setLoadingState(loading) {
        ['lib-select', 'sort-select', 'random-btn'].forEach(id => {
            const control = this.$(id);
            if (control) control.disabled = loading;
        });
        const grid = this.$('games-grid');
        if (!grid) return;
        grid.setAttribute('aria-busy', String(loading));
        if (loading) grid.innerHTML = '<div class="gm-card gm-skel" aria-hidden="true"><div class="gm-card-art"></div><div class="gm-card-text"></div></div>'.repeat(18);
    },

    renderLoadError() {
        const grid = this.$('games-grid');
        if (!grid) return;
        grid.innerHTML = `
            <div class="gm-empty">
                <h2>games didn't load.</h2>
                <p>the network said no. or your wifi did.</p>
                <button type="button" class="gm-btn">try again</button>
            </div>`;
        grid.querySelector('button').onclick = async () => {
            if (await this.loadGames()) this.loadPopularity();
        };
    },

    checkRedirect() {
        const target = new URLSearchParams(window.location.search).get('gamename');
        if (!target) return;
        const normFn = window.Gloader?.normalize || ((s) => this.norm(s));
        const norm = normFn(target);
        const game = this.allGames.find(g => (g.normalized || normFn(g.name)) === norm);
        if (game) this.openGame(game);
    },


    popularityKey(game) {
        const url = game.url || '';
        const m1 = url.match(/Destroyed12121\/html@[^/]+\/(\d+)[^/]*\.html$/);
        if (m1) return m1[1];
        const m2 = url.match(/UGS-Files\/(.+)\.html$/);
        if (m2) return `ugs:${decodeURIComponent(m2[1])}`;
        const m3 = url.match(/Destroyed12121\/Games-lib\/(.+)\/index\.html$/);
        if (m3) return `pz:${m3[1]}`;
        return null;
    },

    localPlayCount(game) {
        if (!this._localPlays) {
            this._localPlays = new Map();
            try {
                const stats = JSON.parse(localStorage.getItem('phantom_game_stats_v1') || '{}');
                for (const [url, s] of Object.entries(stats)) this._localPlays.set(url, s?.opens || 0);
            } catch {}
        }
        return this._localPlays.get(game?.url) || 0;
    },

    getPopularity(game, d = 'year') {
        const key = this.popularityKey(game);
        let hits = 0;
        if (key) {
            const bucket = this.popularityData[d] || {};
            const pk = key.startsWith('ugs:') ? 'ugs:' : key.startsWith('pz:') ? 'pz:' : '';
            const hasData = Object.keys(bucket).some(k => pk ? k.startsWith(pk) : /^\d/.test(k));
            hits = (hasData ? bucket[key] : this.popularityData.year?.[key]) || 0;
        }
        return hits || this.localPlayCount(game);
    },

    // Only gnmath ids are sequential, so they are the only real "when was this added" signal.
    addedId(game) {
        const m = (game.url || '').match(/Destroyed12121\/html@[^/]+\/(\d+)[^/]*\.html$/);
        return m ? Number(m[1]) : -1;
    },

    sort(method) {
        if (method === 'az') {
            this.filteredGames = [...this.filteredGames].sort((a, b) => String(a.name).localeCompare(String(b.name)));
        } else {
            const score = method === 'newest'
                ? (g) => this.addedId(g)
                : (g) => this.getPopularity(g, method.replace('trending', '').toLowerCase() || 'year');
            const scores = new Map(this.filteredGames.map(g => [g, score(g)]));
            this.filteredGames = [...this.filteredGames].sort((a, b) => scores.get(b) - scores.get(a));
        }
        this.applyFilters();
        this.resetRender();
    },

    applyFilters() {
        const liked = new Set(this.liked.map(g => g.url));
        this.filteredGames.sort((a, b) => liked.has(b.url) - liked.has(a.url));
    },


    matches(game, filter) {
        if (filter === 'all') return true;
        const tags = this.FILTERS.find(f => f.id === filter)?.tags || [];
        return !!game.tags?.some(t => tags.includes(t));
    },

    visible(game) {
        return this.matches(game, this.filter) && (!this.likedOnly || this.isLiked(game));
    },

    directSearch(term) {
        const raw = term.toLowerCase();
        const q = this.norm(raw);
        const words = raw.split(/\s+/).map(w => this.norm(w)).filter(Boolean);
        const hits = [];
        for (const game of this.allGames) {
            const name = String(game.name || '').toLowerCase();
            const n = game.normalized || this.norm(name);
            let rank = -1;
            if (!q) rank = name.includes(raw) ? 3 : -1;
            else if (n === q) rank = 0;
            else if (n.startsWith(q)) rank = 1;
            else if (name.split(/[^a-z0-9]+/).some(w => w.startsWith(q))) rank = 2;
            else if (n.includes(q)) rank = 3;
            else if (words.length > 1 && words.every(w => n.includes(w))) rank = 4;
            if (rank >= 0) hits.push({ game, rank, pop: this.getPopularity(game, 'year') });
        }
        hits.sort((a, b) => a.rank - b.rank || b.pop - a.pop || a.game.name.length - b.game.name.length);
        return hits.map(h => h.game);
    },

    async performSearch(term) {
        this.term = term.trim();
        this.shown = this.GAMES_PER_PAGE;
        this.update();
        const current = this.term;
        if (current.length < 3 || this.filteredGames.length >= 3) return;
        await window.PhantomUtils?.ensureFuse?.();
        if (!window.Fuse || current !== this.term) return;
        if (!this.fuse) this.fuse = new window.Fuse(this.allGames, { keys: ['name', 'normalized'], threshold: 0.25, distance: 100, minMatchCharLength: 2 });
        const have = new Set(this.filteredGames);
        const extra = this.fuse.search(current).map(r => r.item).filter(g => !have.has(g) && this.visible(g)).slice(0, 40);
        if (!extra.length) return;
        this.filteredGames.push(...extra);
        this.resetRender();
    },

    update() {
        const recent = this.$('gm-recent');
        if (recent) recent.hidden = !this.showRecent();
        if (!this.allGames.length) return;
        const base = this.term ? this.directSearch(this.term) : this.allGames;
        this.filteredGames = base.filter(g => this.visible(g));
        if (this.term) this.resetRender();
        else this.sort(this.$('sort-select')?.value || 'trendingMonth');
    },

    clearFilters() {
        const search = this.$('search-input');
        if (search) search.value = '';
        this.term = '';
        this.filter = 'all';
        this.likedOnly = false;
        this.shown = this.GAMES_PER_PAGE;
        this.paintLikedToggle();
        this.renderChips();
        this.update();
    },

    renderChips() {
        const chips = this.$('gm-chips');
        if (!chips) return;
        const usable = this.FILTERS.filter(f => !f.tags || this.allGames.some(g => this.matches(g, f.id)));
        chips.replaceChildren(...usable.map(f => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'gm-chip';
            b.setAttribute('aria-pressed', String(f.id === this.filter));
            b.textContent = f.label;
            b.onclick = () => {
                this.filter = f.id;
                this.shown = this.GAMES_PER_PAGE;
                chips.querySelectorAll('.gm-chip').forEach(c => c.setAttribute('aria-pressed', String(c === b)));
                this.update();
            };
            return b;
        }));
    },

    resetRender() {
        const grid = this.$('games-grid');
        if (!grid) return;
        const total = this.filteredGames.length;
        this.$('game-count').textContent = `${total.toLocaleString()} ${total === 1 ? 'game' : 'games'}`;
        grid.innerHTML = '';
        this.moreObserver?.disconnect();
        this.autoLoaded = this.shown > this.GAMES_PER_PAGE;
        if (!total) {
            this.renderEmptyState(grid);
            return;
        }
        this.appendGrid(grid, 0, Math.min(total, this.shown));
        if (this.term) grid.querySelector('.gm-card')?.classList.add('is-target');
    },

    appendGrid(grid, from, to) {
        this.moreObserver?.disconnect();
        const frag = document.createDocumentFragment();
        this.filteredGames.slice(from, to).forEach(g => frag.appendChild(this.createCard(g)));
        grid.appendChild(frag);
        const total = this.filteredGames.length;
        if (to >= total) return;

        const row = document.createElement('div');
        row.className = 'gm-more';
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'gm-btn';
        more.textContent = 'more games';
        const count = document.createElement('span');
        count.className = 'gm-more-count';
        count.textContent = `${to.toLocaleString()} of ${total.toLocaleString()}`;
        row.append(more, count);
        grid.appendChild(row);

        const loadMore = () => {
            this.moreObserver?.disconnect();
            const hadFocus = document.activeElement === more;
            this.shown = to + this.GAMES_PER_PAGE;
            row.remove();
            this.appendGrid(grid, to, Math.min(this.shown, total));
            if (hadFocus) grid.querySelectorAll('.gm-card-link')[to]?.focus();
        };
        more.onclick = loadMore;

        if (this.autoLoaded || !('IntersectionObserver' in window)) return;
        this.moreObserver = new IntersectionObserver((entries) => {
            if (!entries.some(e => e.isIntersecting)) return;
            this.autoLoaded = true;
            loadMore();
        }, { rootMargin: '0px 0px 600px 0px' });
        this.moreObserver.observe(row);
    },

    renderEmptyState(grid) {
        const [title, text] = this.likedOnly && !this.term
            ? ['no favorites here.', 'tap the heart on a game. commitment is scary, we know.']
            : ['nothing. suspicious.', 'try a shorter name, or a different library.'];
        grid.innerHTML = `
            <div class="gm-empty">
                <h2></h2><p></p>
                <button type="button" class="gm-btn">start over</button>
            </div>`;
        grid.querySelector('h2').textContent = title;
        grid.querySelector('p').textContent = text;
        grid.querySelector('button').onclick = () => this.clearFilters();
    },


    playerHref(game) {
        // Older history entries can already hold a player.html link.
        if (/^(?:pages\/)?player\.html\?/.test(game.url)) return game.url.replace(/^pages\//, '');
        return `player.html?type=game&title=${encodeURIComponent(game.name)}&url=${encodeURIComponent(game.url)}&img=${encodeURIComponent(game.img || '')}`;
    },

    placeholder(game) {
        const ph = document.createElement('div');
        ph.className = 'game-placeholder';
        ph.textContent = game.name || 'game';
        return ph;
    },

    handleImgError(game, img, wrapper) {
        if (game.coverFallback && img && !img.dataset?.coverFallbackTried) {
            img.dataset.coverFallbackTried = '1';
            img.src = game.coverFallback;
            return;
        }
        wrapper.innerHTML = '';
        wrapper.appendChild(this.placeholder(game));
    },

    // The image has its own wrapper so a broken cover never takes the card's buttons with it.
    cover(game) {
        const media = document.createElement('div');
        media.className = 'gm-media';
        if (!game.img) {
            media.appendChild(this.placeholder(game));
            return media;
        }
        const img = document.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.loading = 'lazy';
        img.width = 400;
        img.height = 400;
        img.addEventListener('error', () => this.handleImgError(game, img, media));
        img.src = game.img;
        media.appendChild(img);
        return media;
    },

    cardShell(game, meta) {
        const card = document.createElement('div');
        card.className = 'gm-card';
        card.dataset.url = game.url;
        card.dataset.key = this.norm(game.name);

        const art = document.createElement('div');
        art.className = 'gm-card-art';
        art.appendChild(this.cover(game));

        const text = document.createElement('div');
        text.className = 'gm-card-text';
        const title = document.createElement('div');
        title.className = 'gm-card-title';
        title.textContent = game.name || 'game';
        const sub = document.createElement('div');
        sub.className = 'gm-card-meta';
        sub.textContent = meta;
        text.append(title, sub);

        const link = document.createElement('a');
        link.className = 'gm-card-link';
        link.href = this.playerHref(game);
        link.title = game.name || 'game';
        link.setAttribute('aria-label', `play ${game.name}`);
        link.onclick = () => this.addToRecent(game);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gm-card-btn';
        card.append(link, art, text, btn);
        return card;
    },

    createCard(game) {
        const tag = this.FILTERS.find(f => f.tags?.some(t => game.tags?.includes(t)));
        const card = this.cardShell(game, game.developer || tag?.label || '');
        const btn = card.querySelector('.gm-card-btn');
        btn.innerHTML = '<i class="fa-solid fa-heart" aria-hidden="true"></i>';
        this.paintLike(btn, game);
        btn.onclick = () => this.toggleLike(game);

        const live = document.createElement('span');
        live.className = 'gm-live';
        card.querySelector('.gm-card-art').appendChild(live);
        this.paintLive(live, card.dataset.key);
        return card;
    },

    paintLive(badge, key) {
        const count = this.live.get(key) || 0;
        badge.textContent = count ? `${count} playing` : '';
        badge.hidden = !count;
    },

    updateActivity({ detail }) {
        const next = new Map();
        for (const row of Array.isArray(detail?.activity) ? detail.activity : []) {
            const match = /^Playing:\s*(.+)$/i.exec(row?.activity);
            const count = Number(row?.cnt);
            if (!match || !(count > 0)) continue;
            const key = this.norm(match[1]);
            next.set(key, (next.get(key) || 0) + count);
        }
        this.live = next;
        document.querySelectorAll('.gm-card[data-key]').forEach(card => {
            const badge = card.querySelector('.gm-live');
            if (badge) this.paintLive(badge, card.dataset.key);
        });
    },


    openGame(game) {
        this.addToRecent(game);
        window.location.href = this.playerHref(game);
    },

    addToRecent(game) {
        if (!this.historyOn()) return;
        this.recent = [{ ...game, timestamp: Date.now() }, ...this.readList('recent_games').filter(g => g.url !== game.url)].slice(0, 10);
        window.PhantomUtils?.writeJSON('recent_games', this.recent);
    },

    removeFromRecent(url) {
        this.recent = this.readList('recent_games').filter(g => g.url !== url);
        window.PhantomUtils?.writeJSON('recent_games', this.recent);
        this.renderRecent();
        this.$('recent-grid')?.querySelector('.gm-card-link')?.focus({ preventScroll: true });
    },

    showRecent() {
        return !this.term && !this.likedOnly && this.filter === 'all' && this.historyOn() && this.recent.length > 0;
    },

    playedLabel(game) {
        const stat = window.GameStats?.get(game);
        const time = stat?.playSec >= 60 ? window.GameStats.formatPlaytime(stat.playSec) : '';
        const last = stat?.lastPlayed || game.timestamp;
        return [time && `${time} played`, last && window.GameStats?.timeAgo(last)].filter(Boolean).join(' · ');
    },

    renderRecent() {
        const section = this.$('gm-recent');
        if (!section) return;
        section.hidden = !this.showRecent();
        const cards = this.recent.slice(0, this.RECENT_LIMIT).map(entry => {
            const match = this.byUrl.get(entry.url);
            const game = match ? { ...entry, img: entry.img || match.img, coverFallback: match.coverFallback } : entry;
            const card = this.cardShell(game, this.playedLabel(game));
            const btn = card.querySelector('.gm-card-btn');
            btn.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
            btn.title = 'forget this one';
            btn.setAttribute('aria-label', `remove ${game.name} from history`);
            btn.onclick = () => this.removeFromRecent(game.url);
            return card;
        });
        this.$('recent-grid').replaceChildren(...cards);
    },

    isLiked(game) { return this.liked.some(g => g.url === game.url); },

    paintLike(btn, game) {
        const on = this.isLiked(game);
        btn.classList.toggle('is-on', on);
        btn.title = on ? 'unfavorite' : 'favorite';
        btn.setAttribute('aria-pressed', String(on));
        btn.setAttribute('aria-label', `favorite ${game.name}`);
    },

    paintLikedToggle() {
        this.$('liked-toggle')?.setAttribute('aria-pressed', String(this.likedOnly));
    },

    toggleLike(game) {
        if (this.isLiked(game)) this.liked = this.liked.filter(g => g.url !== game.url);
        else this.liked.push({ ...game });
        try { localStorage.setItem('liked_games', JSON.stringify(this.liked)); } catch {}

        if (this.likedOnly) {
            this.update();
            return;
        }
        this.$('games-grid')?.querySelectorAll('.gm-card').forEach(card => {
            if (card.dataset.url === game.url) this.paintLike(card.querySelector('.gm-card-btn'), game);
        });
    },

    randomGame() {
        const pool = this.allGames.filter(g => !/suggest|discord|\.gg\//i.test(g.name || ''));
        if (pool.length) this.openGame(pool[Math.floor(Math.random() * pool.length)]);
    },


    moveFocus(current, key) {
        const card = current.closest('.gm-card');
        const box = card?.parentElement;
        if (!box) return false;
        const cards = [...box.querySelectorAll('.gm-card')];
        const i = cards.indexOf(card);
        const focus = (el) => {
            const link = el?.querySelector('.gm-card-link');
            link?.focus();
            return !!link;
        };
        if (key === 'ArrowLeft') return focus(cards[i - 1]) || true;
        if (key === 'ArrowRight') return focus(cards[i + 1]) || true;
        const dir = key === 'ArrowDown' ? 1 : -1;
        const columns = cards.filter(c => c.offsetTop === cards[0].offsetTop).length || 1;
        if (focus(cards[i + dir * columns])) return true;
        const inGrid = box.id === 'games-grid';
        if (dir > 0) return !inGrid && focus(this.$('games-grid'));
        if (!(inGrid && this.showRecent() && focus(this.$('recent-grid')))) this.$('search-input')?.focus();
        return true;
    },

    setupListeners() {
        const search = this.$('search-input');
        const root = this.$('gm');
        if (!search || !root) return;

        let timer;
        const run = () => {
            clearTimeout(timer);
            const value = search.value.trim();
            if (value !== this.term && this.allGames.length) this.performSearch(value);
        };
        search.oninput = () => {
            clearTimeout(timer);
            timer = setTimeout(run, 90);
        };
        search.onkeydown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                run();
                if (this.term && this.filteredGames[0]) this.openGame(this.filteredGames[0]);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                if (!search.value) return search.blur();
                search.value = '';
                run();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                run();
                root.querySelector(this.showRecent() ? '#recent-grid .gm-card-link' : '#games-grid .gm-card-link')?.focus();
            }
        };

        document.addEventListener('keydown', (e) => {
            if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
            const target = e.target;
            const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable;
            if (e.key === '/' && !typing) {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'auto' });
                search.focus();
                search.select();
            } else if (e.key.startsWith('Arrow') && target.classList?.contains('gm-card-link')) {
                if (this.moveFocus(target, e.key)) e.preventDefault();
            } else if (e.key === 'Escape' && !typing && root.contains(target) && (this.term || this.likedOnly || this.filter !== 'all')) {
                this.clearFilters();
            }
        });

        const libSelect = this.$('lib-select');
        if (libSelect) {
            libSelect.value = this.lib;
            libSelect.onchange = async () => {
                if (libSelect.value === this.lib) return;
                this.lib = libSelect.value;
                window.Settings?.set('gameLibrary', this.lib);
                await this.loadGames();
            };
        }
        window.addEventListener('settings-changed', (e) => {
            const lib = e.detail?.gameLibrary;
            if (!lib || lib === this.lib) return;
            this.lib = lib;
            if (libSelect) libSelect.value = lib;
            this.loadGames();
        });

        this.$('sort-select').onchange = () => {
            this.shown = this.GAMES_PER_PAGE;
            if (this.term) this.sort(this.$('sort-select').value);
            else this.update();
        };
        this.$('random-btn').onclick = () => this.randomGame();
        this.$('liked-toggle').onclick = () => {
            this.likedOnly = !this.likedOnly;
            this.shown = this.GAMES_PER_PAGE;
            this.paintLikedToggle();
            this.update();
        };

        window.addEventListener('phantom-activity-update', (e) => this.updateActivity(e));
        window.addEventListener('pageshow', (e) => {
            if (!e.persisted) return;
            this.liked = this.readList('liked_games');
            this.recent = this.readList('recent_games');
            this._localPlays = null;
            this.renderRecent();
            this.update();
        });
    }
};

document.addEventListener('DOMContentLoaded', () => Games.init());
