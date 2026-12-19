const API_KEY = '2713804610e1e236b1cf44bfac3a7776', TMDB = 'https://api.themoviedb.org/3';
const img = (size, path) => `https://image.tmdb.org/t/p/${size}${path}`;
const POSTER = 'w342';

const esc = (s) => window.PhantomUtils?.escapeHtml?.(s)
    ?? String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Static (non-shimmering) holders keep row height until the row nears the viewport.
const PLACEHOLDERS = '<div class="mv-card is-skeleton" aria-hidden="true"><div style="aspect-ratio:2/3;border-radius:10px;background:var(--surface)"></div></div>'.repeat(8);
const SKELETONS = '<div class="mv-card is-skeleton"><div class="skeleton"></div></div>'.repeat(8);

async function tmdb(path, params = {}) {
    // A hung request would otherwise leave skeletons shimmering forever.
    const signal = AbortSignal.timeout?.(15000);
    const res = await fetch(`${TMDB}${path}?${new URLSearchParams({ api_key: API_KEY, ...params })}`, { signal });
    if (!res.ok) throw new Error(`TMDB ${res.status}`);
    return res.json();
}

const day = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const today = () => day(0);
const releaseOf = (i) => i.release_date || i.first_air_date || '';
const yearOf = (i) => releaseOf(i).split('-')[0];
const isUnreleased = (i) => { const d = releaseOf(i); return !!d && d > today(); };
const ratingOf = (v) => { const n = Number(v); return n > 0 ? (n > 10 ? n / 10 : n).toFixed(1) : ''; };
const starHtml = (v) => { const r = ratingOf(v); return r ? `<span class="mv-star"><i class="fa-solid fa-star"></i>${r}</span>` : ''; };
const formatDate = (d) => { try { return new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return d; } };
const notify = (kind, title, msg) => window.Notify?.[kind]?.(title, msg);

const discoverAtHome = () => ({ with_release_type: '4|5', 'release_date.lte': today(), 'release_date.gte': day(-150), sort_by: 'popularity.desc', 'vote_count.gte': 30 });
const genreRow = (t, id, title) => ({ title, path: `/discover/${t}`, params: () => ({ with_genres: id, sort_by: 'popularity.desc', 'vote_count.gte': 150 }) });

const ROWS = {
    movie: [
        { kind: 'continue', title: 'Continue Watching' },
        { kind: 'mylist', title: 'My List' },
        { kind: 'top10', title: 'Top 10 today', path: '/trending/movie/day' },
        { title: 'New to watch at home', path: '/discover/movie', params: discoverAtHome },
        { title: 'Trending this week', path: '/trending/movie/week' },
        { title: 'Popular right now', path: '/movie/popular' },
        genreRow('movie', 28, 'Action'),
        genreRow('movie', 35, 'Comedy'),
        genreRow('movie', 27, 'Horror'),
        genreRow('movie', 16, 'Animation'),
        genreRow('movie', 878, 'Sci-Fi'),
        { title: 'All-time favorites', path: '/movie/top_rated' },
        genreRow('movie', 10749, 'Romance'),
        { title: 'Coming soon', path: '/discover/movie', params: () => ({ 'primary_release_date.gte': day(1), sort_by: 'popularity.desc' }) }
    ],
    tv: [
        { kind: 'continue', title: 'Continue Watching' },
        { kind: 'mylist', title: 'My List' },
        { kind: 'top10', title: 'Top 10 shows today', path: '/trending/tv/day' },
        { title: 'Trending this week', path: '/trending/tv/week' },
        { title: 'New episodes this week', path: '/tv/on_the_air' },
        { title: 'Popular right now', path: '/tv/popular' },
        genreRow('tv', 16, 'Animation'),
        genreRow('tv', 35, 'Comedy'),
        genreRow('tv', 80, 'Crime'),
        genreRow('tv', 10765, 'Sci-Fi & Fantasy'),
        genreRow('tv', 18, 'Drama'),
        genreRow('tv', 10764, 'Reality'),
        { title: 'All-time favorites', path: '/tv/top_rated' }
    ]
};

const state = { tab: 'movie', rowsReq: 0, gridReq: 0, searchReq: 0, grid: null, seen: new Map(), searchResults: [], show: null };
const $ = (id) => document.getElementById(id);
let rowObserver = null;

