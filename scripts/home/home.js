(function () {
    const $ = id => document.getElementById(id);
    const picks = ['Slope', 'Retro Bowl', '1v1.LOL', 'Drift Boss', 'Geometry Dash', 'Cookie Clicker', 'Smash Karts', 'OvO', 'Basketball Stars', '2048', 'Moto X3M', 'Basket Bros', 'Stickman Hook', 'Drive Mad', 'Run 3'];
    const normalize = name => window.Gloader.normalize(name);
    const names = new Map(picks.map(title => [normalize(title), title]));
    const discover = url => `discover/index.html#${encodeURIComponent(url)}`;
    const catalog = window.Gloader.load('multi').catch(() => []);

    function gameItem(game) {
        const title = names.get(normalize(game.name)) || game.name;
        const params = new URLSearchParams({ type: 'game', title, url: game.url, img: game.img || '' });
        return { title, href: `pages/player.html?${params}`, img: game.img, fallback: game.coverFallback,
            icon: 'fa-solid fa-gamepad', kind: 'game', sub: 'Game' };
    }

    let byName = new Map();
    function recents() {
        if (!window.GameStats.historyOn()) return [];
        const items = [];
        for (const game of window.GameStats.recent()) {
            if (!game.name || !game.url) continue;
            const item = gameItem(game);
            item.img ||= byName.get(normalize(item.title))?.img;
            if (/^(?:pages\/)?player\.html\?/.test(game.url)) item.href = game.url.replace(/^(?:pages\/)?/, 'pages/');
            items.push({ ...item, time: game.timestamp });
        }
        for (const video of window.ContinueWatching.read()) {
            if (!video.url || !/^(?:https?:\/\/|\/?(?:pages\/)?(?:player|watch)\.html)/i.test(video.url)) continue;
            const sub = video.episode ? `S${video.season || 1} E${video.episode}` : video.type === 'movie' ? 'Movie' : 'Video';
            items.push({ title: video.title, href: video.url.replace(/^(player|watch)\.html/, 'pages/$1.html'),
                img: video.poster, kind: 'media', sub, icon: 'fa-solid fa-film', time: video.timestamp,
                progress: Math.min(100, Math.max(0, Number(video.progress?.percentage) || 0)) });
        }
        const seen = new Set();
        return items.sort((a, b) => (b.time || 0) - (a.time || 0)).filter(item => {
            const key = item.kind + ':' + (normalize(item.title) || item.title);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    function thumbnail(item, failed) {
        const art = document.createElement('span');
        art.className = 'thumbnail';
        const icon = document.createElement('i');
        icon.className = item.icon;
        icon.setAttribute('aria-hidden', 'true');
        art.append(icon);
        if (item.img) {
            const img = new Image();
            img.alt = '';
            img.onload = () => icon.remove();
            img.onerror = () => {
                if (item.fallback && img.getAttribute('src') !== item.fallback) {
                    img.src = item.fallback;
                    return;
                }
                img.remove();
                failed?.();
            };
            img.src = item.img;
            art.append(img);
        }
        return art;
    }

    window.PhantomHome = { catalog, gameItem, discover, recents, thumbnail };


    function greet() {
        const hour = new Date().getHours();
        const period = hour < 5 ? 'lateNight' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 22 ? 'evening' : 'night';
        const fallback = { lateNight: 'Still up?', morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Good evening' };
        const quotes = (window.SITE_CONFIG?.greetingQuotes || []).filter(q => typeof q === 'string' && q.trim());
        const text = quotes.length && Math.random() < 0.25
            ? quotes[Math.floor(Math.random() * quotes.length)].replace(/\*+/g, '')
            : window.SITE_CONFIG?.greetings?.[period] || fallback[period];
        document.body.dataset.time = period === 'lateNight' ? 'night' : period;
        const el = $('greeting');
        el.textContent = '';
        const isEmoji = s => /[^\x00-\x7F]/.test(s) && /\p{Extended_Pictographic}/u.test(s);
        const push = (s, emoji) => {
            if (!s) return;
            if (!emoji) { el.append(s); return; }
            const span = document.createElement('span');
            span.className = 'greeting-emoji';
            span.textContent = s;
            el.append(span);
        };
        if (window.Intl?.Segmenter) {
            for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) push(segment, isEmoji(segment));
        } else {
            for (const part of text.split(/(\p{Extended_Pictographic}(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}])?)/gu)) push(part, isEmoji(part));
        }
    }

    function clock() {
        const now = new Date();
        const hour = now.getHours();
        $('time-icon').className = hour >= 6 && hour < 18 ? 'fa-regular fa-sun' : 'fa-regular fa-moon';
        $('today').textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
        $('clock').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        setTimeout(clock, 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
    }

    let popular = [];
    let recent = [];
    let live = new Map();
    const broken = new Set();
    const shelf = $('shelf');

    function tile(item, suggested) {
        const link = document.createElement('a');
        link.className = 'tile';
        link.href = item.href;
        const playing = item.kind === 'game' ? live.get(normalize(item.title)) : 0;
        link.title = [item.title, item.time && window.GameStats.timeAgo(item.time), playing && `${playing} playing now`].filter(Boolean).join(' · ');
        const art = thumbnail(item, () => {
            if (!suggested || !link.isConnected) return;
            broken.add(item.img);
            renderShelf();
        });
        if (item.progress) {
            const bar = document.createElement('progress');
            bar.max = 100;
            bar.value = item.progress;
            bar.setAttribute('aria-label', 'Watched');
            art.append(bar);
        }
        if (playing) {
            const badge = document.createElement('span');
            badge.className = 'tile-live';
            badge.textContent = playing;
            badge.setAttribute('aria-label', `${playing} playing now`);
            art.append(badge);
        }
        const title = document.createElement('span');
        title.className = 'tile-name';
        title.textContent = item.title;
        link.append(art, title);
        return link;
    }

    function ranked() {
        if (!live.size) return popular;
        const extra = [];
        for (const key of live.keys()) {
            const game = byName.get(key);
            if (game && !popular.some(p => normalize(p.title) === key)) extra.push(gameItem(game));
        }
        const count = item => live.get(normalize(item.title)) || 0;
        return [...popular, ...extra].map((item, i) => ({ item, i })).sort((a, b) => count(b.item) - count(a.item) || a.i - b.i).map(x => x.item);
    }

    function renderShelf() {
        if (!byName.size) return;
        const layout = getComputedStyle(shelf);
        const size = Number(layout.getPropertyValue('--slots'));
        const history = recent.slice(0, Number(layout.getPropertyValue('--recents')));
        const seen = new Set(history.filter(item => item.kind === 'game').map(item => normalize(item.title)));
        const games = ranked().filter(item => !seen.has(normalize(item.title)) && !broken.has(item.img)).slice(0, size - history.length);
        for (const [section, items] of [[$('recent'), history], [$('popular'), games]]) {
            section.hidden = !items.length;
            section.style.gridColumn = `span ${items.length || 1}`;
            section.querySelector('.tiles').replaceChildren(...items.map(item => tile(item, section.id === 'popular')));
        }
        const playingNow = [...live.values()].reduce((a, b) => a + b, 0);
        $('popular-title').textContent = playingNow ? 'Popular right now' : 'Popular games';
        shelf.hidden = !history.length && !games.length;
        shelf.classList.toggle('short', !games.length);
        shelf.classList.remove('pending');
    }

    async function loadShelf() {
        const games = await catalog;
        byName = new Map(games.filter(g => g.url && g.img).map(g => [normalize(g.name), g]));
        recent = recents();
        popular = Array.from(names.keys(), key => byName.get(key)).filter(Boolean).map(gameItem);
        if (popular.length < 10) {
            for (const [key, game] of byName) {
                if (!names.has(key) && !/suggest|discord|\.gg\//i.test(game.name)) popular.push(gameItem(game));
                if (popular.length >= 16) break;
            }
        }
        renderShelf();
    }

    function updateActivity({ detail }) {
        const next = new Map();
        for (const row of Array.isArray(detail?.activity) ? detail.activity : []) {
            const match = /^Playing:\s*(.+)$/i.exec(row?.activity);
            const count = Number(row?.cnt);
            if (!match || !(count > 0)) continue;
            const key = normalize(match[1]);
            next.set(key, (next.get(key) || 0) + count);
        }
        const same = next.size === live.size && [...next].every(([k, v]) => live.get(k) === v);
        live = next;
        if (!same) renderShelf();
    }

    window.addEventListener('phantom-activity-update', updateActivity);
    window.addEventListener('pageshow', e => { if (e.persisted) loadShelf(); });
    document.addEventListener('DOMContentLoaded', () => {
        greet();
        clock();
        loadShelf();
        if (window.lucide) window.lucide.createIcons();
        let previousLayout = getComputedStyle(shelf).getPropertyValue('--slots');
        window.addEventListener('resize', () => {
            const slots = getComputedStyle(shelf).getPropertyValue('--slots');
            if (slots !== previousLayout && !shelf.classList.contains('pending')) renderShelf();
            previousLayout = slots;
        });
    });
})();