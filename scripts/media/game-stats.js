(function () {
    'use strict';
    const STATS_KEY = 'phantom_game_stats_v1';
    const RECENT_KEY = 'recent_games';

    // Kept local: on the homepage utils.js is injected async by topbar.js, so PhantomUtils may not exist yet.
    function read(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    }
    function write(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    }
    function readStats() {
        const raw = read(STATS_KEY, {});
        return raw && typeof raw === 'object' ? raw : {};
    }
    function keyFor(gameOrUrl) {
        if (typeof gameOrUrl === 'string') return gameOrUrl;
        return gameOrUrl?.url || gameOrUrl?.name || '';
    }
    function historyOn() {
        try { return window.Settings?.get('historyEnabled') !== false; } catch { return true; }
    }
    function recent() {
        const rows = read(RECENT_KEY, []);
        return Array.isArray(rows) ? rows.filter(Boolean) : [];
    }
    function recordOpen(game) {
        if (!historyOn() || !game) return null;
        const key = keyFor(game);
        if (!key) return null;
        const now = Date.now();
        const all = readStats();
        const prev = all[key] || {};
        all[key] = {
            opens: (prev.opens || 0) + 1,
            playSec: prev.playSec || 0,
            firstPlayed: prev.firstPlayed || now,
            lastPlayed: now,
            name: game.name || prev.name || '',
            img: game.img || prev.img || '',
            url: game.url || prev.url || key
        };
        write(STATS_KEY, all);
        const list = recent().filter((g) => (g.url || g.name) !== (game.url || game.name));
        list.unshift({ name: game.name, url: game.url, img: game.img || '', type: 'game', developer: game.developer || '', developerLink: game.developerLink || '', timestamp: now });
        write(RECENT_KEY, list.slice(0, 10));
        return all[key];
    }
    function addPlaySeconds(gameOrUrl, secs) {
        if (!historyOn()) return;
        secs = Math.floor(Number(secs) || 0);
        if (secs <= 0) return;
        const key = keyFor(gameOrUrl);
        if (!key) return;
        const all = readStats();
        const prev = all[key] || { opens: 0, playSec: 0 };
        prev.playSec = (prev.playSec || 0) + secs;
        prev.lastPlayed = Date.now();
        all[key] = prev;
        write(STATS_KEY, all);
    }
    function get(gameOrUrl) {
        return readStats()[keyFor(gameOrUrl)] || null;
    }
    function formatPlaytime(totalSec) {
        totalSec = Math.max(0, Math.floor(Number(totalSec) || 0));
        if (totalSec < 60) return `${totalSec}s`;
        const m = Math.floor(totalSec / 60);
        if (m < 60) return `${m}m`;
        const h = Math.floor(m / 60);
        if (h < 24) {
            const rm = m % 60;
            return rm ? `${h}h ${rm}m` : `${h}h`;
        }
        const d = Math.floor(h / 24);
        const rh = h % 24;
        return rh ? `${d}d ${rh}h` : `${d}d`;
    }
    function timeAgo(ts) {
        if (!ts) return '';
        const s = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000));
        if (s < 5) return 'just now';
        if (s < 60) return `${s}s ago`;
        const m = Math.floor(s / 60);
        if (m < 60) return `${m}m ago`;
        const h = Math.floor(m / 60);
        if (h < 24) return `${h}h ago`;
        const d = Math.floor(h / 24);
        if (d < 30) return `${d}d ago`;
        const mo = Math.floor(d / 30);
        if (mo < 12) return `${mo}mo ago`;
        return `${Math.floor(mo / 12)}y ago`;
    }
    window.GameStats = { recordOpen, addPlaySeconds, get, formatPlaytime, timeAgo, keyFor, recent, historyOn };
})();