document.addEventListener('DOMContentLoaded', () => {
    if (!$('mv-browse')) return;
    document.querySelectorAll('.mv-seg-btn').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
    $('genre-select').onchange = (e) => {
        const id = e.target.value;
        if (!id) return closeGrid();
        const name = e.target.selectedOptions[0].textContent, t = state.tab;
        openGrid(`${name} ${t === 'movie' ? 'movies' : 'shows'}`, { path: `/discover/${t}`, params: () => ({ with_genres: id, sort_by: 'popularity.desc', 'vote_count.gte': 100 }) });
    };
    $('mv-grid-back').onclick = closeGrid;
    $('random-btn').onclick = surpriseMe;
    initSearch();
    initHero();
    const modal = $('season-explorer');
    $('season-explorer-close').onclick = closeSeasonExplorer;
    modal.addEventListener('click', (e) => { if (e.target === modal) closeSeasonExplorer(); });
    loadGenres(); loadHero(); renderRows();
});

function switchTab(tab) {
    if (state.tab === tab) return;
    state.tab = tab;
    document.querySelectorAll('.mv-seg-btn').forEach(b => b.classList.toggle('is-active', b.dataset.tab === tab));
    $('search-input').value = ''; $('suggestions').classList.remove('show');
    closeGrid(false);
    loadGenres(); loadHero(); renderRows();
}

async function loadGenres() {
    const sel = $('genre-select'), t = state.tab;
    sel.innerHTML = '<option value="">Genres</option>';
    try {
        const data = await tmdb(`/genre/${t}/list`);
        if (t !== state.tab) return;
        sel.innerHTML = '<option value="">Genres</option>' + (data.genres || []).map(g => `<option value="${Number(g.id)}">${esc(g.name)}</option>`).join('');
    } catch (e) { }
}

function remember(items) { items.forEach(i => state.seen.set(`${i.media_type}:${i.id}`, i)); }

function renderRows() {
    const browse = $('mv-browse'), req = ++state.rowsReq, t = state.tab;
    rowObserver?.disconnect();
    browse.innerHTML = '';
    state.seen.clear();
    rowObserver = new IntersectionObserver((entries) => {
        entries.forEach(en => {
            if (!en.isIntersecting) return;
            rowObserver.unobserve(en.target);
            fillRow(en.target, en.target._def, req, t);
        });
    }, { rootMargin: '600px 0px' });
    ROWS[t].forEach(def => {
        const row = buildRowShell(def);
        browse.appendChild(row);
        if (def.kind === 'continue' || def.kind === 'mylist') fillRow(row, def, req, t);
        else rowObserver.observe(row);
    });
}

function buildRowShell(def) {
    const row = document.createElement('section');
    row.className = `mv-row${def.kind === 'top10' ? ' mv-row-top10' : ''}`;
    row._def = def;
    const canSeeAll = def.path && def.kind !== 'top10';
    row.innerHTML = `<div class="mv-row-head"><h2>${esc(def.title)}</h2>${canSeeAll ? '<button type="button" class="mv-row-all">See all <i class="fa-solid fa-chevron-right"></i></button>' : ''}</div>
        <div class="mv-row-wrap">
            <button type="button" class="mv-row-arrow is-left"><i class="fa-solid fa-chevron-left"></i></button>
            <div class="mv-track">${PLACEHOLDERS}</div>
            <button type="button" class="mv-row-arrow is-right"><i class="fa-solid fa-chevron-right"></i></button>
        </div>`;
    if (canSeeAll) row.querySelector('.mv-row-all').onclick = () => openGrid(def.title, def);
    const track = row.querySelector('.mv-track');
    const step = (dir) => track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: 'smooth' });
    row.querySelector('.is-left').onclick = () => step(-1);
    row.querySelector('.is-right').onclick = () => step(1);
    row._sync = window.PhantomUtils?.bindRail?.(row, track) || (() => {});
    return row;
}

async function fillRow(row, def, req, t) {
    const track = row.querySelector('.mv-track');
    let items = [];
    try {
        if (def.kind === 'continue') return fillContinue(row, track);
        if (def.kind === 'mylist') items = readMyList().filter(i => (i.media_type || 'movie') === t);
        else {
            track.innerHTML = SKELETONS;
            const data = await tmdb(def.path, def.params ? def.params() : {});
            items = (data.results || []).map(r => ({ ...r, media_type: r.media_type || t }));
        }
    } catch (e) {
        if (req !== state.rowsReq) return;
        track.innerHTML = '';
        track.appendChild(errorBlock("Couldn't load this row.", () => fillRow(row, def, req, t)));
        return;
    }
    if (req !== state.rowsReq) return;
    items = items.filter(i => i.poster_path);
    if (def.kind === 'top10') items = items.slice(0, 10);
    if (!items.length) { row.remove(); return; }
    remember(items);
    track.innerHTML = '';
    items.forEach((item, i) => track.appendChild(def.kind === 'top10' ? buildRankCard(item, i + 1) : buildCard(item)));
    track.scrollLeft = 0;
    requestAnimationFrame(row._sync);
}

