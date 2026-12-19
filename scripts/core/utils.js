window.PhantomUtils = {
    escapeHtml(text) {
        return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    },

    readJSON(key, fallback = null) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    },

    writeJSON(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
    },

    // Returns the sync fn so callers can re-check after content changes.
    bindRail(row, track, threshold = 8) {
        const sync = () => {
            row.classList.toggle('can-left', track.scrollLeft > threshold);
            row.classList.toggle('can-right', track.scrollLeft < track.scrollWidth - track.clientWidth - threshold);
        };
        track.addEventListener('scroll', sync, { passive: true });
        return sync;
    },

    formatTime(seconds) {
        if (isNaN(seconds)) return '0:00';
        return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
    },

    detectRootPrefix(scriptName) {
        const scripts = document.getElementsByTagName('script');
        for (let i = 0; i < scripts.length; i++) {
            const src = scripts[i].getAttribute('src');
            if (src && src.includes(scriptName)) {
                return src.split(scriptName)[0];
            }
        }
        return '';
    },

    normalizeGames(data) {
        if (!Array.isArray(data)) return [];
        return data.map(g => ({
            name: (g.name || g.title),
            url: (g.url || g.file)?.replace('{HTML_URL}', "https://cdn.jsdelivr.net/gh/Destroyed12121/html@main"),
            img: (g.cover || g.img || g.image)?.replace('{COVER_URL}', "https://cdn.jsdelivr.net/gh/Destroyed12121/covers@main")
        }));
    },

    async ensureFuse() {
        if (window.Fuse) return;
        return new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.min.js';
            s.onload = resolve;
            document.head.appendChild(s);
        });
    },

    async fuzzySearch(list, term, options = {}) {
        if (!term) return list;
        await this.ensureFuse();
        const fuse = new window.Fuse(list, {
            threshold: 0.35,
            distance: 100,
            location: 0,
            minMatchCharLength: 2,
            findAllMatches: false,
            useExtendedSearch: true,
            ...options
        });
        return fuse.search(term).map(r => r.item);
    },

    obfuscateLabel(text) {
        if (!text) return '';
        return text.split('').join('⁠');
    },

    obfuscateDynamic(text) {
        if (!text) return '';
        return text.split('').join('⁠');
    }
};

window.TextEngine = {
    obfuscateLabel: window.PhantomUtils.obfuscateLabel,
    obfuscateDynamic: window.PhantomUtils.obfuscateDynamic
};

// Anti-filter: splits keyword words with zero-width spaces in text nodes and placeholders.
(function () {
    'use strict';
    const keywords = [
        'relay', 'games', 'game', 'cloud', 'cloudflare', 'cloudgaming', 'play', 'music',
        'unblocked', 'stealth', 'unblock', 'movie', 'movies', 'watch', 'settings', 'browser',
        'search', 'discord', 'server', 'phantom', 'wisp', 'scramjet', 'sj', 'chat',
    ];
    // Whole-word match only, so one alternation gives the same result as testing each keyword in turn.
    const KEYWORD_RE = new RegExp('\\b(?:' + keywords.join('|') + ')s?\\b', 'gi');
    const LETTER_RE = /[a-zA-Z]/;
    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'TEXTAREA']);
    const split = match => match.split('').join('⁠');
    const seen = new WeakMap();

    function obfuscateText(text) {
        if (!text || !LETTER_RE.test(text) || text.includes('⁠')) return null;
        KEYWORD_RE.lastIndex = 0;
        if (!KEYWORD_RE.test(text)) return null;
        return text.replace(KEYWORD_RE, split);
    }

    function autoObfuscate(node) {
        if (!node) return;
        if (node.nodeType === Node.TEXT_NODE) {
            const value = node.nodeValue;
            if (seen.get(node) === value) return;
            const next = obfuscateText(value);
            if (next !== null) node.nodeValue = next;
            seen.set(node, node.nodeValue);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
            if (SKIP_TAGS.has(node.tagName.toUpperCase())) return;
            for (let child = node.firstChild; child; child = child.nextSibling) autoObfuscate(child);
            const p = node.getAttribute('placeholder');
            const next = p && obfuscateText(p);
            if (next) node.setAttribute('placeholder', next);
        }
    }

    const pending = new Set();
    let scheduled = false;
    function flush() {
        if (!scheduled) return;
        scheduled = false;
        const nodes = [...pending];
        pending.clear();
        nodes.forEach(autoObfuscate);
    }
    function schedule() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(flush);
        setTimeout(flush, 100); // rAF is paused in background tabs
    }

    const init = () => {
        autoObfuscate(document.body);
        const observer = new MutationObserver(mutations => {
            for (const mutation of mutations) mutation.addedNodes.forEach(node => pending.add(node));
            if (pending.size) schedule();
        });
        if (document.body) observer.observe(document.body, { childList: true, subtree: true });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
