(function () {
    'use strict';

    const SEARCH_URL = 'https://ytsearch.leelive2021.workers.dev/';
    const TRENDING_QUERY = 'Highlights';
    const TRENDING_CACHE_KEY = 'highlights_default_cache_v1';
    const SEARCH_CACHE_KEY = 'watch_search_cache_v1';
    const TRENDING_CACHE_TTL = 172800000;
    const SEARCH_CACHE_TTL = 600000;
    const FETCH_TIMEOUT = 12000;

    const STREAMERS = [
        'Clix', 'Jynxzi', 'Lacy', 'Flight23White', 'CaseOh_', 'KaiCenat', 'Peterbot', 'Agent00', 'PlaqueboyMax',
        'AdinRoss', 'IShowSpeed', 'DukeDennis', 'Fanum', 'StableRonaldo', 'Mongraal', 'SypherPK',
        'NickEh30', 'Tfue', 'Ninja', 'xQc', 'Sketch', 'TenZ', 'TypicalGamer', 'Bugha', 'FaZeRug'
    ];
    const EXTRA_STREAMERS = ['ChrisSmoove', 'Tyceno', 'TYCooN', 'PowerDF', 'itsshakedown', 'YourRAGE'];

    const $ = id => document.getElementById(id);
    if (!$('wt')) return;
    const input = $('search-input');

    const state = { platform: 'youtube', query: '', req: 0 };

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function icon(cls) {
        const i = el('i', cls);
        i.setAttribute('aria-hidden', 'true');
        return i;
    }

    function button(className, label, onClick) {
        const b = el('button', className);
        b.type = 'button';
        if (label) b.setAttribute('aria-label', label);
        if (onClick) b.addEventListener('click', onClick);
        return b;
    }

    const decoder = document.createElement('textarea');
    function decodeEntities(str) {
        decoder.innerHTML = String(str || '');
        return decoder.value;
    }

    const announce = text => { $('status').textContent = text; };


    // The ytsearch worker returns { data: { items: [{ id: { videoId }, snippet: { title, channelTitle, thumbnails } }] } }.
    function toVideos(items) {
        return (Array.isArray(items) ? items : []).flatMap(item => {
            const id = item?.id?.videoId || item?.id;
            const sn = item?.snippet;
            if (!sn || !/^[A-Za-z0-9_-]{11}$/.test(id || '') || /^Video [A-Za-z0-9_-]{11}$/.test(sn.title || '')) return [];
            const channel = decodeEntities(sn.channelTitle);
            return [{
                id,
                title: decodeEntities(sn.title) || 'Untitled',
                channel: channel === 'Unknown' ? '' : channel,
                poster: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
            }];
        });
    }

    function cacheFor(q) {
        return q === TRENDING_QUERY.toLowerCase()
            ? { store: 'localStorage', key: TRENDING_CACHE_KEY, ttl: TRENDING_CACHE_TTL }
            : { store: 'sessionStorage', key: SEARCH_CACHE_KEY, ttl: SEARCH_CACHE_TTL };
    }

    function readCache(q, allowStale) {
        try {
            const { store, key, ttl } = cacheFor(q);
            const data = JSON.parse(window[store].getItem(key) || 'null');
            if (data?.query === q && Array.isArray(data.items) && (allowStale || Date.now() - data.timestamp < ttl)) return data.items;
        } catch (e) { }
        return null;
    }

    function writeCache(q, items) {
        try {
            const { store, key } = cacheFor(q);
            window[store].setItem(key, JSON.stringify({ timestamp: Date.now(), query: q, items }));
        } catch (e) { }
    }

    async function fetchVideos(query) {
        const q = query.toLowerCase();
        const cached = readCache(q);
        if (cached) return toVideos(cached);
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
        try {
            const res = await fetch(`${SEARCH_URL}?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
            if (!res.ok) throw Object.assign(new Error(`search ${res.status}`), { status: res.status });
            const items = (await res.json()).data?.items || [];
            if (items.length) writeCache(q, items);
            return toVideos(items);
        } catch (e) {
            const stale = readCache(q, true);
            if (stale) return toVideos(stale);
            throw e;
        } finally {
            clearTimeout(timer);
        }
    }


    function openPlayer(params, overview) {
        try { sessionStorage.setItem('currentMovie', JSON.stringify({ overview })); } catch (e) { }
        window.location.href = `player.html?${new URLSearchParams(params)}`;
    }

    // The embed URL doubles as the progress key in player.js, so keep its shape stable.
    function playVideo(v) {
        openPlayer({ type: 'video', title: v.title, url: `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1`, img: v.poster }, 'YouTube Video');
    }

    function playChannel(channel, thumb) {
        openPlayer({ type: 'video', title: channel, source: 'twitch', id: channel, img: thumb }, 'Live Stream');
    }


    function createCard({ thumb, title, meta, initial, onPlay }) {
        const card = el('div', 'wt-card');
        const main = button('wt-card-main', null, onPlay);
        const media = el('span', 'wt-thumb');
        const fallback = () => {
            const off = el('span', 'wt-offline', (initial || title || '?').charAt(0).toUpperCase());
            off.setAttribute('aria-hidden', 'true');
            media.prepend(off);
        };
        if (thumb) {
            const img = el('img');
            img.loading = 'lazy';
            img.decoding = 'async';
            img.alt = '';
            img.width = 320;
            img.height = 180;
            img.addEventListener('error', () => { img.remove(); fallback(); });
            img.src = thumb;
            media.appendChild(img);
        } else {
            fallback();
        }
        const play = el('span', 'wt-play');
        play.appendChild(icon('fa-solid fa-play'));
        media.appendChild(play);

        const text = el('span', 'wt-text');
        const name = el('span', 'wt-card-title', title);
        name.title = title;
        text.append(name, el('span', 'wt-card-meta', meta || ''));
        main.append(media, text);
        card.appendChild(main);
        return card;
    }

    const videoCard = v => createCard({ thumb: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, title: v.title, meta: v.channel, onPlay: () => playVideo(v) });

    function twitchCard(channel, meta) {
        const login = channel.toLowerCase();
        const thumb = `https://static-cdn.jtvnw.net/previews-ttv/live_user_${login}-440x248.jpg?t=${Math.floor(Date.now() / 60000)}`;
        const card = createCard({ thumb, title: channel, meta: meta || `twitch.tv/${login}`, onPlay: () => playChannel(channel, thumb) });
        card.classList.add('is-channel');
        // Offline channels redirect to Twitch's grey camera image; show the initial instead.
        fetch(thumb, { method: 'HEAD', redirect: 'manual' }).then(res => {
            const img = res.type === 'opaqueredirect' && card.querySelector('img');
            if (img) img.dispatchEvent(new Event('error'));
        }).catch(() => { });
        return card;
    }

    function skeletons(count) {
        return Array.from({ length: count }, () => {
            const s = el('div', 'wt-card wt-skel');
            s.setAttribute('aria-hidden', 'true');
            s.append(el('div', 'wt-thumb'), el('div', 'wt-skel-line'), el('div', 'wt-skel-line is-short'));
            return s;
        });
    }

    function messageBlock(iconCls, title, body, actionLabel, onAction) {
        const box = el('div', 'wt-empty');
        box.append(icon(iconCls), el('strong', null, title), el('span', null, body));
        if (onAction) {
            const b = button(null, null, onAction);
            b.textContent = actionLabel;
            box.appendChild(b);
        }
        return box;
    }


    function resumeItems() {
        if (window.Settings?.get('historyEnabled') === false || !window.ContinueWatching) return [];
        return window.ContinueWatching.read().filter(i => i.type === 'video' && i.url && !i.url.includes('source=twitch'));
    }

    function progressOf(item) {
        try {
            const key = new URL(item.url, window.location.href).searchParams.get('url');
            const saved = key && JSON.parse(localStorage.getItem(`progress_${key}`) || 'null');
            if (saved?.duration) return Math.min(100, Math.max(0, Math.floor((saved.currentTime / saved.duration) * 100)));
        } catch (e) { }
        return Math.min(100, Math.max(0, Number(item.progress?.percentage) || 0));
    }

    function continueRow() {
        const row = el('section', 'wt-row');
        const head = el('div', 'wt-row-head');
        head.appendChild(el('h2', null, 'Continue watching'));
        const wrap = el('div', 'wt-row-wrap');
        const track = el('div', 'wt-track');
        const arrows = [-1, 1].map(dir => {
            const side = dir < 0 ? 'left' : 'right';
            const b = button(`wt-row-arrow is-${side}`, `Scroll ${side}`, () => track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: 'smooth' }));
            b.tabIndex = -1;
            b.appendChild(icon(`fa-solid fa-chevron-${side}`));
            return b;
        });
        wrap.append(arrows[0], track, arrows[1]);
        row.append(head, wrap);

        // First render runs at parse time, before deferred utils.js, so bind on first use.
        let rail = null;
        const sync = () => (rail ||= window.PhantomUtils?.bindRail?.(row, track))?.();
        document.addEventListener('DOMContentLoaded', sync, { once: true });
        track.addEventListener('keydown', e => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            const cards = [...track.querySelectorAll('.wt-card-main')];
            const next = cards[cards.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : -1)];
            if (cards.includes(e.target) && next) { e.preventDefault(); next.focus(); }
        });
        new ResizeObserver(sync).observe(track);
        return { row, track, sync };
    }

    function renderContinue() {
        const host = $('wt-continue');
        const items = state.query ? [] : resumeItems();
        host.replaceChildren();
        if (!items.length) return;

        const ui = continueRow();
        items.forEach((item, index) => {
            const pct = progressOf(item);
            const card = createCard({
                thumb: item.poster,
                title: item.title,
                meta: pct ? `${pct}% watched` : 'Resume',
                onPlay: () => { window.location.href = item.url; }
            });
            if (pct) {
                const bar = el('span', 'wt-progress');
                const fill = el('span');
                fill.style.width = `${pct}%`;
                bar.appendChild(fill);
                card.querySelector('.wt-thumb').appendChild(bar);
            }
            const remove = button('wt-remove', `Remove ${item.title} from continue watching`, () => {
                window.ContinueWatching.remove(item.url);
                renderContinue();
                announce(`Removed ${item.title}`);
                const left = host.querySelectorAll('.wt-card-main');
                (left[Math.min(index, left.length - 1)] || input).focus();
            });
            remove.title = 'Remove';
            remove.appendChild(icon('fa-solid fa-xmark'));
            card.appendChild(remove);
            ui.track.appendChild(card);
        });
        host.appendChild(ui.row);
        requestAnimationFrame(ui.sync);
    }


    function syncUrl() {
        const url = new URL(window.location.href);
        if (state.query) url.searchParams.set('q', state.query);
        else url.searchParams.delete('q');
        if (state.platform === 'twitch') url.searchParams.set('p', 'twitch');
        else url.searchParams.delete('p');
        window.history.replaceState(window.history.state, '', url);
    }

    function syncControls() {
        const label = state.platform === 'youtube' ? 'Search YouTube' : 'Enter a Twitch channel';
        document.querySelectorAll('.wt-seg-btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.platform === state.platform)));
        input.placeholder = label;
        input.setAttribute('aria-label', label);
        $('clear-btn').hidden = !input.value;
    }

    function showGrid(title, nodes, count) {
        $('results-title').textContent = title;
        $('results-count').textContent = count ? String(count) : '';
        $('back-btn').hidden = !state.query;
        $('media-grid').replaceChildren(...nodes);
    }

    function searchTwitch(query) {
        const all = [...STREAMERS, ...EXTRA_STREAMERS];
        const terms = query.split(',')
            .map(t => t.trim().replace(/^.*twitch\.tv\//i, '').split(/[/?#]/)[0].replace(/[^a-z0-9_]/gi, ''))
            .filter(Boolean);
        const known = all.filter(s => terms.some(t => s.toLowerCase().includes(t.toLowerCase())));
        const typed = terms.filter(t => !known.some(k => k.toLowerCase() === t.toLowerCase()));
        const cards = [
            ...known.map(c => twitchCard(c)),
            ...typed.map(c => twitchCard(c, `Open twitch.tv/${c.toLowerCase()}`))
        ];
        if (!cards.length) {
            showGrid('Channels', [messageBlock('fa-brands fa-twitch', 'Not a channel name', 'Twitch names use letters, numbers and underscores.', 'Show streamers', clearSearch)]);
            announce('No channels found');
            return;
        }
        showGrid('Channels', cards, cards.length);
        announce(`${cards.length} channels`);
    }

    async function showVideos(query) {
        const req = state.req;
        const heading = query ? `Results for “${query}”` : 'Trending';
        showGrid(heading, skeletons(10));
        try {
            const videos = await fetchVideos(query || TRENDING_QUERY);
            if (req !== state.req) return;
            if (!videos.length) {
                showGrid(heading, [messageBlock('fa-solid fa-video-slash', 'No videos found', 'Try different words.', query && 'Clear search', query && clearSearch)]);
                announce('No videos found');
                return;
            }
            showGrid(heading, videos.map(videoCard), videos.length);
            if (query) announce(`${videos.length} videos`);
        } catch (e) {
            if (req !== state.req) return;
            const retry = () => runSearch(query);
            // The worker answers 500 both when nothing matched and when every source failed.
            const block = e.status
                ? messageBlock('fa-solid fa-video-slash', 'No videos came back', 'Try different words, or try again in a moment.', 'Try again', retry)
                : messageBlock('fa-solid fa-plug-circle-xmark', "Couldn't reach video search", 'It may be blocked on this network.', 'Try again', retry);
            showGrid(heading, [block]);
            announce(e.status ? 'No videos came back' : "Couldn't reach video search");
        }
    }

    function runSearch(query) {
        state.req++;
        state.query = String(query || '').trim();
        input.value = state.query;
        syncControls();
        syncUrl();
        renderContinue();
        announce('');
        if (state.platform === 'youtube') showVideos(state.query);
        else if (state.query) searchTwitch(state.query);
        else showGrid('Streamers', STREAMERS.map(c => twitchCard(c)), STREAMERS.length);
    }

    function clearSearch() {
        runSearch('');
        input.focus();
    }


    document.querySelectorAll('.wt-seg-btn').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.platform === state.platform) return;
        state.platform = b.dataset.platform;
        runSearch(input.value);
    }));
    $('search-form').addEventListener('submit', e => { e.preventDefault(); runSearch(input.value); });
    $('clear-btn').addEventListener('click', clearSearch);
    $('back-btn').addEventListener('click', clearSearch);
    $('random-btn').addEventListener('click', () => {
        const cards = $('media-grid').querySelectorAll('.wt-card-main');
        if (cards.length) cards[Math.floor(Math.random() * cards.length)].click();
        else announce('Nothing loaded to pick from yet');
    });

    input.addEventListener('input', () => {
        if (!input.value.trim() && state.query) runSearch('');
        else $('clear-btn').hidden = !input.value;
    });
    input.addEventListener('keydown', e => {
        if (e.key === 'Escape' && input.value) { e.preventDefault(); clearSearch(); }
    });
    document.addEventListener('keydown', e => {
        if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
        e.preventDefault();
        input.focus();
        input.select();
    });

    window.addEventListener('pageshow', e => {
        if (e.persisted) renderContinue();
    });

    const params = new URLSearchParams(window.location.search);
    if (params.get('p') === 'twitch') state.platform = 'twitch';
    runSearch(params.get('q'));
})();