function fillContinue(row, track) {
    const t = state.tab;
    const history = (window.ContinueWatching ? window.ContinueWatching.read() : []).filter(i => i.type === t);
    if (!history.length || window.Settings?.get('historyEnabled') === false) { row.remove(); return; }
    track.innerHTML = '';
    history.forEach(item => {
        const card = document.createElement('div'); card.className = 'mv-card mv-card-resume';
        const poster = item.poster || item.img;
        card.innerHTML = `<div class="mv-card-poster">${poster ? `<img src="${esc(poster)}" alt="" loading="lazy" decoding="async">` : '<i class="fa-solid fa-film"></i>'}
            <button type="button" class="mv-card-btn mv-card-remove" title="Remove"><i class="fa-solid fa-xmark"></i></button>
            <span class="mv-card-play"><i class="fa-solid fa-play"></i></span></div>
            <div class="mv-card-text"><div class="mv-card-title"></div><div class="mv-card-meta"></div></div>`;
        card.querySelector('img')?.addEventListener('error', (e) => e.target.remove());
        card.querySelector('.mv-card-title').textContent = item.title || '';
        card.querySelector('.mv-card-meta').textContent = resumeLabel(item.url);
        const pct = Number(item.progress?.percentage);
        if (pct > 0) card.querySelector('.mv-card-poster').insertAdjacentHTML('beforeend', `<span class="mv-card-progress"><span style="width:${Math.min(100, pct)}%"></span></span>`);
        card.querySelector('.mv-card-remove').onclick = (e) => {
            e.stopPropagation();
            window.ContinueWatching?.remove(item.url);
            card.remove();
            if (!track.children.length) row.remove();
            notify('info', 'Removed from Continue Watching', item.title || '');
        };
        card.onclick = () => { window.location.href = item.url; };
        track.appendChild(card);
    });
    requestAnimationFrame(row._sync);
}

function cardBody(item) {
    const title = item.title || item.name, soon = isUnreleased(item);
    const meta = soon ? `<span class="mv-soon">Soon</span>${esc(formatDate(releaseOf(item)))}` : `${esc(yearOf(item))}${starHtml(item.vote_average)}`;
    return `<div class="mv-card-poster"><img src="${img(POSTER, esc(item.poster_path))}" alt="" loading="lazy" decoding="async">
            <button type="button" class="mv-card-btn mv-card-list" data-id="${Number(item.id)}"><i class="fa-solid fa-plus"></i></button></div>
            <div class="mv-card-text"><div class="mv-card-title">${esc(title)}</div><div class="mv-card-meta">${meta}</div></div>`;
}

const availQueue = [];
let availRunning = 0;

function queueAvailability(card, item) {
    const d = releaseOf(item);
    if (item.media_type !== 'movie' || !d || d > today() || d < day(-150)) return;
    availQueue.push([card, item]);
    requestAnimationFrame(pumpAvailability);
}

function pumpAvailability() {
    while (availRunning < 4 && availQueue.length) {
        const [card, item] = availQueue.shift();
        if (!card.isConnected) continue;
        availRunning++;
        movieAvailability(item).then(a => {
            if (!a.ok && card.isConnected) {
                card.classList.add('is-theaters');
                const meta = card.querySelector('.mv-card-meta');
                if (meta) meta.innerHTML = '<span class="mv-soon mv-theaters">In theaters</span>';
            }
        }).finally(() => { availRunning--; pumpAvailability(); });
    }
}

function wireCard(card, item) {
    queueAvailability(card, item);
    const btn = card.querySelector('.mv-card-list');
    paintListBtn(btn, isInMyList(item.id));
    btn.onclick = (e) => { e.stopPropagation(); toggleMyList(item); };
    card.onclick = () => openItem(item);
    return card;
}

function buildCard(item) {
    const card = document.createElement('div'); card.className = 'mv-card';
    card.innerHTML = cardBody(item);
    return wireCard(card, item);
}

function buildRankCard(item, rank) {
    const card = document.createElement('div'); card.className = 'mv-card mv-card-rank';
    card.innerHTML = `<span class="mv-rank">${rank}</span><div class="mv-rank-body">${cardBody(item)}</div>`;
    return wireCard(card, item);
}

