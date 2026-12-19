(function () {
    'use strict';

    const CONTINUE_KEY = 'continue_watching';
    const LEGACY_KEYS = ['watch_history'];
    const MAX_ITEMS = 15;

    function isRecord(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function pickString(record, keys) {
        for (const key of keys) {
            const value = record[key];
            if (typeof value === 'string' && value.trim()) return value;
        }
        return '';
    }

    function pickNumber(record, keys) {
        for (const key of keys) {
            const value = record[key];
            if (typeof value === 'number' && Number.isFinite(value)) return value;
        }
        return undefined;
    }

    function normalizeType(value) {
        const type = String(value || '').toLowerCase();
        if (['movie', 'tv', 'game', 'video', 'gnmath', 'twitch'].includes(type)) return type;
        return 'video';
    }

    function normalizeItem(raw) {
        if (!isRecord(raw)) return null;
        const url = pickString(raw, ['url', 'href', 'link']);
        const title = pickString(raw, ['title', 'name', 'label']) || 'Untitled';
        const poster = pickString(raw, ['poster', 'img', 'thumb', 'thumbnail', 'artwork']);
        const id = pickString(raw, ['id', 'key']) || url || title;
        const type = normalizeType(raw.type || raw.media_type || raw.kind);
        const season = pickNumber(raw, ['season', 's']);
        const episode = pickNumber(raw, ['episode', 'e', 'ep']);
        const timestamp = pickNumber(raw, ['timestamp', 'updatedAt', 'time']) || 0;
        const item = { id, title, poster, url, type, timestamp };
        if (season !== undefined) item.season = season;
        if (episode !== undefined) item.episode = episode;
        if (isRecord(raw.progress)) item.progress = raw.progress;
        return item;
    }

    function readRawLists() {
        const lists = [];
        for (const key of [CONTINUE_KEY, ...LEGACY_KEYS]) {
            try {
                const parsed = JSON.parse(localStorage.getItem(key) || '[]');
                if (Array.isArray(parsed)) lists.push({ key, items: parsed });
            } catch {
                lists.push({ key, items: [] });
            }
        }
        return lists;
    }

    function readContinueWatching() {
        const merged = new Map();
        for (const { items } of readRawLists()) {
            for (const raw of items) {
                const item = normalizeItem(raw);
                if (!item || (!item.url && !item.id)) continue;
                const key = item.url || `${item.type}:${item.id}`;
                if (!merged.has(key)) merged.set(key, item);
            }
        }
        return Array.from(merged.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    }

    function writeContinueWatching(items) {
        const clean = (Array.isArray(items) ? items : [])
            .map(normalizeItem)
            .filter(Boolean)
            .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
            .slice(0, MAX_ITEMS);
        localStorage.setItem(CONTINUE_KEY, JSON.stringify(clean));
        for (const key of LEGACY_KEYS) {
            try { localStorage.removeItem(key); } catch {}
        }
        return clean;
    }

    function upsertContinueWatching(item) {
        const normalized = normalizeItem(item);
        if (!normalized) return readContinueWatching();
        normalized.timestamp = Date.now();
        const items = readContinueWatching().filter((entry) => {
            const key = entry.url || `${entry.type}:${entry.id}`;
            const nextKey = normalized.url || `${normalized.type}:${normalized.id}`;
            return key !== nextKey;
        });
        items.unshift(normalized);
        return writeContinueWatching(items);
    }

    function removeContinueWatching(predicate) {
        const test = typeof predicate === 'function' ? predicate : (item) => item.url === predicate;
        return writeContinueWatching(readContinueWatching().filter((item) => !test(item)));
    }

    window.ContinueWatching = {
        KEY: CONTINUE_KEY,
        read: readContinueWatching,
        write: writeContinueWatching,
        upsert: upsertContinueWatching,
        remove: removeContinueWatching,
        normalize: normalizeItem
    };
})();