function errorBlock(message, retry) {
    const el = document.createElement('div'); el.className = 'mv-error';
    el.innerHTML = '<i class="fa-solid fa-plug-circle-xmark"></i><p></p><button type="button" class="mv-btn-ghost">Try again</button>';
    el.querySelector('p').textContent = message;
    el.querySelector('button').onclick = retry;
    return el;
}

async function openGrid(title, def) {
    const view = $('mv-gridview'), gridEl = $('mv-grid');
    state.grid = { def, page: 0, req: ++state.gridReq };
    $('mv-grid-title').textContent = title;
    $('mv').classList.add('is-grid');
    view.hidden = false;
    gridEl.innerHTML = '';
    window.scrollTo({ top: 0, behavior: 'auto' });
    loadGridPage();
}

async function loadGridPage() {
    const g = state.grid, gridEl = $('mv-grid'), t = state.tab;
    if (!g) return;
    const req = g.req;
    gridEl.querySelector('.mv-more')?.remove();
    gridEl.insertAdjacentHTML('beforeend', '<div class="mv-card is-skeleton"><div class="skeleton"></div></div>'.repeat(12));
    try {
        const data = await tmdb(g.def.path, { ...(g.def.params ? g.def.params() : {}), page: g.page + 1 });
        if (req !== state.grid?.req) return;
        g.page++;
        gridEl.querySelectorAll('.is-skeleton').forEach(s => s.remove());
        const items = (data.results || []).filter(i => i.poster_path).map(r => ({ ...r, media_type: r.media_type || t }));
        remember(items);
        items.forEach(item => gridEl.appendChild(buildCard(item)));
        if (!gridEl.children.length) gridEl.innerHTML = '<div class="mv-error"><i class="fa-solid fa-film"></i><p>Nothing here right now.</p></div>';
        else if (data.page < data.total_pages) {
            const more = document.createElement('button'); more.type = 'button'; more.className = 'mv-btn-ghost mv-more'; more.textContent = 'Load more';
            more.onclick = loadGridPage;
            gridEl.appendChild(more);
        }
    } catch (e) {
        if (req !== state.grid?.req) return;
        gridEl.querySelectorAll('.is-skeleton').forEach(s => s.remove());
        gridEl.appendChild(errorBlock("Couldn't reach TMDB. It may be blocked on this network.", (ev) => { ev?.target?.closest('.mv-error')?.remove(); loadGridPage(); }));
    }
}

function closeGrid(scroll = true) {
    if (!state.grid && $('mv-gridview').hidden) return;
    state.grid = null; state.gridReq++;
    $('mv').classList.remove('is-grid');
    $('mv-gridview').hidden = true;
    $('genre-select').value = '';
    if (scroll) window.scrollTo({ top: 0, behavior: 'auto' });
}

async function surpriseMe() {
    const pool = [...state.seen.values()].filter(i => i.media_type === state.tab && !isUnreleased(i) && availability.get(i.id)?.ok !== false);
    if (!pool.length) return notify('info', 'Hang on', 'Still loading titles.');
    openItem(pool[Math.floor(Math.random() * pool.length)]);
}

const availability = new Map();

async function movieAvailability(m) {
    const d = releaseOf(m);
    if (d && d > today()) return { ok: false, msg: `Releases ${formatDate(d)}.` };
    if (d && d < day(-150)) return { ok: true };
    if (availability.has(m.id)) return availability.get(m.id);
    try {
        const data = await Promise.race([tmdb(`/movie/${Number(m.id)}/release_dates`), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3500))]);
        const now = Date.now();
        let home = false, theaters = false;
        for (const c of data.results || []) for (const r of c.release_dates || []) {
            if (Date.parse(r.release_date) > now) continue;
            if (r.type >= 4) home = true;
            else if (r.type === 2 || r.type === 3) theaters = true;
        }
        const result = home ? { ok: true }
            : theaters ? { ok: false, msg: "It's only in theaters right now. It'll be playable once it's out at home." }
            : { ok: false, msg: 'It has no home release yet.' };
        availability.set(m.id, result);
        return result;
    } catch (e) { return { ok: true }; }
}

async function openItem(item) {
    if ((item.media_type || state.tab) === 'tv') return openSeasonExplorer(item);
    const a = await movieAvailability(item);
    if (!a.ok) return notify('info', `${item.title || item.name} isn't out yet`, a.msg);
    playMedia(item, 'movie');
}

function playMedia(item, type) {
    const p = new URLSearchParams({ type, id: item.id, title: item.title || item.name });
    if (type === 'tv') { p.append('season', item.season || 1); p.append('episode', item.episode || 1); }
    if (item.poster_path) p.append('img', img(POSTER, item.poster_path));
    sessionStorage.setItem('currentMovie', JSON.stringify(item));
    window.location.href = `player.html?${p.toString()}`;
}

function resumeLabel(url) {
    try {
        const u = new URL(url, window.location.href), s = u.searchParams.get('season'), e = u.searchParams.get('episode');
        if (s && e) return `S${s} E${e}`;
    } catch (err) { }
    return 'Resume';
}

function initSearch() {
    const input = $('search-input'), box = $('suggestions');
    let timer;
    input.oninput = () => { clearTimeout(timer); timer = setTimeout(searchMedia, 280); };
    input.onkeydown = (e) => {
        if (e.key === 'Enter' && state.searchResults[0]) { e.preventDefault(); pickSuggestion(0); }
        if (e.key === 'Escape') box.classList.remove('show');
    };
    input.onfocus = () => { if (box.innerHTML.trim() && input.value.trim().length >= 2) box.classList.add('show'); };
    document.addEventListener('click', (e) => { if (!input.contains(e.target) && !box.contains(e.target)) box.classList.remove('show'); });
}

async function searchMedia() {
    const input = $('search-input'), box = $('suggestions'), q = input.value.trim(), req = ++state.searchReq;
    if (q.length < 2) { box.classList.remove('show'); state.searchResults = []; return; }
    try {
        const data = await tmdb('/search/multi', { query: q, include_adult: 'false' });
        if (req !== state.searchReq) return;
        let results = (data.results || []).filter(r => (r.media_type === 'movie' || r.media_type === 'tv') && r.poster_path);
        if (window.PhantomUtils?.fuzzySearch && results.length) {
            const ranked = await window.PhantomUtils.fuzzySearch(results, q, { keys: ['title', 'name', 'original_title', 'original_name'], threshold: 0.4 });
            if (req !== state.searchReq) return;
            if (ranked.length) results = ranked;
        }
        state.searchResults = results.slice(0, 7);
        box.innerHTML = state.searchResults.length ? state.searchResults.map((item, i) => {
            const soon = isUnreleased(item);
            const meta = [item.media_type === 'tv' ? 'Series' : 'Movie', soon ? `Soon · ${formatDate(releaseOf(item))}` : yearOf(item)].filter(Boolean).map(esc).join(' · ');
            return `<div class="mv-suggest-item" data-i="${i}">
                <img src="${img('w92', esc(item.poster_path))}" alt="" loading="lazy">
                <div><div class="mv-suggest-title">${esc(item.title || item.name)}</div>
                <div class="mv-suggest-meta">${meta}${soon ? '' : starHtml(item.vote_average)}</div></div>
            </div>`;
        }).join('') : `<div class="mv-suggest-empty">No matches for “${esc(q)}”</div>`;
        box.querySelectorAll('.mv-suggest-item').forEach(el => el.onclick = () => pickSuggestion(Number(el.dataset.i)));
        box.classList.add('show');
    } catch (e) {
        if (req !== state.searchReq) return;
        state.searchResults = [];
        box.innerHTML = '<div class="mv-suggest-empty">Search failed. TMDB may be blocked on this network.</div>';
        box.classList.add('show');
    }
}

function pickSuggestion(i) {
    const item = state.searchResults[i];
    if (!item) return;
    $('suggestions').classList.remove('show');
    openItem(item);
}

const EPISODE_PAGE = 30;

async function openSeasonExplorer(show) {
    state.show = show;
    const modal = $('season-explorer'), seasonsEl = $('seasons-list'), episodesEl = $('episodes-list'), head = $('mv-modal-head');
    $('show-title').textContent = show.name || show.title || '';
    $('show-meta').innerHTML = [esc(yearOf(show)), starHtml(show.vote_average)].filter(Boolean).join('<span class="mv-dot"></span>');
    head.style.backgroundImage = show.backdrop_path ? `url("${img('w780', show.backdrop_path)}")` : '';
    seasonsEl.innerHTML = '<span class="mv-muted">Loading seasons…</span>';
    episodesEl.innerHTML = '';
    modal.hidden = false;
    document.body.classList.add('mv-locked');
    try {
        const data = await tmdb(`/tv/${Number(show.id)}`);
        if (state.show !== show) return;
        if (!show.backdrop_path && data.backdrop_path) head.style.backgroundImage = `url("${img('w780', data.backdrop_path)}")`;
        const seasons = (data.seasons || []).filter(s => s.season_number > 0 && s.episode_count > 0);
        seasonsEl.innerHTML = '';
        if (!seasons.length) { seasonsEl.innerHTML = '<span class="mv-muted">No episodes listed for this show yet.</span>'; return; }
        seasons.forEach((s, i) => {
            const b = document.createElement('button');
            b.type = 'button'; b.className = `mv-season${i === 0 ? ' is-active' : ''}`;
            b.textContent = `Season ${s.season_number}`;
            b.onclick = () => loadEpisodes(show, s.season_number, b);
            seasonsEl.appendChild(b);
        });
        loadEpisodes(show, seasons[0].season_number);
    } catch (e) {
        seasonsEl.innerHTML = '';
        seasonsEl.appendChild(errorBlock("Couldn't load seasons.", () => openSeasonExplorer(show)));
    }
}

async function loadEpisodes(show, season, btn) {
    if (btn) { document.querySelectorAll('.mv-season').forEach(b => b.classList.remove('is-active')); btn.classList.add('is-active'); }
    const listEl = $('episodes-list');
    listEl.innerHTML = '<span class="mv-muted">Loading episodes…</span>';
    try {
        const data = await tmdb(`/tv/${Number(show.id)}/season/${Number(season)}`);
        if (state.show !== show) return;
        const episodes = data.episodes || [];
        listEl.innerHTML = '';
        if (!episodes.length) { listEl.innerHTML = '<span class="mv-muted">No episodes listed for this season.</span>'; return; }
        let shown = 0;
        const more = document.createElement('button'); more.type = 'button'; more.className = 'mv-btn-ghost mv-more';
        const renderMore = () => {
            episodes.slice(shown, shown + EPISODE_PAGE).forEach(ep => listEl.insertBefore(buildEpisode(show, ep), more.isConnected ? more : null));
            shown = Math.min(episodes.length, shown + EPISODE_PAGE);
            if (shown < episodes.length) { more.textContent = `Show more episodes (${episodes.length - shown} left)`; if (!more.isConnected) listEl.appendChild(more); }
            else more.remove();
        };
        more.onclick = renderMore;
        renderMore();
    } catch (e) {
        listEl.innerHTML = '';
        listEl.appendChild(errorBlock("Couldn't load episodes.", () => loadEpisodes(show, season)));
    }
}

function buildEpisode(show, ep) {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'mv-episode';
    const aired = ep.air_date && ep.air_date <= today();
    const still = ep.still_path ? `<img src="${img('w300', esc(ep.still_path))}" alt="" loading="lazy" decoding="async">` : '<i class="fa-solid fa-tv"></i>';
    const meta = aired ? [ep.runtime && `${ep.runtime} min`, formatDate(ep.air_date)].filter(Boolean).join(' · ') : (ep.air_date ? `Airs ${formatDate(ep.air_date)}` : 'Not aired yet');
    el.innerHTML = `<div class="mv-episode-still">${still}<span class="mv-episode-num">${Number(ep.episode_number)}</span></div>
        <div class="mv-episode-text"><div class="mv-episode-title"></div><div class="mv-episode-meta">${esc(meta)}</div><div class="mv-episode-overview"></div></div>`;
    el.querySelector('.mv-episode-title').textContent = ep.name || `Episode ${ep.episode_number}`;
    el.querySelector('.mv-episode-overview').textContent = ep.overview || '';
    if (!aired) el.classList.add('is-unaired');
    el.onclick = () => {
        if (!aired) return notify('info', "This episode hasn't aired yet", ep.air_date ? `Airs ${formatDate(ep.air_date)}.` : '');
        playMedia({ id: show.id, title: show.name || show.title || '', season: ep.season_number, episode: ep.episode_number, poster_path: show.poster_path || '' }, 'tv');
    };
    return el;
}

function closeSeasonExplorer() {
    $('season-explorer').hidden = true;
    state.show = null;
    document.body.classList.remove('mv-locked');
}

function readMyList() { const list = window.PhantomUtils?.readJSON?.('my_list', []); return Array.isArray(list) ? list : []; }
function isInMyList(id) { return readMyList().some(i => Number(i.id) === Number(id)); }

function paintListBtn(btn, inList) {
    if (!btn) return;
    btn.classList.toggle('is-on', inList);
    btn.title = inList ? 'Remove from My List' : 'Add to My List';
    btn.innerHTML = `<i class="fa-solid ${inList ? 'fa-check' : 'fa-plus'}"></i>`;
}

function toggleMyList(item) {
    const list = readMyList(), idx = list.findIndex(i => Number(i.id) === Number(item.id)), title = item.title || item.name || '';
    const added = idx === -1;
    if (added) {
        list.unshift({
            id: item.id, title: item.title, name: item.name, poster_path: item.poster_path, backdrop_path: item.backdrop_path,
            overview: item.overview, release_date: item.release_date, first_air_date: item.first_air_date,
            vote_average: item.vote_average, media_type: item.media_type || state.tab
        });
    } else list.splice(idx, 1);
    localStorage.setItem('my_list', JSON.stringify(list));
    document.querySelectorAll(`.mv-card-list[data-id="${Number(item.id)}"]`).forEach(b => paintListBtn(b, added));
    syncHeroListBtn();
    refreshMyListRow();
    notify(added ? 'success' : 'info', added ? 'Added to My List' : 'Removed from My List', title);
    return added;
}

function refreshMyListRow() {
    const browse = $('mv-browse'), t = state.tab;
    const def = ROWS[t].find(d => d.kind === 'mylist');
    let row = [...browse.children].find(r => r._def === def);
    const items = readMyList().filter(i => (i.media_type || 'movie') === t);
    if (!items.length) { row?.remove(); return; }
    if (!row) {
        row = buildRowShell(def);
        const anchor = [...browse.children].find(r => r._def?.kind !== 'continue');
        browse.insertBefore(row, anchor || null);
    }
    fillRow(row, def, state.rowsReq, t);
}

const HERO_INTERVAL = 9000;
const heroBackdrop = (path) => img(window.innerWidth < 1000 ? 'w780' : 'w1280', path);
const hero = { items: [], index: 0, timer: null, hover: false, layer: 0, req: 0, remaining: HERO_INTERVAL, startedAt: 0 };
const heroReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function initHero() {
    const el = $('mv-hero');
    el.style.setProperty('--mv-interval', `${HERO_INTERVAL}ms`);
    $('mv-hero-play').onclick = () => {
        const item = hero.items[hero.index]; if (!item) return;
        if (item.resume) window.location.href = item.resume.url;
        else openItem(item);
    };
    $('mv-hero-list').onclick = () => { const item = hero.items[hero.index]; if (item) toggleMyList(item); };
    const content = el.querySelector('.mv-hero-content');
    content.addEventListener('mouseenter', () => { hero.hover = true; syncHeroTimer(); });
    content.addEventListener('mouseleave', () => { hero.hover = false; syncHeroTimer(); });
    document.addEventListener('visibilitychange', () => syncHeroTimer());
}

async function heroResumeItem(type) {
    if (window.Settings?.get('historyEnabled') === false) return null;
    const last = (window.ContinueWatching?.read() || []).find(i => i.type === type);
    if (!last) return null;
    let id = last.id;
    try { id = new URL(last.url, window.location.href).searchParams.get('id') || id; } catch (e) { }
    if (!id || isNaN(id)) return null;
    try {
        const d = await tmdb(`/${type}/${Number(id)}`);
        return d.backdrop_path ? { ...d, media_type: type, resume: { url: last.url, label: `Resume ${resumeLabel(last.url)}`.replace('Resume Resume', 'Resume') } } : null;
    } catch (e) { return null; }
}

async function loadHero() {
    const el = $('mv-hero'), type = state.tab, req = ++hero.req;
    clearTimeout(hero.timer); hero.timer = null;
    const source = type === 'movie' ? tmdb('/discover/movie', discoverAtHome()) : tmdb('/trending/tv/day');
    const [data, resume] = await Promise.all([source.catch(() => null), heroResumeItem(type)]);
    if (req !== hero.req) return;
    const items = (data?.results || [])
        .filter(i => i.backdrop_path && i.overview && !isUnreleased(i) && i.id !== resume?.id)
        .slice(0, resume ? 5 : 6)
        .map(i => ({ ...i, media_type: type }));
    if (resume) items.unshift(resume);
    hero.items = items;
    if (!items.length) { el.classList.add('is-empty'); el.classList.remove('is-loading'); return; }
    el.classList.remove('is-empty');
    renderHeroPager();
    showHero(0, true);
    items.forEach(item => loadLogo(item, req));
}

async function loadLogo(item, req) {
    try {
        const data = await tmdb(`/${item.media_type}/${Number(item.id)}/images`, { include_image_language: 'en,null' });
        if (req !== hero.req) return;
        const logos = (data.logos || []).filter(l => l.file_path);
        const logo = logos.find(l => l.iso_639_1 === 'en') || logos[0];
        if (!logo) return;
        item.logo = img('w500', logo.file_path);
        new Image().src = item.logo;
        if (hero.items[hero.index] === item) paintHeroTitle(item);
    } catch (e) { }
}

function paintHeroTitle(item) {
    const title = $('mv-hero-title'), name = item.title || item.name;
    if (item.logo) {
        title.innerHTML = `<img class="mv-hero-logo" src="${esc(item.logo)}" alt="${esc(name)}">`;
        title.classList.add('has-logo');
    } else {
        title.textContent = name;
        title.classList.remove('has-logo');
    }
}

function renderHeroPager() {
    const pager = $('mv-hero-pager');
    pager.innerHTML = '';
    hero.items.forEach((item, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'mv-pager-dot'; b.title = item.title || item.name;
        b.onclick = () => showHero(i);
        pager.appendChild(b);
    });
}

function showHero(i, first = false) {
    const el = $('mv-hero'), item = hero.items[i];
    if (!item) return;
    hero.index = i;
    const imgs = el.querySelectorAll('.mv-hero-img');
    const next = imgs[first ? 0 : 1 - hero.layer], prev = imgs[hero.layer];
    const apply = () => {
        paintHeroTitle(item);
        $('mv-hero-overview').textContent = item.overview;
        $('mv-hero-eyebrow').textContent = item.resume ? 'Pick up where you left off' : (item.media_type === 'tv' ? 'Trending today' : 'New to watch at home');
        $('mv-hero-eyebrow-icon').className = `fa-solid ${item.resume ? 'fa-clock-rotate-left' : item.media_type === 'tv' ? 'fa-fire' : 'fa-house'}`;
        $('mv-hero-play-label').textContent = item.resume ? item.resume.label : 'Play';
        el.classList.toggle('is-resume', !!item.resume);
        $('mv-hero-meta').innerHTML = [esc(item.media_type === 'tv' ? 'Series' : 'Movie'), esc(yearOf(item)), starHtml(item.vote_average)].filter(Boolean).join('<span class="mv-dot"></span>');
        syncHeroListBtn();
        el.querySelectorAll('.mv-pager-dot').forEach((d, n) => d.classList.toggle('is-active', n === i));
        el.classList.remove('is-swapping', 'is-loading');
    };
    const reveal = () => {
        if (prev !== next) prev.classList.remove('is-active');
        next.classList.add('is-active');
        hero.layer = Array.prototype.indexOf.call(imgs, next);
        if (first || heroReducedMotion) apply();
        else { el.classList.add('is-swapping'); setTimeout(apply, 220); }
        syncHeroTimer(true);
        const upcoming = hero.items[(i + 1) % hero.items.length];
        if (upcoming) new Image().src = heroBackdrop(upcoming.backdrop_path);
    };
    next.classList.remove('is-active');
    next.onload = reveal; next.onerror = reveal;
    next.src = heroBackdrop(item.backdrop_path);
    if (next.complete && next.naturalWidth) { next.onload = null; reveal(); }
}

function syncHeroListBtn() {
    const btn = $('mv-hero-list'), item = hero.items[hero.index];
    if (!btn || !item) return;
    const inList = isInMyList(item.id);
    btn.classList.toggle('is-on', inList);
    btn.innerHTML = `<i class="fa-solid ${inList ? 'fa-check' : 'fa-plus'}"></i> ${inList ? 'In My List' : 'My List'}`;
}

function syncHeroTimer(restart = false) {
    const el = $('mv-hero');
    const paused = hero.hover || document.hidden || hero.items.length < 2;
    el.classList.toggle('is-paused', paused);
    el.classList.toggle('is-static', hero.items.length < 2);
    if (restart) { clearTimeout(hero.timer); hero.timer = null; hero.remaining = HERO_INTERVAL; }
    if (paused) {
        if (hero.timer) { clearTimeout(hero.timer); hero.timer = null; hero.remaining = Math.max(0, hero.remaining - (Date.now() - hero.startedAt)); }
        return;
    }
    if (!hero.timer) {
        hero.startedAt = Date.now();
        hero.timer = setTimeout(() => { hero.timer = null; showHero((hero.index + 1) % hero.items.length); }, hero.remaining);
    }
}
