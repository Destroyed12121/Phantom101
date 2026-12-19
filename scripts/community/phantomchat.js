(function () {
    'use strict';
    if (window.PhantomChatWidget) return;

    const CHAT_URL = 'https://chat.leelive2021.workers.dev';
    const STORAGE_KEY = 'phantom_chat_user';
    const MAX_MSG = 300;
    const MAX_KEEP = 300;
    const GROUP_GAP = 5 * 60 * 1000;
    const RESYNC_MS = 20000;

    const NAME_COLORS = [
        '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
        '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
        '#F1948A', '#82E0AA', '#F8C471', '#AED6F1', '#D7BDE2',
        '#A3E4D7', '#FAD7A0', '#A9CCE3', '#D5A6BD', '#B4D7A8',
    ];

    const PALETTES = [
        ['#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF', '#9B5DE5'],
        ['#F15BB5', '#FEE440', '#00BBF9', '#00F5D4', '#9B5DE5'],
        ['#264653', '#2A9D8F', '#E9C46A', '#F4A261', '#E76F51'],
        ['#FF9F1C', '#FFBF69', '#CBF3F0', '#2EC4B6', '#5E60CE'],
        ['#EF476F', '#FFD166', '#06D6A0', '#118AB2', '#073B4C'],
        ['#FFADAD', '#FFD6A5', '#CAFFBF', '#9BF6FF', '#BDB2FF'],
        ['#8338EC', '#3A86FF', '#FF006E', '#FB5607', '#FFBE0B'],
    ];

    const EMOJI = {
        smile: '😊', grin: '😁', joy: '😂', rofl: '🤣', wink: '😉', blush: '☺️', yum: '😋', cool: '😎',
        love: '😍', kiss: '😘', hug: '🤗', think: '🤔', shush: '🤫', eyeroll: '🙄', smirk: '😏', neutral: '😐',
        unamused: '😒', sweat: '😅', relieved: '😌', sleepy: '😴', drool: '🤤', nerd: '🤓', clown: '🤡', cowboy: '🤠',
        party_face: '🥳', pleading: '🥺', cry: '😢', sob: '😭', angry: '😡', rage: '🤬', scream: '😱', shock: '😮',
        flushed: '😳', dizzy: '😵', vomit: '🤮', sick: '🤒', mask: '😷', zany: '🤪', upside: '🙃', melt: '🫠',
        salute: '🫡', skull: '💀', ghost: '👻', alien: '👽', robot: '🤖', poop: '💩', devil: '😈', moai: '🗿',
        eyes: '👀', brain: '🧠', thumbsup: '👍', thumbsdown: '👎', clap: '👏', pray: '🙏', wave: '👋', ok: '👌',
        muscle: '💪', point: '👉', fingers_crossed: '🤞', handshake: '🤝', raised: '🙌', fist: '✊', peace: '✌️', heart: '❤️',
        orange_heart: '🧡', yellow_heart: '💛', green_heart: '💚', blue_heart: '💙', purple_heart: '💜', black_heart: '🖤', broken_heart: '💔', sparkling_heart: '💖',
        fire: '🔥', sparkles: '✨', star: '⭐', zap: '⚡', boom: '💥', '100': '💯', check: '✅', x: '❌',
        warning: '⚠️', question: '❓', exclamation: '❗', party: '🎉', confetti: '🎊', gift: '🎁', trophy: '🏆', medal: '🥇',
        crown: '👑', gem: '💎', money: '💰', rocket: '🚀', game: '🎮', dice: '🎲', music: '🎵', headphones: '🎧',
        popcorn: '🍿', pizza: '🍕', burger: '🍔', fries: '🍟', taco: '🌮', cookie: '🍪', cake: '🍰', coffee: '☕',
        cat: '🐱', dog: '🐶', fox: '🦊', bear: '🐻', panda: '🐼', frog: '🐸', monkey: '🙈', unicorn: '🦄',
        sun: '☀️', moon: '🌙', cloud: '☁️', rain: '🌧️', snow: '❄️', rainbow: '🌈', earth: '🌍', car: '🚗',
    };

    const COMMANDS = [
        { name: 'help', args: '', desc: 'Show commands and formatting' },
        { name: 'bold', args: '[text]', desc: 'Type in bold (Ctrl+B)', fmt: 'bold' },
        { name: 'italic', args: '[text]', desc: 'Type in italics (Ctrl+I)', fmt: 'italic' },
        { name: 'strikethrough', args: '[text]', desc: 'Cross text out (Ctrl+Shift+X)', fmt: 'strike' },
        { name: 'spoiler', args: '[text]', desc: 'Hide text until clicked (Ctrl+Shift+H)', fmt: 'spoiler' },
        { name: 'me', args: '<action>', desc: 'Say something as an action' },
        { name: 'nick', args: '<name>', desc: 'Change your nickname' },
        { name: 'join', args: '<room> [password]', desc: 'Join or create a room' },
        { name: 'leave', args: '', desc: 'Go back to #global' },
        { name: 'rooms', args: '', desc: 'Browse rooms' },
        { name: 'dm', args: '<name or #id>', desc: 'Open a direct message' },
        { name: 'block', args: '<name>', desc: 'Hide someone\'s messages' },
        { name: 'unblock', args: '<name>', desc: 'Show them again' },
        { name: 'tag', args: '[label | off]', desc: 'Send as admin with your own tag', admin: 'admin_send' },
        { name: 'mute', args: '<user> [time]', desc: 'Mute (e.g. 10min, 1d, 0.5yr)', admin: 'mute_uid' },
        { name: 'unmute', args: '<user>', desc: 'Lift a mute', admin: 'unmute_uid' },
        { name: 'clear', args: '', desc: 'Clear your view (only for you)' },
        { name: 'roll', args: '[sides]', desc: 'Roll a die' },
        { name: 'flip', args: '', desc: 'Flip a coin' },
        { name: 'shrug', args: '[text]', desc: '¯\\_(ツ)_/¯' },
        { name: 'tableflip', args: '[text]', desc: '(╯°□°)╯︵ ┻━┻' },
        { name: 'unflip', args: '[text]', desc: '┬─┬ノ( º _ ºノ)' },
        { name: 'lenny', args: '[text]', desc: '( ͡° ͜ʖ ͡°)' },
    ];

    const ICONS = {
        chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
        inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
        sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
        expand: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
        shrink: '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>',
        close: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
        back: '<polyline points="15 18 9 12 15 6"/>',
        down: '<polyline points="6 9 12 15 18 9"/>',
        reply: '<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
        at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/>',
        copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
        smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
        send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
        lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
        hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
        plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
        slash: '<line x1="16" y1="3" x2="8" y2="21"/>',
        shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
        pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
        trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
        shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
    };

    const S = {
        user: loadUser(),
        open: false,
        view: 'chat',
        room: '',
        roomPass: '',
        messages: [],
        online: 0,
        es: null,
        connected: false,
        retry: 0,
        retryTimer: null,
        statusTimer: null,
        resyncTimer: null,
        last: null,
        newBelow: 0,
        unread: 0,
        mentioned: false,
        dmTarget: null,
        dmThread: null,
        dmInbox: [],
        dmUnread: {},
        replyTo: null,
        welcome: null,
        rooms: [],
        pop: null,
        ac: null,
        card: null,
        sending: false,
        adminTag: '',
        avatars: true,
        editing: null,
    };
    const E = {};
    let audioCtx = null;

    (function parseRoom() {
        const cr = String(S.user.currentRoom || '');
        const i = cr.indexOf(':');
        S.room = i < 0 ? cr : cr.slice(0, i);
        S.roomPass = i < 0 ? '' : cr.slice(i + 1);
    })();

    function loadUser() {
        let d = {};
        try { d = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { }
        const canonical = localStorage.getItem('phantom_user_id') || '';
        if (/^\d+$/.test(canonical)) d.uid = canonical;
        else if (!/^\d+$/.test(String(d.uid || ''))) d.uid = '';
        d.rooms = Array.isArray(d.rooms) ? d.rooms.filter(r => r && typeof r === 'object' && r.name) : [];
        d.blocked = Array.isArray(d.blocked) ? d.blocked : [];
        d.prefs = Object.assign({ sound: true, alerts: true, compact: false, ids: true, expanded: false }, d.prefs || {});
        d.seen = d.seen && typeof d.seen === 'object' ? d.seen : {};
        d.avatar = String(d.avatar || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); } catch { }
        return d;
    }

    const KEYS_STORE = 'phantom_chat_keys';
    let editKeys = (() => {
        try {
            const o = JSON.parse(localStorage.getItem(KEYS_STORE));
            return o && typeof o === 'object' ? o : {};
        } catch { return {}; }
    })();

    function storeKeys() {
        try { localStorage.setItem(KEYS_STORE, JSON.stringify(editKeys)); } catch { }
    }

    function saveKey(id, key) {
        editKeys[id] = key;
        const ids = Object.keys(editKeys);
        if (ids.length > 300) ids.slice(0, ids.length - 300).forEach(k => delete editKeys[k]);
        storeKeys();
    }

    function dropKey(id) {
        delete editKeys[id];
        storeKeys();
    }

    function saveUser() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S.user)); } catch { }
    }

    function applyUid(next) {
        next = String(next || '');
        if (!/^\d+$/.test(next) || next === S.user.uid) return false;
        S.user.uid = next;
        saveUser();
        return true;
    }

    window.addEventListener('phantom-admin-changed', () => {
        modCache = { at: 0, xt: null, chat: null };
        if (S.adminTag && !adminCan('chat', 'admin_send')) setAdminTag('');
        renderTagChip();
        if (E.panel && S.view === 'chat') renderChat(true);
        if (E.panel && S.view === 'rooms') drawRooms();
    });

    window.addEventListener('phantom-identity-changed', e => {
        if (applyUid(e.detail && e.detail.uid) && E.bubble && S.user.name) connect();
    });
    window.addEventListener('storage', e => {
        if (e.key === 'phantom_user_id' && applyUid(e.newValue) && E.bubble && S.user.name) connect();
    });

    function icon(name, size = 16) {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    function esc(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    }

    function el(tag, attrs, html) {
        const n = document.createElement(tag);
        for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
        if (html) n.innerHTML = html;
        return n;
    }

    function colorFor(name) {
        let h = 0;
        for (let i = 0; i < name.length; i++) { h = ((h << 5) - h) + name.charCodeAt(i); h |= 0; }
        return NAME_COLORS[Math.abs(h) % NAME_COLORS.length];
    }

    function safeColor(c, name) {
        return /^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : colorFor(String(name || '?'));
    }

    function hash32(s) {
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return h >>> 0;
    }

    function rng(seed) {
        let a = seed;
        return () => {
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function lum(hex) {
        const n = parseInt(hex.slice(1), 16);
        return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
    }

    const AV_CACHE = new Map();
    function avatarSvg(seed) {
        seed = String(seed || '?');
        if (AV_CACHE.has(seed)) return AV_CACHE.get(seed);
        const r = rng(hash32(seed));
        const pal = PALETTES[Math.floor(r() * PALETTES.length)];
        const bi = Math.floor(r() * 5);
        const bg = pal[bi];
        const fg = pal[(bi + 1 + Math.floor(r() * 4)) % 5];
        const ink = lum(fg) > 0.55 ? '#111' : '#fff';
        const rot = Math.floor(r() * 360);
        const tx = r() * 16 - 8, ty = r() * 16 - 8;
        const round = r() > 0.4 ? 36 : 8;
        const scale = 1 + r() * 0.2;
        const frot = Math.floor(r() * 20 - 10);
        const spread = r() * 2.5;
        const open = r() > 0.55;
        const my = 19 + r() * 2;
        const mouth = open
            ? `<path d="M13 ${my.toFixed(1)} a1 .75 0 0 0 10 0" fill="${ink}"/>`
            : `<path d="M15 ${my.toFixed(1)} c2 1 4 1 6 0" stroke="${ink}" fill="none" stroke-linecap="round"/>`;
        const svg = `<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="36" height="36" fill="${bg}"/><rect width="36" height="36" rx="${round}" fill="${fg}" transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${rot} 18 18) scale(${scale.toFixed(2)})"/><g transform="translate(${(tx / 2).toFixed(1)} ${(ty / 2).toFixed(1)}) rotate(${frot} 18 18)">${mouth}<rect x="${(14 - spread).toFixed(1)}" y="14" width="1.5" height="2" rx="1" fill="${ink}"/><rect x="${(20 + spread).toFixed(1)}" y="14" width="1.5" height="2" rx="1" fill="${ink}"/></g></svg>`;
        AV_CACHE.set(seed, svg);
        return svg;
    }

    function cleanTag(v) {
        return String(v || '').replace(/[^\w \-.!+]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
    }

    const TAG_KEY = 'phantom_chat_tag';

    function loadTag() {
        try { return cleanTag(sessionStorage.getItem(TAG_KEY)); } catch { return ''; }
    }

    function setAdminTag(tag) {
        S.adminTag = cleanTag(tag);
        try { S.adminTag ? sessionStorage.setItem(TAG_KEY, S.adminTag) : sessionStorage.removeItem(TAG_KEY); } catch { }
        renderTagChip();
    }

    function renderTagChip() {
        if (!E.tagchip) return;
        const on = !!S.adminTag && !!adminSession();
        E.tagchip.innerHTML = on ? `<button data-act="untag" title="Sending with this tag — click to stop">${esc(S.adminTag)} ✕</button>` : '';
    }

    function cleanAv(v) {
        return String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
    }

    function seedFor(m) {
        return cleanAv(m.avatar) || showUid(m.uid) || 'n' + String(m.name || '').toLowerCase();
    }

    function mySeed() {
        return S.user.avatar || seedFor({ uid: S.user.uid, name: S.user.name });
    }

    function av(seed, cls, attrs) {
        return `<div class="pc-avatar${cls ? ' ' + cls : ''}"${attrs || ''}>${avatarSvg(seed)}</div>`;
    }

    function showUid(u) {
        return /^\d+$/.test(String(u || '')) ? String(u) : '';
    }

    function hasId() {
        return /^\d+$/.test(S.user.uid || '');
    }

    function isMine(m) {
        if (hasId() && showUid(m.uid)) return m.uid === S.user.uid;
        return !m.admin && m.name === S.user.name;
    }

    function mentionsMe(text) {
        const n = S.user.name;
        return !!n && String(text).toLowerCase().includes('@' + n.toLowerCase());
    }

    function isBlocked(m) {
        if (m.admin) return false;
        const name = String(m.name || '').toLowerCase();
        return S.user.blocked.some(b => (b.uid && showUid(m.uid) && b.uid === m.uid) || (b.name && b.name.toLowerCase() === name));
    }

    function sameDay(a, b) {
        a = new Date(a); b = new Date(b);
        return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    }

    function stamp(ts) {
        const d = new Date(ts), now = new Date(), y = new Date();
        y.setDate(now.getDate() - 1);
        if (sameDay(d, now)) return `Today at ${clock(ts)}`;
        if (sameDay(d, y)) return `Yesterday at ${clock(ts)}`;
        return `${d.toLocaleDateString()} ${clock(ts)}`;
    }

    function clock(ts) {
        return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }

    function ago(ts) {
        if (!ts) return 'a while ago';
        const s = (Date.now() - ts) / 1000;
        if (s < 60) return 'just now';
        if (s < 3600) return Math.floor(s / 60) + 'm ago';
        if (s < 86400) return Math.floor(s / 3600) + 'h ago';
        return Math.floor(s / 86400) + 'd ago';
    }

    function shortcodes(text) {
        return text.replace(/:([a-z0-9_+]+):/gi, (m, k) => EMOJI[k.toLowerCase()] || m);
    }

    const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\s)+$/u;
    function isJumbo(t) {
        const s = String(t).trim();
        return !!s && s.length <= 24 && EMOJI_ONLY.test(s) && /\p{Extended_Pictographic}/u.test(s) && !/[0-9#*]/.test(s);
    }

    function fmt(raw) {
        let s = esc(raw);
        const codes = [];
        s = s.replace(/`([^`\n]{1,200})`/g, (_, c) => { codes.push(c); return `${codes.length - 1}`; });
        s = s.replace(/\|\|(.+?)\|\|/g, '<span class="pc-spoiler" title="Click to reveal">$1</span>');
        s = s.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
        s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
        s = s.replace(/~~(.+?)~~/g, '<del>$1</del>');
        s = s.replace(/(^|[\s(])@(\w{2,20})/g, (m, pre, n) => {
            const me = S.user.name && n.toLowerCase() === S.user.name.toLowerCase();
            return `${pre}<span class="pc-mention${me ? ' me' : ''}" data-name="${n}">@${n}</span>`;
        });
        const lines = s.split('\n');
        let out = '';
        lines.forEach((ln, i) => {
            if (ln.startsWith('&gt; ')) out += `<span class="pc-quote">${ln.slice(5) || ' '}</span>`;
            else {
                out += ln;
                const next = lines[i + 1];
                if (next !== undefined && !next.startsWith('&gt; ')) out += '\n';
            }
        });
        return out.replace(/(\d+)/g, (_, i) => `<code>${codes[+i] ?? ''}</code>`);
    }

    function norm(m) {
        return {
            id: String(m.id),
            name: String(m.name || 'anon'),
            uid: String(m.uid || ''),
            message: String(m.message || ''),
            color: m.color,
            ts: Number(m.ts) || Date.now(),
            replyTo: m.replyTo && typeof m.replyTo === 'object' && m.replyTo.id ? m.replyTo : null,
            avatar: cleanAv(m.avatar),
            edited: !!m.edited,
            tag: cleanTag(m.tag),
            admin: !!m.admin,
        };
    }

    function normDM(d) {
        return norm({ id: d.id, name: d.fromName || d.name, uid: d.from, message: d.message, ts: d.ts, color: d.color, avatar: d.avatar });
    }

    async function api(path, body) {
        try {
            const res = await fetch(CHAT_URL + path, body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            } : undefined);
            let data = {};
            try { data = await res.json(); } catch { }
            return { ok: res.ok, status: res.status, data };
        } catch {
            return { ok: false, status: 0, data: {} };
        }
    }

    function ping(kind) {
        if (!S.user.prefs.sound) return;
        try {
            audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
            const t = audioCtx.currentTime;
            (kind === 'mention' ? [880, 1320] : [660]).forEach((f, i) => {
                const o = audioCtx.createOscillator(), g = audioCtx.createGain();
                o.type = 'sine';
                o.frequency.value = f;
                o.connect(g);
                g.connect(audioCtx.destination);
                const s = t + i * 0.09;
                g.gain.setValueAtTime(0.0001, s);
                g.gain.exponentialRampToValueAtTime(kind === 'mention' ? 0.08 : 0.04, s + 0.01);
                g.gain.exponentialRampToValueAtTime(0.0001, s + 0.18);
                o.start(s);
                o.stop(s + 0.2);
            });
        } catch { }
    }

    function injectStyles() {
        E.style = el('style', { id: 'pc-style' });
        E.style.textContent = `
#pc-bubble{position:fixed;bottom:20px;right:20px;width:48px;height:48px;border-radius:var(--chrome-radius,14px);background:var(--chrome-bg-strong,var(--glass-bg,#111));backdrop-filter:var(--chrome-filter);-webkit-backdrop-filter:var(--chrome-filter);border:1px solid var(--chrome-border,var(--glass-border,rgba(255,255,255,.1)));display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:11000;color:var(--text-muted,#a1a1aa);box-shadow:var(--shadow-lg);transition:transform .2s,border-color .2s,color .2s}
#pc-bubble:hover{transform:translateY(-2px);color:var(--text,#e4e4e7);border-color:color-mix(in srgb,var(--accent,#60a5fa) 40%,var(--chrome-border,transparent))}
#pc-bubble .pc-b-close{display:none}
#pc-bubble.active .pc-b-open{display:none}
#pc-bubble.active .pc-b-close{display:block}
#pc-bubble.mention{border-color:#fbbf24;box-shadow:0 0 0 3px rgba(251,191,36,.18),var(--shadow-lg)}
#pc-badge{position:absolute;top:-5px;right:-5px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#ef4444;color:#fff;font:700 11px/18px var(--font-sans,system-ui,sans-serif);text-align:center;display:none;box-sizing:border-box}
#pc-badge.show{display:block}
#pc-panel{position:fixed;bottom:82px;right:20px;width:400px;height:600px;max-height:calc(100dvh - var(--topbar-h,0px) - 100px);display:flex;flex-direction:column;overflow:hidden;z-index:11001;background:var(--chrome-bg-strong,var(--glass-bg,#0d0d0f));backdrop-filter:var(--chrome-filter,var(--glass-filter));-webkit-backdrop-filter:var(--chrome-filter,var(--glass-filter));border:1px solid var(--chrome-border,var(--glass-border,rgba(255,255,255,.1)));border-radius:18px;box-shadow:var(--shadow-xl);font-family:var(--font-sans,'Inter',system-ui,sans-serif);color:var(--text,#e4e4e7);opacity:0;transform:translateY(12px) scale(.97);transform-origin:bottom right;pointer-events:none;transition:opacity .2s,transform .2s,width .25s,height .25s}
#pc-panel.open{opacity:1;transform:none;pointer-events:auto}
#pc-panel.pc-expanded{width:min(640px,calc(100vw - 40px));height:calc(100dvh - var(--topbar-h,0px) - 100px)}
#pc-panel *{box-sizing:border-box}
#pc-panel button{font-family:inherit}
.pc-head{display:flex;align-items:center;gap:2px;padding:8px 8px 8px 10px;border-bottom:1px solid var(--chrome-border,rgba(255,255,255,.08));flex-shrink:0;min-height:50px}
.pc-title{flex:1;min-width:0;display:flex;align-items:center;gap:8px}
.pc-room-btn{display:inline-flex;align-items:center;gap:3px;min-width:0;max-width:220px;padding:6px 8px;border:0;border-radius:10px;background:transparent;color:var(--text,#e4e4e7);font-size:.92rem;font-weight:650;cursor:pointer;transition:background .15s}
.pc-room-btn:hover{background:rgba(255,255,255,.06)}
.pc-room-btn .h{color:var(--text-dim,#71717a);font-weight:500}
.pc-room-btn .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-room-btn svg{color:var(--text-dim,#71717a);flex-shrink:0}
.pc-online{display:inline-flex;align-items:center;gap:5px;font-size:.72rem;color:var(--text-dim,#71717a);white-space:nowrap}
.pc-online i{width:7px;height:7px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.15)}
.pc-online.off i{background:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.15)}
.pc-ttl{display:flex;flex-direction:column;min-width:0;line-height:1.2}
.pc-ttl b{font-size:.9rem;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-ttl small{font-size:.66rem;color:var(--text-dim,#71717a);font-family:ui-monospace,'SF Mono',monospace}
.pc-ttl1{font-size:.92rem;font-weight:650}
.pc-brand{display:inline-flex;align-items:center;gap:8px;font-weight:650;font-size:.92rem;padding-left:4px}
.pc-icon{position:relative;width:32px;height:32px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:9px;background:transparent;color:var(--text-dim,#71717a);cursor:pointer;transition:background .15s,color .15s}
.pc-icon:hover{background:rgba(255,255,255,.07);color:var(--text,#e4e4e7)}
.pc-icon.on{color:var(--text,#e4e4e7);background:rgba(255,255,255,.06)}
.pc-icon.sm{width:24px;height:24px;border-radius:6px}
.pc-pip{position:absolute;top:2px;right:2px;min-width:15px;height:15px;padding:0 4px;border-radius:8px;background:#ef4444;color:#fff;font:700 9px/15px var(--font-sans,system-ui,sans-serif);text-align:center;display:none}
.pc-pip.show{display:block}
.pc-pip.static{position:static;flex-shrink:0}
.pc-status{display:none;padding:5px 12px;font-size:.72rem;color:#f59e0b;background:rgba(245,158,11,.07);border-bottom:1px solid rgba(245,158,11,.14);flex-shrink:0}
.pc-status.show{display:block}
.pc-body{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.pc-list,.pc-sheet{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.1) transparent}
.pc-list{padding:6px 0 12px}
.pc-sheet{padding:10px}
.pc-list::-webkit-scrollbar,.pc-sheet::-webkit-scrollbar,.pc-pop::-webkit-scrollbar{width:6px}
.pc-list::-webkit-scrollbar-thumb,.pc-sheet::-webkit-scrollbar-thumb,.pc-pop::-webkit-scrollbar-thumb{background:rgba(255,255,255,.1);border-radius:3px}
.pc-group{display:flex;gap:12px;padding:12px 14px 3px}
.pc-avatar{flex-shrink:0;width:40px;height:40px;border-radius:50%;overflow:hidden;user-select:none;background:rgba(255,255,255,.06)}
.pc-avatar svg{display:block;width:100%;height:100%}
.pc-group>.pc-avatar{cursor:pointer;margin-top:1px;transition:transform .15s}
.pc-group>.pc-avatar:hover{transform:scale(1.06)}
.pc-avatar.sm{width:26px;height:26px}
.pc-avatar.xs{width:20px;height:20px}
.pc-avatar.lg{width:52px;height:52px}
.pc-avpick{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;padding:4px 6px}
.pc-avopt{aspect-ratio:1;padding:0;border:2px solid transparent;border-radius:50%;overflow:hidden;background:rgba(255,255,255,.05);cursor:pointer;transition:transform .15s,border-color .15s;display:flex;align-items:center;justify-content:center;color:var(--text-dim,#71717a)}
.pc-avopt svg{display:block;width:100%;height:100%}
.pc-avopt:hover{transform:scale(1.07)}
.pc-avopt.on{border-color:var(--accent,#3b82f6)}
.pc-avopt.more svg{width:45%;height:45%}
.pc-rico{position:relative;width:32px;height:32px;flex-shrink:0;border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.05);color:var(--text-dim,#71717a)}
.pc-rico.main{color:var(--accent,#60a5fa);background:color-mix(in srgb,var(--accent,#60a5fa) 13%,transparent)}
.pc-dot{position:absolute;right:-2px;bottom:-2px;width:10px;height:10px;border-radius:50%;background:#52525b;border:2px solid var(--bg,#0b0b0d)}
.pc-dot.warm{background:#15803d}
.pc-dot.live{background:#22c55e;animation:pcLive 1.8s infinite}
@keyframes pcLive{0%{box-shadow:0 0 0 0 rgba(34,197,94,.55)}70%{box-shadow:0 0 0 6px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}
.pc-row.fresh .pc-rname{font-weight:700}
.pc-rdel{flex-shrink:0;height:26px;min-width:26px;padding:0 6px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:8px;background:transparent;color:var(--text-dim,#71717a);font-size:.72rem;font-weight:700;cursor:pointer;opacity:.45;transition:opacity .12s,background .12s,color .12s}
.pc-row:hover .pc-rdel,.pc-rdel:hover,.pc-rdel:focus-visible,.pc-rdel.arm{opacity:1}
.pc-rdel:hover{background:rgba(239,68,68,.14);color:#ef4444}
.pc-rdel.arm{background:#dc2626;color:#fff}
@media (hover:none){.pc-rdel{opacity:1}}
.pc-new{flex-shrink:0;font-size:.58rem;font-weight:800;letter-spacing:.05em;padding:2px 6px;border-radius:6px;background:var(--accent,#3b82f6);color:#fff}
.pc-room-btn .pc-newdot{width:7px;height:7px;border-radius:50%;background:var(--accent,#3b82f6);margin:0 2px 0 4px;flex-shrink:0}
.pc-gbody{flex:1;min-width:0}
.pc-greply{display:flex;align-items:center;gap:5px;font-size:.78rem;color:var(--text-dim,#71717a);cursor:pointer;margin-bottom:2px;min-width:0}
.pc-greply svg{flex-shrink:0;transform:scaleY(-1)}
.pc-greply b{color:var(--text-muted,#a1a1aa);font-weight:600;flex-shrink:0}
.pc-greply span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.pc-greply:hover{color:var(--text,#e4e4e7)}
.pc-meta{display:flex;align-items:baseline;gap:7px;line-height:1.35;min-width:0;margin-bottom:1px}
.pc-name{font-weight:650;font-size:.92rem;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-name:hover{text-decoration:underline}
.pc-tag{align-self:center;font-size:.56rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:1px 5px;border-radius:4px;background:#fbbf24;color:#000;white-space:nowrap}
.pc-tagchip{display:flex;align-self:center;flex-shrink:0}
.pc-tagchip button{height:20px;max-width:110px;overflow:hidden;text-overflow:ellipsis;padding:0 7px;border:0;border-radius:6px;background:#fbbf24;color:#000;font-size:.62rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;cursor:pointer;white-space:nowrap}
.pc-tagchip button:hover{background:#f59e0b}
.pc-uid{font:500 .68rem ui-monospace,'SF Mono',monospace;color:var(--text-dim,#71717a);opacity:.65}
.pc-time{font-size:.72rem;color:var(--text-dim,#71717a);white-space:nowrap}
.pc-line{position:relative;margin:0 -14px 0 -66px;padding:3px 14px 3px 66px}
.pc-line:hover{background:rgba(255,255,255,.035)}
.pc-line.mention{background:rgba(251,191,36,.07);box-shadow:inset 2px 0 0 #fbbf24}
.pc-line.flash{animation:pcFlash 1.6s ease}
@keyframes pcFlash{0%,35%{background:color-mix(in srgb,var(--accent,#60a5fa) 22%,transparent)}100%{background:transparent}}
.pc-ltime{position:absolute;left:10px;width:46px;top:7px;text-align:center;font-size:.58rem;color:var(--text-dim,#71717a);opacity:0;white-space:nowrap}
.pc-line:hover .pc-ltime{opacity:.75}
.pc-text{font-size:.94rem;line-height:1.5;color:var(--text,#e4e4e7);white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere}
.pc-text.jumbo{font-size:2rem;line-height:1.2;padding:2px 0}
.pc-text strong{font-weight:700}
.pc-text code{font:.78rem ui-monospace,'SF Mono',monospace;background:rgba(255,255,255,.08);padding:1px 5px;border-radius:5px}
.pc-quote{display:block;border-left:3px solid rgba(255,255,255,.18);padding-left:8px;margin:1px 0;color:var(--text-muted,#a1a1aa)}
.pc-spoiler{background:var(--text-dim,#52525b);color:transparent;border-radius:4px;cursor:pointer;transition:background .2s,color .2s}
.pc-spoiler *{visibility:hidden}
.pc-spoiler.shown{background:rgba(255,255,255,.08);color:inherit;cursor:text}
.pc-spoiler.shown *{visibility:visible}
.pc-mention{color:var(--accent,#60a5fa);background:color-mix(in srgb,var(--accent,#60a5fa) 14%,transparent);padding:0 3px;border-radius:4px;font-weight:600;cursor:pointer}
.pc-mention.me{color:#fbbf24;background:rgba(251,191,36,.15)}
.pc-line.action .pc-text{font-style:italic;color:var(--text-muted,#a1a1aa)}
.pc-act-name{font-style:normal;font-weight:600;color:var(--text,#e4e4e7)}
.pc-tools{position:absolute;right:10px;top:-14px;display:none;gap:1px;padding:2px;background:var(--bg,#0b0b0d);border:1px solid var(--chrome-border,rgba(255,255,255,.1));border-radius:9px;box-shadow:var(--shadow-lg);z-index:2}
.pc-line:hover .pc-tools{display:flex}
.pc-tools button{width:28px;height:26px;border:0;border-radius:7px;background:transparent;color:var(--text-dim,#71717a);cursor:pointer;display:flex;align-items:center;justify-content:center}
.pc-tools button:hover{background:rgba(255,255,255,.08);color:var(--text,#e4e4e7)}
.pc-sys{text-align:center;font-size:.72rem;color:var(--text-dim,#71717a);padding:6px 14px}
#pc-panel.pc-compact .pc-group{padding:5px 12px 0;gap:0}
#pc-panel.pc-compact .pc-group>.pc-avatar,#pc-panel.pc-compact .pc-ltime{display:none}
#pc-panel.pc-compact .pc-line{margin:0 -12px;padding:2px 12px}
#pc-panel.pc-noav .pc-avatar,#pc-panel.pc-noav .pc-ltime,#pc-panel.pc-noav .pc-uid,#pc-panel.pc-noav .pc-ttl small{display:none}
#pc-panel.pc-noav .pc-group{gap:0}
#pc-panel.pc-noav .pc-line{margin:0 -14px;padding:3px 14px}
#pc-panel.pc-noav.pc-compact .pc-line{margin:0 -12px;padding:2px 12px}
#pc-panel.pc-compact .pc-text{font-size:.88rem}
.pc-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:100%;padding:40px 24px;text-align:center;color:var(--text-dim,#71717a);font-size:.8rem}
.pc-empty b{color:var(--text,#e4e4e7);font-size:.95rem;font-weight:650}
.pc-empty svg{opacity:.45;margin-bottom:6px}
.pc-help{margin:8px 14px;padding:10px 12px;border:1px solid var(--chrome-border,rgba(255,255,255,.08));border-radius:12px;background:rgba(255,255,255,.03);font-size:.76rem;color:var(--text-muted,#a1a1aa);display:flex;flex-direction:column;gap:4px}
.pc-help b{color:var(--text,#e4e4e7);font-size:.78rem;margin-top:4px}
.pc-help div{display:flex;gap:8px;flex-wrap:wrap;align-items:baseline}
.pc-help code{font:.72rem ui-monospace,monospace;color:var(--text,#e4e4e7);background:rgba(255,255,255,.07);padding:1px 5px;border-radius:5px}
.pc-jump{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);display:none;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;border:1px solid var(--chrome-border,rgba(255,255,255,.1));background:var(--bg,#0b0b0d);color:var(--text,#e4e4e7);font-size:.74rem;font-weight:600;cursor:pointer;box-shadow:var(--shadow-lg);z-index:3}
.pc-jump.show{display:inline-flex}
.pc-composer{position:relative;padding:8px 10px 10px;border-top:1px solid var(--chrome-border,rgba(255,255,255,.08));flex-shrink:0}
.pc-replybar{display:none;align-items:center;gap:8px;padding:5px 6px 5px 10px;margin-bottom:6px;border-radius:9px;background:rgba(255,255,255,.045);font-size:.74rem;color:var(--text-dim,#71717a)}
.pc-replybar.show{display:flex}
.pc-res{display:inline-flex;align-items:center;gap:12px;margin:3px 0 1px;padding:9px 16px 9px 12px;border-radius:14px;background:rgba(255,255,255,.045);border:1px solid var(--chrome-border,rgba(255,255,255,.09))}
.pc-res-ico{font-size:1.9rem;line-height:1;display:inline-block}
.pc-res.coin .pc-res-ico{animation:pcCoin .9s cubic-bezier(.25,.8,.3,1)}
.pc-res-body{display:flex;flex-direction:column;line-height:1.2}
.pc-res-body small{font-size:.7rem;color:var(--text-dim,#71717a)}
.pc-res-body b{font-size:1.3rem;font-weight:800;letter-spacing:-.01em}
@keyframes pcCoin{0%{transform:rotateY(0) translateY(0)}40%{transform:rotateY(900deg) translateY(-8px)}100%{transform:rotateY(1800deg) translateY(0)}}
.pc-edited{margin-left:5px;font-size:.66rem;font-style:normal;color:var(--text-dim,#71717a)}
.pc-line.editing{background:rgba(255,255,255,.03)}
.pc-line.editing .pc-tools,.pc-line.editing .pc-ltime{display:none}
.pc-inline-ed{display:block;flex:none;width:100%;max-height:160px;margin:3px 0 2px;padding:8px 11px;border-radius:10px;background:rgba(255,255,255,.06);border:1px solid color-mix(in srgb,var(--accent,#60a5fa) 40%,transparent)}
.pc-inline-ed.is-empty::before{left:11px;top:8px}
.pc-edit-hint{margin:2px 0 4px;font-size:.68rem;color:var(--text-dim,#71717a)}
.pc-edit-hint a{color:var(--accent,#60a5fa);cursor:pointer}
.pc-edit-hint a:hover{text-decoration:underline}
.pc-tools button.danger:hover{color:#ef4444;background:rgba(239,68,68,.12)}
.pc-replybar span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-replybar b{color:var(--text,#e4e4e7)}
.pc-inputrow{display:flex;align-items:flex-end;gap:2px;padding:3px;border-radius:13px;background:rgba(255,255,255,.045);border:1px solid var(--chrome-border,rgba(255,255,255,.08));transition:border-color .15s}
.pc-inputrow:focus-within{border-color:color-mix(in srgb,var(--accent,#60a5fa) 45%,transparent)}
.pc-input{position:relative;flex:1;min-width:0;max-height:120px;overflow-y:auto;padding:7px 4px;outline:none;color:var(--text,#e4e4e7);font:.92rem/1.4 var(--font-sans,'Inter',system-ui,sans-serif);white-space:pre-wrap;word-break:break-word;cursor:text}
.pc-input.is-empty::before{content:attr(data-ph);position:absolute;left:4px;top:7px;color:var(--text-dim,#71717a);pointer-events:none}
.pc-input b,.pc-input strong{font-weight:700}
.pc-input u{text-decoration:underline dashed rgba(255,255,255,.4);text-underline-offset:3px;background:rgba(255,255,255,.12);border-radius:4px;padding:0 2px}
.pc-fstate{display:flex;gap:3px;align-self:center;flex-shrink:0}
.pc-fstate button{height:20px;padding:0 6px;border:0;border-radius:6px;background:color-mix(in srgb,var(--accent,#60a5fa) 18%,transparent);color:var(--accent,#60a5fa);font-size:.64rem;font-weight:700;cursor:pointer;white-space:nowrap}
.pc-fstate button:hover{background:color-mix(in srgb,var(--accent,#60a5fa) 28%,transparent)}
.pc-count{align-self:center;padding:0 4px;font-size:.66rem;color:var(--text-dim,#71717a)}
.pc-count.warn{color:#ef4444}
.pc-send{width:32px;height:32px;flex-shrink:0;display:flex;align-items:center;justify-content:center;border:0;border-radius:10px;background:var(--text,#e4e4e7);color:var(--bg,#000);cursor:pointer;transition:opacity .15s,transform .15s}
.pc-send:not(:disabled):hover{transform:scale(1.05)}
.pc-send:disabled{opacity:.22;cursor:default}
.pc-pop{position:absolute;left:10px;right:10px;bottom:calc(100% + 6px);max-height:270px;overflow-y:auto;display:none;padding:4px;background:var(--bg,#0b0b0d);border:1px solid var(--chrome-border,rgba(255,255,255,.1));border-radius:13px;box-shadow:var(--shadow-xl);z-index:5}
.pc-pop.show{display:block}
.pc-opt{display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:9px;font-size:.8rem;color:var(--text,#e4e4e7);cursor:pointer;min-width:0}
.pc-opt.active{background:rgba(255,255,255,.07)}
.pc-opt .k{min-width:22px;text-align:center;font-size:1.05rem;color:var(--text-dim,#71717a)}
.pc-opt i{color:var(--text-dim,#71717a);font-style:normal}
.pc-opt small{margin-left:auto;color:var(--text-dim,#71717a);font-size:.7rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pc-pop-ttl{padding:6px 8px 4px;font-size:.64rem;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--text-dim,#71717a)}
.pc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(36px,1fr));gap:2px}
.pc-grid button{height:36px;border:0;border-radius:9px;background:transparent;font-size:1.25rem;cursor:pointer;transition:background .1s,transform .1s}
.pc-grid button:hover{background:rgba(255,255,255,.08);transform:scale(1.12)}
.pc-sec{margin:16px 6px 6px;font-size:.64rem;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--text-dim,#71717a)}
.pc-sec:first-child{margin-top:4px}
.pc-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:11px;color:var(--text,#e4e4e7);font-size:.84rem;cursor:pointer;transition:background .12s}
.pc-row:hover{background:rgba(255,255,255,.05)}
.pc-row.cur{background:color-mix(in srgb,var(--accent,#60a5fa) 11%,transparent)}
.pc-row>svg{color:var(--text-dim,#71717a);flex-shrink:0}
.pc-row .grow{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.pc-row .grow>*{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-row-top{display:flex;justify-content:space-between;gap:8px}
.pc-row-top b{font-weight:600;overflow:hidden;text-overflow:ellipsis}
.sub{font-size:.72rem;color:var(--text-dim,#71717a)}
.sub.strong{color:var(--text,#e4e4e7);font-weight:600}
.pc-here{font-size:.62rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--accent,#60a5fa)}
.pc-field{width:100%;padding:9px 12px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid var(--chrome-border,rgba(255,255,255,.1));color:var(--text,#e4e4e7);font:.84rem var(--font-sans,'Inter',system-ui,sans-serif);outline:none;transition:border-color .15s}
.pc-field:focus{border-color:color-mix(in srgb,var(--accent,#60a5fa) 50%,transparent)}
.pc-field::placeholder{color:var(--text-dim,#71717a)}
.pc-field.center{text-align:center;max-width:240px}
.pc-btn{padding:8px 14px;border-radius:10px;border:1px solid var(--chrome-border,rgba(255,255,255,.1));background:rgba(255,255,255,.06);color:var(--text,#e4e4e7);font-size:.8rem;font-weight:600;cursor:pointer;white-space:nowrap;transition:opacity .15s,background .15s}
.pc-btn:hover{background:rgba(255,255,255,.1)}
.pc-btn.primary{background:var(--text,#e4e4e7);color:var(--bg,#000);border-color:transparent}
.pc-btn.primary:hover{opacity:.88}
.pc-btn.danger{color:#f87171}
.pc-btn.wide{width:100%;max-width:240px;padding:10px}
.pc-passrow,.pc-create-pass{display:flex;gap:6px;padding:4px 10px 8px 36px}
.pc-switch{position:relative;width:36px;height:21px;flex-shrink:0;border-radius:11px;background:rgba(255,255,255,.14);transition:background .2s}
.pc-switch::after{content:'';position:absolute;top:3px;left:3px;width:15px;height:15px;border-radius:50%;background:#fff;transition:transform .2s}
.pc-switch.on{background:var(--accent,#3b82f6)}
.pc-switch.on::after{transform:translateX(15px)}
.pc-profile{display:flex;align-items:center;gap:10px;padding:6px}
.pc-profile .grow{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.pc-copy{cursor:pointer;font-family:ui-monospace,'SF Mono',monospace;color:var(--text-muted,#a1a1aa)}
.pc-copy:hover{color:var(--text,#e4e4e7)}
.pc-note{padding:8px 10px;font-size:.76rem;line-height:1.6;color:var(--text-dim,#71717a)}
.pc-note kbd,.pc-note code{font:.7rem ui-monospace,monospace;padding:1px 5px;border-radius:5px;background:rgba(255,255,255,.07);color:var(--text-muted,#a1a1aa)}
.pc-hero{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:100%;padding:28px 20px;text-align:center}
.pc-hero h3{margin:0;font-size:1.05rem;font-weight:700;color:var(--text,#e4e4e7)}
.pc-hero p{margin:0;max-width:280px;font-size:.8rem;line-height:1.5;color:var(--text-dim,#71717a)}
.pc-hero small{font-size:.7rem;color:var(--text-dim,#71717a)}
.pc-hero-icon{width:56px;height:56px;border-radius:18px;display:flex;align-items:center;justify-content:center;color:var(--accent,#60a5fa);background:color-mix(in srgb,var(--accent,#60a5fa) 12%,transparent);border:1px solid color-mix(in srgb,var(--accent,#60a5fa) 25%,transparent)}
.pc-hero-icon.warn{color:#fbbf24;background:rgba(251,191,36,.1);border-color:rgba(251,191,36,.25)}
.pc-announce{width:100%;max-height:240px;overflow-y:auto;padding:14px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid var(--chrome-border,rgba(255,255,255,.08));font-size:.84rem;line-height:1.55;color:var(--text,#e4e4e7);white-space:pre-wrap;word-break:break-word;text-align:left}
.pc-card{position:absolute;z-index:8;width:256px;padding:12px;border-radius:14px;background:var(--bg,#0b0b0d);border:1px solid var(--chrome-border,rgba(255,255,255,.1));box-shadow:var(--shadow-xl);animation:pcPop .15s ease}
.pc-card-top{display:flex;align-items:center;gap:10px;margin-bottom:10px;min-width:0}
.pc-card-top div{display:flex;flex-direction:column;min-width:0}
.pc-card-top b{font-size:.92rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-card-top small{font-size:.7rem;color:var(--text-dim,#71717a)}
.pc-card-actions{display:flex;flex-wrap:wrap;gap:6px}
.pc-card-actions .pc-btn{flex:1;padding:7px 8px;font-size:.74rem}
.pc-mod{margin-top:10px;padding-top:10px;border-top:1px solid var(--chrome-border,rgba(255,255,255,.08))}
.pc-mod-head{display:flex;align-items:center;gap:5px;margin-bottom:6px;font-size:.62rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--accent,#60a5fa)}
.pc-mod-info{display:flex;flex-direction:column;gap:3px;margin-bottom:8px;font-size:.74rem}
.pc-mod-info div{display:flex;justify-content:space-between;gap:10px;min-width:0}
.pc-mod-info b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right}
.pc-mod-dim{color:var(--text-dim,#71717a)}
.pc-card-actions .pc-btn.arm{background:#dc2626;color:#fff;border-color:transparent}
@keyframes pcPop{from{opacity:0;transform:translateY(4px) scale(.98)}to{opacity:1;transform:none}}
.pc-toast{position:absolute;left:50%;top:58px;transform:translate(-50%,-6px);max-width:calc(100% - 32px);padding:7px 14px;border-radius:10px;background:rgba(239,68,68,.92);color:#fff;font-size:.76rem;font-weight:600;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:9;text-align:center}
.pc-toast.show{opacity:1;transform:translate(-50%,0)}
.pc-toast.info{background:var(--text,#e4e4e7);color:var(--bg,#000)}
.pc-notif{position:fixed;bottom:80px;right:20px;width:320px;max-width:calc(100vw - 40px);display:flex;gap:10px;padding:12px;border-radius:14px;background:var(--chrome-bg-strong,#111);backdrop-filter:var(--chrome-filter);-webkit-backdrop-filter:var(--chrome-filter);border:1px solid var(--chrome-border,rgba(255,255,255,.1));box-shadow:var(--shadow-xl);z-index:11002;cursor:pointer;font-family:var(--font-sans,'Inter',system-ui,sans-serif);color:var(--text,#e4e4e7);animation:pcPop .2s ease;transition:opacity .25s,transform .25s}
.pc-notif.out{opacity:0;transform:translateY(6px)}
.pc-notif .grow{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.pc-notif small{font-size:.64rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#fbbf24}
.pc-notif b{font-size:.84rem}
.pc-notif span{font-size:.8rem;color:var(--text-muted,#a1a1aa);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}
@media (max-width:520px){
#pc-panel,#pc-panel.pc-expanded{right:0;bottom:0;width:100%;height:100%;max-height:100dvh;border-radius:0}
#pc-panel .pc-hide-m{display:none}
#pc-bubble{bottom:14px;right:14px}
#pc-bubble.active{display:none}
}
@media (prefers-reduced-motion:reduce){#pc-panel,#pc-bubble,.pc-card,.pc-notif,.pc-res-ico{transition:none;animation:none}}
`;
        document.head.appendChild(E.style);
    }

    // Named users connect right away: the unread badge and mention/DM notifications come from the live stream.
    function build() {
        S.adminTag = adminSession() ? loadTag() : '';
        injectStyles();
        E.bubble = el('div', { id: 'pc-bubble', title: 'Chat (Alt+C)', role: 'button', 'aria-label': 'Open chat' },
            `<span class="pc-b-open">${icon('chat', 20)}</span><span class="pc-b-close">${icon('down', 20)}</span><span id="pc-badge"></span>`);
        E.badge = E.bubble.querySelector('#pc-badge');
        document.body.append(E.bubble);
        E.bubble.addEventListener('click', toggle);
        document.addEventListener('keydown', onGlobalKey);
        document.addEventListener('visibilitychange', onVisibility);
        if (S.user.name) connect();
    }

    function ensurePanel() {
        if (E.panel || !E.bubble) return;
        E.panel = el('div', { id: 'pc-panel', role: 'dialog', 'aria-label': 'Phantom Chat' }, `
            <div class="pc-head">
                <div class="pc-title" data-r="title"></div>
                <button class="pc-icon" data-act="inbox" title="Direct messages">${icon('inbox', 17)}<span class="pc-pip" data-r="dmpip"></span></button>
                <button class="pc-icon" data-act="settings" title="Settings">${icon('sliders', 17)}</button>
                <button class="pc-icon pc-hide-m" data-act="expand" data-r="expand" title="Expand"></button>
                <button class="pc-icon" data-act="close" title="Close (Esc)">${icon('close', 17)}</button>
            </div>
            <div class="pc-status" data-r="status">Reconnecting…</div>
            <div class="pc-body">
                <div class="pc-list" data-r="list"></div>
                <div class="pc-sheet" data-r="sheet"></div>
                <button class="pc-jump" data-act="bottom" data-r="jump">${icon('down', 14)}<span></span></button>
            </div>
            <div class="pc-composer" data-r="composer">
                <div class="pc-pop" data-r="pop"></div>
                <div class="pc-replybar" data-r="replybar"></div>
                <div class="pc-inputrow">
                    <button class="pc-icon" data-act="emoji" title="Emoji">${icon('smile', 18)}</button>
                    <div class="pc-input is-empty" data-r="input" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="true" data-ph="Message"></div>
                    <span class="pc-tagchip" data-r="tagchip"></span>
                    <span class="pc-fstate" data-r="fstate"></span>
                    <span class="pc-count" data-r="count"></span>
                    <button class="pc-send" data-act="send" data-r="send" disabled title="Send (Enter)">${icon('send', 15)}</button>
                </div>
            </div>`);
        E.panel.querySelectorAll('[data-r]').forEach(n => { E[n.dataset.r] = n; });
        document.body.append(E.panel);
        bind();
        renderTagChip();
        applyPrefs();
        updateDMPip();
        showView(!S.user.name ? 'onboard' : S.welcome ? 'welcome' : 'chat');
        if (S.user.name && !S.es) connect();
        S.roomsTimer = setInterval(() => { if (!document.hidden && S.user.name) refreshRooms(); }, 45000);
        if (S.user.name) refreshRooms();
    }

    function bind() {
        E.panel.addEventListener('click', e => {
            const sp = e.target.closest('.pc-spoiler');
            if (sp) { sp.classList.add('shown'); return; }
            const mn = e.target.closest('.pc-mention');
            if (mn) { openCardForName(mn.dataset.name, mn); return; }
            const t = e.target.closest('[data-act]');
            if (t && E.panel.contains(t)) act(t.dataset.act, t);
        });
        E.fstate.addEventListener('mousedown', e => e.preventDefault());
        E.pop.addEventListener('mousedown', e => {
            const it = e.target.closest('[data-i]');
            if (it) { e.preventDefault(); applyAC(+it.dataset.i); return; }
            const em = e.target.closest('[data-emoji]');
            if (em) { e.preventDefault(); insertText(em.dataset.emoji); closePop(); }
        });
        E.pop.addEventListener('mousemove', e => {
            const it = e.target.closest('[data-i]');
            if (it && S.ac && S.ac.index !== +it.dataset.i) { S.ac.index = +it.dataset.i; paintAC(); }
        });
        E.input.addEventListener('input', onInput);
        E.input.addEventListener('click', onInput);
        E.input.addEventListener('keydown', onInputKey);
        E.input.addEventListener('paste', onPaste);
        E.input.addEventListener('drop', e => e.preventDefault());
        E.input.addEventListener('blur', updateFmtState);
        document.addEventListener('selectionchange', onSelChange);
        E.list.addEventListener('scroll', () => {
            if (nearBottom()) { S.newBelow = 0; E.jump.classList.remove('show'); }
        }, { passive: true });
        E.sheet.addEventListener('keydown', onSheetKey);
        E.sheet.addEventListener('input', onSheetInput);
        document.addEventListener('click', onDocClick);
    }

    function onGlobalKey(e) {
        if (!E.bubble) return;
        if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyC') { e.preventDefault(); toggle(); return; }
        if (e.key !== 'Escape' || !S.open || !E.panel.contains(document.activeElement)) return;
        if (S.pop) closePop();
        else if (S.card) closeCard();
        else if (S.editing) stopEdit();
        else if (S.replyTo) setReply(null);
        else if (S.view !== 'chat' && S.view !== 'onboard' && S.view !== 'welcome') showView(S.view === 'dm' ? 'inbox' : 'chat');
        else closePanel();
    }

    function onDocClick(e) {
        if (!E.panel) return;
        if (S.pop && !E.pop.contains(e.target) && !e.target.closest('[data-act=emoji]') && !E.input.contains(e.target)) closePop();
        if (S.card && !S.card.node.contains(e.target) && !e.target.closest('[data-act=card], .pc-mention')) closeCard();
    }

    function onVisibility() {
        if (!E.bubble || document.hidden) return;
        resync();
        if (S.open && S.view === 'chat') clearUnread();
    }

    function act(name, t) {
        switch (name) {
            case 'close': closePanel(); break;
            case 'expand':
                S.user.prefs.expanded = !S.user.prefs.expanded;
                saveUser();
                applyPrefs();
                break;
            case 'inbox': if (S.user.name) showView(S.view === 'inbox' ? 'chat' : 'inbox'); break;
            case 'settings': if (S.user.name) showView(S.view === 'settings' ? 'chat' : 'settings'); break;
            case 'rooms': showView('rooms'); break;
            case 'back': showView(S.view === 'dm' ? 'inbox' : 'chat'); break;
            case 'emoji': S.pop === 'emoji' ? closePop() : openPicker(); break;
            case 'send': submit(); break;
            case 'bottom': scrollBottom(); break;
            case 'unreply': setReply(null); break;
            case 'unedit': stopEdit(); break;
            case 'untag': setAdminTag(''); toast('Tag off — sending as yourself', true); E.input.focus(); break;
            case 'saveedit': if (S.editing) saveEdit(); break;
            case 'edit': startEdit(lineMsg(t)); break;
            case 'del': deleteOwn(lineMsg(t), t); break;
            case 'untoggle': toggleStyle(t.dataset.fx); break;
            case 'jump': jumpTo(t.dataset.ref); break;
            case 'reply': { const m = lineMsg(t); if (m) setReply(m); break; }
            case 'mention': { const m = lineMsg(t); if (m) insertText(`@${m.name} `); break; }
            case 'copy': {
                const m = lineMsg(t);
                if (m) navigator.clipboard?.writeText(m.message).then(() => toast('Copied', true)).catch(() => { });
                break;
            }
            case 'card': {
                const g = t.closest('.pc-group');
                if (g) openCard(t, { uid: g.dataset.uid, name: g.dataset.name, color: g.dataset.color, seed: g.dataset.av });
                break;
            }
            case 'c-mention': { const n = S.card && S.card.name; closeCard(); if (n) { if (S.view !== 'chat') showView('chat'); insertText(`@${n} `); } break; }
            case 'c-dm': { const c = S.card; closeCard(); if (c) openDM(c.uid, c.name, c.seed); break; }
            case 'c-block': { const c = S.card; closeCard(); if (c) toggleBlock(c); break; }
            case 'moddel': modDelete(lineMsg(t), t); break;
            case 'm-purge': modPurge(t); break;
            case 'm-mute': modMute(t); break;
            case 'm-ban': modBan(t); break;
            case 'copyid': {
                const id = t.dataset.uid;
                if (id) navigator.clipboard?.writeText(id).then(() => toast(`Copied #${id}`, true)).catch(() => { });
                break;
            }
            case 'room': clickRoom(t); break;
            case 'roomdel': deleteRoom(t); break;
            case 'roompass': {
                const inp = t.parentElement.querySelector('input');
                if (inp && inp.value.trim()) joinRoom(t.dataset.room, inp.value.trim());
                break;
            }
            case 'create': {
                const raw = (E.sheet.querySelector('[data-r2=rsearch]') || {}).value || '';
                const name = cleanRoom(raw);
                if (!name) { toast('Room names use letters, numbers, - and _'); break; }
                const pass = ((E.sheet.querySelector('[data-r2=rpass]') || {}).value || '').trim();
                joinRoom(name, pass);
                break;
            }
            case 'opendm': openDM(t.dataset.uid, t.dataset.name, t.dataset.av); break;
            case 'pickav':
                S.user.avatar = cleanAv(t.dataset.seed);
                saveUser();
                renderSettings();
                break;
            case 'moreav':
                S.avChoices = null;
                renderSettings();
                break;
            case 'pref': {
                const k = t.dataset.key;
                S.user.prefs[k] = !S.user.prefs[k];
                saveUser();
                applyPrefs();
                const sw = t.querySelector('.pc-switch');
                if (sw) sw.classList.toggle('on', !!S.user.prefs[k]);
                break;
            }
            case 'unblock': {
                const i = +t.dataset.i;
                S.user.blocked.splice(i, 1);
                saveUser();
                renderSettings();
                break;
            }
            case 'savenick': {
                const v = (E.sheet.querySelector('[data-r2=nick]') || {}).value;
                if (setName(v)) { toast('Nickname saved', true); renderTitle(); }
                break;
            }
            case 'leave': joinRoom(''); break;
            case 'onboard': {
                const v = (E.sheet.querySelector('[data-r2=onname]') || {}).value;
                if (!setName(v)) break;
                showView(S.welcome ? 'welcome' : 'chat');
                if (!S.es) connect();
                break;
            }
            case 'welcome-ok':
                if (S.welcome) sessionStorage.setItem('pc_welcome_seen', S.welcome);
                S.welcome = null;
                showView('chat');
                break;
        }
    }

    function applyPrefs() {
        if (!E.panel) return;
        const p = S.user.prefs;
        E.panel.classList.toggle('pc-compact', !!p.compact);
        E.panel.classList.toggle('pc-noav', !S.avatars);
        E.panel.classList.toggle('pc-expanded', !!p.expanded);
        E.expand.innerHTML = icon(p.expanded ? 'shrink' : 'expand', 16);
        E.expand.title = p.expanded ? 'Shrink' : 'Expand';
    }

    function showView(v) {
        S.view = v;
        closePop();
        closeCard();
        const listView = v === 'chat' || v === 'dm';
        E.list.style.display = listView ? '' : 'none';
        E.sheet.style.display = listView ? 'none' : '';
        E.composer.style.display = listView ? '' : 'none';
        E.jump.classList.remove('show');
        S.newBelow = 0;
        if (v !== 'chat') { setReply(null); stopEdit(); }
        renderTitle();
        if (v === 'chat') {
            E.input.dataset.ph = `Message #${S.room || 'global'}`;
            renderChat();
            clearUnread();
        } else if (v === 'dm') {
            E.input.dataset.ph = `Message @${S.dmTarget.name}`;
            renderThread();
        } else {
            E.sheet.scrollTop = 0;
            ({ rooms: renderRooms, inbox: renderInbox, settings: renderSettings, onboard: renderOnboard, welcome: renderWelcome })[v]();
        }
        if (S.open && listView) setTimeout(() => E.input && E.input.focus(), 40);
    }

    function renderTitle() {
        const v = S.view;
        const back = `<button class="pc-icon" data-act="back" title="Back">${icon('back', 18)}</button>`;
        let h;
        if (v === 'chat') {
            h = `<button class="pc-room-btn" data-act="rooms" title="Switch room"><span class="h">#</span><span class="n">${esc(S.room || 'global')}</span>${S.roomPass ? icon('lock', 12) : ''}${anyNewRooms() ? '<span class="pc-newdot" title="New activity in other rooms"></span>' : ''}${icon('down', 14)}</button>
                <span class="pc-online${S.connected ? '' : ' off'}" title="${S.connected ? 'Online now' : 'Connecting'}"><i></i><span>${S.online}</span></span>`;
        } else if (v === 'dm') {
            const t = S.dmTarget;
            h = `${back}${av(t.seed, 'sm')}<div class="pc-ttl"><b>${esc(t.name)}</b><small>#${esc(t.uid)}</small></div>`;
        } else if (v === 'onboard' || v === 'welcome') {
            h = `<span class="pc-brand">${icon('chat', 16)} Phantom Chat</span>`;
        } else {
            h = `${back}<b class="pc-ttl1">${{ rooms: 'Rooms', inbox: 'Direct messages', settings: 'Settings' }[v]}</b>`;
        }
        E.title.innerHTML = h;
        E.panel.querySelector('[data-act=inbox]').classList.toggle('on', v === 'inbox' || v === 'dm');
        E.panel.querySelector('[data-act=settings]').classList.toggle('on', v === 'settings');
    }

    function continues(prev, m) {
        return !!prev && !prev.system && !m.replyTo && prev.name === m.name && prev.uid === m.uid && (prev.tag || '') === (m.tag || '') &&
            !!prev.admin === !!m.admin && m.ts - prev.ts < GROUP_GAP && sameDay(prev.ts, m.ts);
    }

    function groupOpen(m) {
        const c = safeColor(m.color, m.name);
        const uid = showUid(m.uid);
        const seed = seedFor(m);
        const reply = m.replyTo ? `<div class="pc-greply" data-act="jump" data-ref="${esc(m.replyTo.id)}">${icon('reply', 12)}<b>${esc(m.replyTo.name || '')}</b><span>${esc(String(m.replyTo.preview || ''))}</span></div>` : '';
        return `<div class="pc-group" data-uid="${esc(uid)}" data-name="${esc(m.name)}" data-color="${c}" data-av="${esc(seed)}">
            ${av(seed, '', ' data-act="card"')}
            <div class="pc-gbody">${reply}<div class="pc-meta"><span class="pc-name" data-act="card" style="color:${c}">${esc(m.name)}</span>${m.admin ? `<span class="pc-tag">${esc(m.tag || 'ADMIN')}</span>` : ''}${uid && S.user.prefs.ids ? `<span class="pc-uid">#${uid}</span>` : ''}<span class="pc-time" title="${esc(new Date(m.ts).toLocaleString())}">${stamp(m.ts)}</span></div>`;
    }

    function resultCard(msg) {
        const r = /^(🪙|🎲) ([^→\n]{1,30}) → \*\*([^*\n]{1,12})\*\*$/.exec(msg);
        if (!r) return '';
        return `<span class="pc-res${r[1] === '🪙' ? ' coin' : ''}"><span class="pc-res-ico">${r[1]}</span><span class="pc-res-body"><small>${esc(r[2])}</small><b>${esc(r[3])}</b></span></span>`;
    }

    function lineHtml(m, cont) {
        const action = /^\/me\s/i.test(m.message);
        const body = action ? m.message.replace(/^\/me\s+/i, '') : m.message;
        const mine = isMine(m);
        const mention = !mine && mentionsMe(m.message);
        const inChat = S.view === 'chat';
        const own = inChat && !!editKeys[m.id];
        const modDel = inChat && !own && adminCan('chat', 'delete_message');
        const tools = `<div class="pc-tools">${modDel ? `<button data-act="moddel" class="danger" title="Delete (admin)">${icon('trash', 14)}</button>` : ''}${own ? `<button data-act="edit" title="Edit">${icon('pencil', 14)}</button><button data-act="del" class="danger" title="Delete">${icon('trash', 14)}</button>` : ''}${inChat ? `<button data-act="reply" title="Reply">${icon('reply', 14)}</button>` : ''}${inChat && !mine ? `<button data-act="mention" title="Mention">${icon('at', 14)}</button>` : ''}<button data-act="copy" title="Copy text">${icon('copy', 14)}</button></div>`;
        const card = !action && !m.edited ? resultCard(m.message) : '';
        const text = card || ((action ? `<span class="pc-act-name">${esc(m.name)}</span> ${fmt(body)}` : fmt(body)) + (m.edited ? '<span class="pc-edited" title="Edited">(edited)</span>' : ''));
        const editing = S.editing && S.editing.id === m.id;
        return `<div class="pc-line${mention ? ' mention' : ''}${action ? ' action' : ''}${editing ? ' editing' : ''}" data-id="${esc(m.id)}">${cont ? `<span class="pc-ltime">${clock(m.ts)}</span>` : ''}<div class="pc-text${!action && !m.edited && isJumbo(body) ? ' jumbo' : ''}">${text}</div>${tools}</div>`;
    }

    function listHtml(msgs) {
        let out = '', prev = null, open = false;
        const close = () => { if (open) { out += '</div></div>'; open = false; } };
        for (const m of msgs) {
            if (open && continues(prev, m)) out += lineHtml(m, true);
            else { close(); out += groupOpen(m) + lineHtml(m, false); open = true; }
            prev = m;
        }
        close();
        return out;
    }

    function appendMsg(m) {
        const empty = E.list.querySelector('.pc-empty');
        if (empty) empty.remove();
        const prev = S.last;
        S.last = m;
        if (continues(prev, m)) {
            const g = E.list.lastElementChild;
            if (g && g.classList.contains('pc-group')) {
                g.querySelector('.pc-gbody').insertAdjacentHTML('beforeend', lineHtml(m, true));
                return;
            }
        }
        E.list.insertAdjacentHTML('beforeend', groupOpen(m) + lineHtml(m, false) + '</div></div>');
    }

    function renderChat(keepScroll) {
        const msgs = S.messages.filter(m => !isBlocked(m));
        S.last = msgs[msgs.length - 1] || null;
        if (!msgs.length) {
            E.list.innerHTML = `<div class="pc-empty">${icon('hash', 30)}<b>Welcome to #${esc(S.room || 'global')}</b><span>${S.connected ? 'No messages yet. Say hi!' : 'Connecting…'}</span></div>`;
            return;
        }
        const top = E.list.scrollTop;
        E.list.innerHTML = listHtml(msgs);
        if (keepScroll) E.list.scrollTop = top;
        else scrollBottom();
    }

    function renderThread() {
        if (!S.dmThread) {
            E.list.innerHTML = `<div class="pc-empty"><span>Loading conversation…</span></div>`;
            S.last = null;
            return;
        }
        const msgs = S.dmThread.filter(m => !isBlocked(m));
        S.last = msgs[msgs.length - 1] || null;
        if (!msgs.length) {
            const t = S.dmTarget;
            E.list.innerHTML = `<div class="pc-empty">${av(t.seed, 'lg')}<b>${esc(t.name)}</b><span>This is the start of your private conversation.</span></div>`;
            return;
        }
        E.list.innerHTML = listHtml(msgs);
        scrollBottom();
    }

    function nearBottom() {
        return E.list.scrollHeight - E.list.scrollTop - E.list.clientHeight < 120;
    }

    function scrollBottom() {
        S.newBelow = 0;
        E.jump.classList.remove('show');
        requestAnimationFrame(() => { if (E.list) E.list.scrollTop = E.list.scrollHeight; });
    }

    function bumpJump() {
        S.newBelow++;
        E.jump.querySelector('span').textContent = `${S.newBelow} new message${S.newBelow === 1 ? '' : 's'}`;
        E.jump.classList.add('show');
    }

    function jumpTo(id) {
        const line = E.list.querySelector(`.pc-line[data-id="${CSS.escape(String(id))}"]`);
        if (!line) { toast('That message is too old to show'); return; }
        line.scrollIntoView({ behavior: 'smooth', block: 'center' });
        line.classList.remove('flash');
        void line.offsetWidth;
        line.classList.add('flash');
    }

    function lineMsg(t) {
        const line = t.closest('.pc-line');
        if (!line) return null;
        return (S.view === 'dm' ? S.dmThread || [] : S.messages).find(m => m.id === line.dataset.id) || null;
    }

    function ingest(raw, own) {
        if (raw.roomId !== undefined && (raw.roomId || '') !== S.room) return;
        const m = norm(raw);
        if (S.messages.some(x => x.id === m.id)) return;
        const last = S.messages[S.messages.length - 1];
        S.messages.push(m);
        const resort = last && m.ts < last.ts;
        if (resort) S.messages.sort((a, b) => a.ts - b.ts);
        if (S.messages.length > MAX_KEEP) S.messages = S.messages.slice(-MAX_KEEP);
        const blocked = isBlocked(m);
        if (S.view === 'chat' && !blocked && E.panel) {
            const stick = own || nearBottom();
            if (resort) renderChat(true); else appendMsg(m);
            if (stick) scrollBottom(); else bumpJump();
        }
        if (own || blocked || isMine(m)) return;
        const mention = mentionsMe(m.message);
        const visible = S.open && S.view === 'chat' && !document.hidden;
        if (visible) {
            markSeen();
            if (mention) ping('mention');
            return;
        }
        S.unread++;
        if (mention) S.mentioned = true;
        updateBadge();
        ping(mention ? 'mention' : 'msg');
        if (mention && !S.open) notify(m.name, m.message, m.color, seedFor(m), 'Mentioned you', () => { openPanel(); showView('chat'); setTimeout(() => jumpTo(m.id), 120); });
    }

    function removeMsg(id) {
        S.messages = S.messages.filter(m => m.id !== id);
        if (S.view === 'chat' && E.panel) renderChat(true);
    }

    function clearUnread() {
        if (!S.open || S.view !== 'chat') return;
        markSeen();
        S.unread = 0;
        S.mentioned = false;
        updateBadge();
    }

    function updateBadge() {
        const n = S.unread;
        E.badge.textContent = n > 99 ? '99+' : String(n);
        E.badge.classList.toggle('show', n > 0 && !S.open);
        E.bubble.classList.toggle('mention', S.mentioned && !S.open);
    }

    function updateDMPip() {
        if (!E.dmpip) return;
        const n = Object.values(S.dmUnread).reduce((a, b) => a + b, 0);
        E.dmpip.textContent = n > 9 ? '9+' : String(n);
        E.dmpip.classList.toggle('show', n > 0);
    }

    function setOnline(n) {
        S.online = Number(n) || 0;
        const o = E.title && E.title.querySelector('.pc-online span');
        if (o) o.textContent = S.online;
    }

    function setConnected(on) {
        S.connected = on;
        clearTimeout(S.statusTimer);
        if (!E.panel) return;
        if (on) E.status.classList.remove('show');
        else S.statusTimer = setTimeout(() => { if (!S.connected && E.status) E.status.classList.add('show'); }, 3000);
        const o = E.title.querySelector('.pc-online');
        if (o) o.classList.toggle('off', !on);
    }

    function connect() {
        disconnect();
        if (!S.user.name) return;
        const p = new URLSearchParams({ stream: '1', uid: S.user.uid || '', limit: '150' });
        if (S.room) {
            p.set('roomId', S.room);
            if (S.roomPass) p.set('roomPass', S.roomPass);
        }
        let es;
        try { es = new EventSource(`${CHAT_URL}/messages?${p}`); } catch { scheduleReconnect(); return; }
        S.es = es;
        es.onmessage = e => {
            let d;
            try { d = JSON.parse(e.data); } catch { return; }
            if (S.es === es) onEvent(d);
        };
        es.onerror = () => {
            if (S.es !== es) return;
            es.close();
            S.es = null;
            setConnected(false);
            scheduleReconnect();
        };
    }

    function scheduleReconnect() {
        clearTimeout(S.retryTimer);
        const delay = Math.min(30000, 1500 * 2 ** Math.min(S.retry++, 5));
        S.retryTimer = setTimeout(connect, delay);
    }

    function disconnect() {
        clearTimeout(S.retryTimer);
        if (S.es) { S.es.close(); S.es = null; }
    }

    function onEvent(d) {
        if (d.disabled === true && (d.type === 'init' || d.type === 'ping')) {
            serverDisabled = true;
            destroy();
            return;
        }
        switch (d.type) {
            case 'init':
                S.retry = 0;
                setConnected(true);
                S.messages = (d.messages || []).map(norm).slice(-MAX_KEEP);
                setOnline(d.online);
                S.avatars = d.avatars !== false;
                applyPrefs();
                if (S.view === 'chat' && E.panel) renderChat();
                if (!S.resyncTimer) S.resyncTimer = setInterval(resync, RESYNC_MS);
                break;
            case 'message': {
                const { type, ...m } = d;
                ingest(m);
                break;
            }
            case 'dm': onDM(d); break;
            case 'delete':
                if (S.editing && S.editing.id === String(d.id)) stopEdit();
                dropKey(String(d.id));
                removeMsg(String(d.id));
                break;
            case 'edit': applyEdit(String(d.id), String(d.message || '')); break;
            case 'clear':
                S.messages = [];
                if (S.view === 'chat' && E.panel) renderChat();
                break;
            case 'ping':
                setOnline(d.online);
                if (d.avatars !== undefined && (d.avatars !== false) !== S.avatars) {
                    S.avatars = d.avatars !== false;
                    applyPrefs();
                    if (S.view === 'settings') renderSettings();
                }
                break;
            case 'room_deleted':
                if ((d.room || '') === S.room && S.room) {
                    ensurePanel();
                    forgetRoom(S.room);
                    toast(`#${S.room} was removed`);
                    joinRoom('');
                }
                break;
            case 'welcome':
                if (d.message && sessionStorage.getItem('pc_welcome_seen') !== d.message) {
                    S.welcome = d.message;
                    if (S.view === 'chat' && E.panel) showView('welcome');
                }
                break;
        }
    }

    async function resync() {
        if (!E.bubble || !S.user.name || document.hidden || !S.connected) return;
        const room = S.room;
        const maxId = S.messages.reduce((a, m) => /^\d+$/.test(m.id) ? Math.max(a, +m.id) : a, 0);
        if (!maxId) return;
        const p = new URLSearchParams({ after: String(maxId), limit: '100' });
        if (room) {
            p.set('roomId', room);
            if (S.roomPass) p.set('roomPass', S.roomPass);
        }
        const r = await api('/messages?' + p);
        if (!r.ok || room !== S.room) return;
        (r.data.messages || []).forEach(m => ingest(m));
    }

    function onDM(d) {
        const m = normDM(d);
        const me = hasId() && m.uid === S.user.uid;
        const partner = me ? String(d.to || '') : m.uid;
        if (S.view === 'dm' && S.dmTarget && (partner === S.dmTarget.uid || (me && !d.to))) {
            addToThread(m);
            if (!me && (document.hidden || !S.open)) ping('msg');
            return;
        }
        if (me || isBlocked(m)) return;
        S.dmUnread[m.uid] = (S.dmUnread[m.uid] || 0) + 1;
        updateDMPip();
        const entry = S.dmInbox.find(i => i.partnerId === m.uid);
        if (entry) Object.assign(entry, { lastMsg: m.message, lastTs: m.ts, lastFromMe: false, partnerName: m.name });
        else S.dmInbox.unshift({ partnerId: m.uid, partnerName: m.name, lastMsg: m.message, lastTs: m.ts });
        S.dmInbox.sort((a, b) => b.lastTs - a.lastTs);
        if (S.view === 'inbox') fillInbox();
        ping('mention');
        if (!S.open) {
            S.unread++;
            updateBadge();
            notify(m.name, m.message, m.color, seedFor(m), 'Direct message', () => { openPanel(); openDM(m.uid, m.name, seedFor(m)); });
        } else if (S.view !== 'inbox') {
            toast(`New message from ${m.name}`, true);
        }
    }

    function addToThread(m) {
        if (!S.dmThread || S.dmThread.some(x => x.id === m.id)) return;
        S.dmThread.push(m);
        const stick = isMine(m) || nearBottom();
        if (S.dmThread.length === 1) renderThread(); else appendMsg(m);
        if (stick) scrollBottom(); else bumpJump();
    }

    async function openDM(uid, name, seed) {
        uid = showUid(uid);
        if (!hasId()) { toast('DMs need a Phantom ID — reload and try again'); return; }
        if (!uid) { toast('That user has no ID, so they can\'t get DMs'); return; }
        if (uid === S.user.uid) { toast('That\'s you!'); return; }
        const known = knownUsers().find(u => u.uid === uid);
        S.dmTarget = { uid, name: name || (known && known.name) || `#${uid}`, seed: cleanAv(seed) || (known && known.seed) || uid };
        S.dmThread = null;
        delete S.dmUnread[uid];
        updateDMPip();
        showView('dm');
        const r = await api(`/dm/thread?uid=${encodeURIComponent(S.user.uid)}&with=${encodeURIComponent(uid)}`);
        if (S.view !== 'dm' || !S.dmTarget || S.dmTarget.uid !== uid) return;
        S.dmThread = r.ok ? (r.data.messages || []).map(normDM) : [];
        const theirs = S.dmThread.filter(m => m.uid === uid).pop();
        if (theirs && S.dmTarget.name !== theirs.name) {
            S.dmTarget.name = theirs.name;
            renderTitle();
            E.input.dataset.ph = `Message @${theirs.name}`;
        }
        renderThread();
    }

    function knownUsers() {
        const map = new Map();
        for (let i = S.messages.length - 1; i >= 0; i--) {
            const m = S.messages[i];
            const key = showUid(m.uid) || 'n:' + m.name.toLowerCase();
            if (!m.admin && !map.has(key)) map.set(key, { uid: showUid(m.uid), name: m.name, color: m.color, seed: seedFor(m) });
        }
        S.dmInbox.forEach(i => {
            if (!map.has(i.partnerId) && i.partnerName && i.partnerName !== i.partnerId) map.set(i.partnerId, { uid: i.partnerId, name: i.partnerName, seed: cleanAv(i.partnerAvatar) || i.partnerId });
        });
        return [...map.values()];
    }

    function knownName(uid) {
        const u = knownUsers().find(x => x.uid === uid);
        return u ? u.name : '';
    }

    function resolveUser(arg) {
        const q = String(arg || '').trim().replace(/^[@#]/, '');
        if (!q) return null;
        if (/^\d+$/.test(q)) return { uid: q, name: knownName(q) || `#${q}` };
        const users = knownUsers().filter(u => u.uid !== S.user.uid);
        const lq = q.toLowerCase();
        return users.find(u => u.name.toLowerCase() === lq) || users.find(u => u.name.toLowerCase().startsWith(lq)) || null;
    }

    function cleanRoom(s) {
        return String(s || '').trim().replace(/[:\s]+/g, '-').replace(/[^\w-]/g, '').slice(0, 10);
    }

    function rememberRoom(name, pass) {
        S.user.rooms = [{ name, pass }, ...S.user.rooms.filter(r => r.name !== name)].slice(0, 10);
        saveUser();
    }

    function forgetRoom(name) {
        S.user.rooms = S.user.rooms.filter(r => r.name !== name);
        saveUser();
    }

    async function joinRoom(name, pass = '') {
        name = String(name || '').trim();
        if (name.toLowerCase() === 'global') name = '';
        if (name === S.room && pass === S.roomPass) { showView('chat'); return true; }
        if (name) {
            const p = new URLSearchParams({ roomId: name, limit: '1' });
            if (pass) p.set('roomPass', pass);
            const r = await api('/messages?' + p);
            if (r.status === 403) {
                forgetRoom(name);
                toast(pass ? 'Wrong password' : `#${name} is locked — use /join ${name} <password>`);
                return false;
            }
            if (!r.ok) { toast('Could not reach chat'); return false; }
            api('/rooms', { roomId: name, roomPass: pass });
            rememberRoom(name, pass);
        }
        S.user.seen[S.room] = Date.now();
        S.user.seen[name] = Date.now();
        S.room = name;
        S.roomPass = pass;
        S.user.currentRoom = name ? (pass ? `${name}:${pass}` : name) : '';
        saveUser();
        S.messages = [];
        S.last = null;
        setReply(null);
        setConnected(false);
        showView('chat');
        connect();
        return true;
    }

    async function clickRoom(t) {
        const name = t.dataset.room;
        if (t.dataset.locked !== '1') { joinRoom(name, ''); return; }
        const saved = (S.user.rooms.find(r => r.name === name) || {}).pass || '';
        if (saved && await joinRoom(name, saved)) return;
        E.sheet.querySelectorAll('.pc-passrow').forEach(n => n.remove());
        t.insertAdjacentHTML('afterend', `<div class="pc-passrow"><input class="pc-field" type="password" placeholder="Password for #${esc(name)}" maxlength="20"><button class="pc-btn primary" data-act="roompass" data-room="${esc(name)}">Join</button></div>`);
        t.nextElementSibling.querySelector('input').focus();
    }

    function renderRooms() {
        E.sheet.innerHTML = `<input class="pc-field" data-r2="rsearch" placeholder="Find or create a room…" maxlength="10" autocomplete="off"><div data-r2="rlist"></div>`;
        drawRooms();
        E.sheet.querySelector('[data-r2=rsearch]').focus();
        refreshRooms();
    }

    async function refreshRooms() {
        const r = await api('/rooms');
        if (!r.ok || !E.panel) return;
        S.rooms = r.data.rooms || [];
        S.globalStat = r.data.global || null;
        if (S.view === 'rooms') drawRooms();
        else if (S.view === 'chat') renderTitle();
    }

    function roomStat(name) {
        return name ? (S.rooms.find(r => r.name === name) || {}) : (S.globalStat || {});
    }

    function hasNew(name, last) {
        if (name === S.room) return false;
        const seen = S.user.seen[name];
        return seen !== undefined && (last || 0) > seen;
    }

    function anyNewRooms() {
        if (hasNew('', roomStat('').lastActivity)) return true;
        return S.rooms.some(r => hasNew(r.name, r.lastActivity));
    }

    function markSeen() {
        if (!S.open || S.view !== 'chat' || document.hidden) return;
        S.user.seen[S.room] = Date.now();
        saveUser();
    }

    async function deleteRoom(btn) {
        const name = btn.dataset.room;
        if (!name) return;
        if (!btn.classList.contains('arm')) {
            btn.classList.add('arm');
            btn.textContent = 'Delete?';
            btn.title = 'Click again — this deletes the room and all its messages';
            setTimeout(() => { if (btn.isConnected) { btn.classList.remove('arm'); btn.innerHTML = icon('trash', 14); btn.title = 'Delete room'; } }, 3000);
            return;
        }
        btn.disabled = true;
        try {
            await adminCall('chat', { action: 'delete_room', name });
            S.rooms = S.rooms.filter(r => r.name !== name);
            forgetRoom(name);
            if (S.room === name) { S.room = ''; S.roomPass = ''; S.user.currentRoom = ''; saveUser(); S.messages = []; connect(); }
            if (S.view === 'rooms') drawRooms();
            toast(`Deleted #${name}`, true);
        } catch (e) {
            btn.disabled = false;
            toast(e.message);
        }
    }

    function drawRooms() {
        const list = E.sheet.querySelector('[data-r2=rlist]');
        if (!list) return;
        const raw = E.sheet.querySelector('[data-r2=rsearch]').value.trim();
        const q = raw.toLowerCase();
        const clean = cleanRoom(raw);
        const match = r => r.name && (!q || r.name.toLowerCase().includes(q));
        const byActivity = (a, b) => (b.lastActivity || 0) - (a.lastActivity || 0);
        const main = S.rooms.filter(r => r.official && match(r)).sort(byActivity);
        const community = S.rooms.filter(r => !r.official && match(r)).sort(byActivity);
        const exists = !clean || clean.toLowerCase() === 'global' || S.rooms.some(r => r.name.toLowerCase() === clean.toLowerCase());
        const now = Date.now();
        const canDel = adminCan('chat', 'delete_room');
        const row = (name, stat, isMain) => {
            const cur = name === S.room;
            const last = stat.lastActivity || 0;
            const fresh = hasNew(name, last);
            const live = now - last < 3 * 60000;
            const warm = now - last < 3600000;
            const sub = live ? 'Active now' : last ? `${stat.recent ? `${stat.recent} today · ` : ''}${ago(last)}` : 'No messages yet';
            return `<div class="pc-row${cur ? ' cur' : ''}${fresh ? ' fresh' : ''}" data-act="room" data-room="${esc(name)}" data-locked="${stat.hasPassword ? 1 : 0}">
                <span class="pc-rico${isMain ? ' main' : ''}">${icon('hash', 15)}<i class="pc-dot${live ? ' live' : warm ? ' warm' : ''}"></i></span>
                <div class="grow"><span class="pc-rname">${esc(name || 'global')}</span><span class="sub">${esc(sub)}</span></div>
                ${fresh ? '<span class="pc-new">NEW</span>' : ''}${cur ? '<span class="pc-here">Here</span>' : ''}${stat.hasPassword ? icon('lock', 14) : ''}${name && canDel ? `<button class="pc-rdel" data-act="roomdel" data-room="${esc(name)}" title="Delete room">${icon('trash', 14)}</button>` : ''}</div>`;
        };
        let h = '';
        if (!exists) {
            h += `<div class="pc-sec">Create</div><div class="pc-row" data-act="create">${icon('plus', 16)}<div class="grow"><span>Create <b>#${esc(clean)}</b></span><span class="sub">Add a password below to make it private</span></div></div>
                <div class="pc-create-pass"><input class="pc-field" data-r2="rpass" type="password" placeholder="Password (optional)" maxlength="20" autocomplete="new-password"></div>`;
        }
        const showGlobal = !q || 'global'.includes(q);
        if (showGlobal || main.length) {
            h += '<div class="pc-sec">Main rooms</div>';
            if (showGlobal) h += row('', roomStat(''), true);
            h += main.map(r => row(r.name, r, true)).join('');
        }
        if (community.length) h += '<div class="pc-sec">Community</div>' + community.map(r => row(r.name, r, false)).join('');
        if (q && !main.length && !community.length && !showGlobal) h += `<div class="pc-note">No rooms match “${esc(raw)}”.</div>`;
        if (S.room) h += `<div class="pc-sec">Current</div><div class="pc-row" data-act="leave">${icon('back', 16)}<div class="grow"><span>Leave #${esc(S.room)}</span><span class="sub">Back to #global</span></div></div>`;
        list.innerHTML = h;
    }

    function renderInbox() {
        if (!hasId()) {
            E.sheet.innerHTML = `<div class="pc-empty">${icon('inbox', 30)}<b>DMs need a Phantom ID</b><span>Your ID is assigned automatically. Reload the page and try again.</span></div>`;
            return;
        }
        E.sheet.innerHTML = `<input class="pc-field" data-r2="dmfind" placeholder="Start a DM — name or #ID" maxlength="24" autocomplete="off"><div data-r2="dmsug"></div><div class="pc-sec">Conversations</div><div data-r2="dmlist"></div>`;
        fillInbox(!S.dmInbox.length);
        api(`/dm/inbox?uid=${encodeURIComponent(S.user.uid)}`).then(r => {
            if (r.ok) S.dmInbox = r.data.inbox || [];
            if (S.view === 'inbox') fillInbox();
        });
    }

    function fillInbox(loading) {
        const list = E.sheet.querySelector('[data-r2=dmlist]');
        if (!list) return;
        if (!S.dmInbox.length) {
            list.innerHTML = `<div class="pc-note">${loading ? 'Loading…' : 'No conversations yet. Click someone\'s name in chat to message them.'}</div>`;
            return;
        }
        list.innerHTML = S.dmInbox.filter(i => !isBlocked({ uid: i.partnerId, name: i.partnerName })).map(i => {
            const name = i.partnerName && i.partnerName !== i.partnerId ? i.partnerName : (knownName(i.partnerId) || `#${i.partnerId}`);
            const u = S.dmUnread[i.partnerId] || 0;
            return `<div class="pc-row" data-act="opendm" data-uid="${esc(i.partnerId)}" data-name="${esc(name)}" data-av="${esc(i.partnerAvatar || '')}">
                ${av(i.partnerAvatar || i.partnerId)}
                <div class="grow"><span class="pc-row-top"><b>${esc(name)}</b><span class="sub">${ago(i.lastTs)}</span></span><span class="sub${u ? ' strong' : ''}">${i.lastFromMe ? 'You: ' : ''}${esc(i.lastMsg)}</span></div>
                ${u ? `<span class="pc-pip show static">${u}</span>` : ''}</div>`;
        }).join('');
    }

    function drawDMSuggestions() {
        const box = E.sheet.querySelector('[data-r2=dmsug]');
        const raw = E.sheet.querySelector('[data-r2=dmfind]').value.trim();
        if (!box) return;
        if (!raw) { box.innerHTML = ''; return; }
        const q = raw.replace(/^[@#]/, '').toLowerCase();
        let users = knownUsers().filter(u => u.uid && u.uid !== S.user.uid && (u.name.toLowerCase().includes(q) || u.uid.startsWith(q)));
        if (/^\d+$/.test(q) && q !== S.user.uid && !users.some(u => u.uid === q)) users.unshift({ uid: q, name: knownName(q) || `#${q}` });
        users = users.slice(0, 5);
        box.innerHTML = users.length
            ? users.map(u => `<div class="pc-row" data-act="opendm" data-uid="${esc(u.uid)}" data-name="${esc(u.name)}" data-av="${esc(u.seed || '')}">${av(u.seed || u.uid, 'sm')}<div class="grow"><span>${esc(u.name)}</span><span class="sub">#${esc(u.uid)}</span></div></div>`).join('')
            : `<div class="pc-note">No one called “${esc(raw)}” has chatted recently — try their #ID.</div>`;
    }

    function renderSettings() {
        const p = S.user.prefs;
        const sw = (key, label, sub) => `<div class="pc-row" data-act="pref" data-key="${key}"><div class="grow"><span>${label}</span><span class="sub">${sub}</span></div><span class="pc-switch${p[key] ? ' on' : ''}"></span></div>`;
        const name = S.user.name || '';
        const blocked = S.user.blocked.map((b, i) => `<div class="pc-row">${av(b.uid || 'n' + String(b.name || '').toLowerCase(), 'sm')}<div class="grow"><span>${esc(b.name || '#' + b.uid)}</span>${b.uid ? `<span class="sub">#${esc(b.uid)}</span>` : ''}</div><button class="pc-btn" data-act="unblock" data-i="${i}">Unblock</button></div>`).join('');
        const cur = mySeed();
        if (!S.avChoices) S.avChoices = Array.from({ length: 10 }, () => Math.random().toString(36).slice(2, 10));
        const choices = [cur, ...S.avChoices.filter(s => s !== cur)].slice(0, 11);
        const picker = choices.map(s => `<button class="pc-avopt${s === cur ? ' on' : ''}" data-act="pickav" data-seed="${esc(s)}" title="Use this avatar">${avatarSvg(s)}</button>`).join('')
            + `<button class="pc-avopt more" data-act="moreav" title="Show more">${icon('shuffle', 16)}</button>`;
        E.sheet.innerHTML = `
            <div class="pc-sec">Profile</div>
            <div class="pc-profile">
                ${av(cur, 'lg')}
                <div class="grow"><input class="pc-field" data-r2="nick" value="${esc(name)}" maxlength="20" placeholder="Nickname" autocomplete="off">
                <span class="sub">${hasId() ? `Your ID <span class="pc-copy" data-act="copyid" data-uid="${esc(S.user.uid)}" title="Copy">#${esc(S.user.uid)}</span>` : 'No Phantom ID yet — DMs are off'}</span></div>
                <button class="pc-btn primary" data-act="savenick">Save</button>
            </div>
            ${S.avatars ? `<div class="pc-sec">Avatar</div>
            <div class="pc-avpick">${picker}</div>
            <div class="pc-note">Everyone sees your avatar on messages you send from now on.</div>` : ''}
            <div class="pc-sec">Notifications</div>
            ${sw('sound', 'Sounds', 'Soft ping for messages, mentions and DMs')}
            ${sw('alerts', 'Pop-up alerts', 'Show mentions and DMs while chat is closed')}
            <div class="pc-sec">Appearance</div>
            ${sw('compact', 'Compact mode', 'Hide avatars and tighten spacing')}
            ${S.avatars ? sw('ids', 'Show user IDs', 'Display #ID next to names') : ''}
            <div class="pc-sec">Blocked · ${S.user.blocked.length}</div>
            ${blocked || '<div class="pc-note">Nobody blocked. Click a name in chat to block someone.</div>'}`;
    }

    function renderOnboard() {
        E.sheet.innerHTML = `<div class="pc-hero">
            <div class="pc-hero-icon">${icon('chat', 26)}</div>
            <h3>Join the conversation</h3>
            <p>Pick a nickname. It's how everyone sees you, and you can change it any time.</p>
            <input class="pc-field center" data-r2="onname" maxlength="20" placeholder="Nickname" value="${esc(S.user.name || '')}" autocomplete="off">
            <button class="pc-btn primary wide" data-act="onboard">Join chat</button>
            <small>Be kind — messages are moderated.</small>
        </div>`;
        if (S.open) setTimeout(() => { const f = E.sheet.querySelector('[data-r2=onname]'); if (f) f.focus(); }, 60);
    }

    function renderWelcome() {
        E.sheet.innerHTML = `<div class="pc-hero">
            <div class="pc-hero-icon warn">${icon('chat', 26)}</div>
            <h3>Announcement</h3>
            <div class="pc-announce">${esc(S.welcome || '')}</div>
            <button class="pc-btn primary wide" data-act="welcome-ok">Got it</button>
        </div>`;
    }

    function onSheetKey(e) {
        if (e.key !== 'Enter') return;
        const r = e.target.dataset && e.target.dataset.r2;
        const pass = e.target.closest('.pc-passrow');
        e.preventDefault();
        if (r === 'onname') act('onboard');
        else if (r === 'nick') act('savenick');
        else if (pass) pass.querySelector('button').click();
        else if (r === 'rpass') act('create');
        else if (r === 'rsearch') {
            const first = E.sheet.querySelector('[data-r2=rlist] [data-act=create], [data-r2=rlist] [data-act=room]');
            if (first) first.click();
        } else if (r === 'dmfind') {
            const first = E.sheet.querySelector('[data-r2=dmsug] [data-act=opendm]');
            if (first) first.click();
        }
    }

    function onSheetInput(e) {
        const r = e.target.dataset && e.target.dataset.r2;
        if (r === 'rsearch') drawRooms();
        else if (r === 'dmfind') drawDMSuggestions();
    }

    function openCard(anchor, info) {
        closeCard();
        const uid = showUid(info.uid);
        const me = uid ? uid === S.user.uid : info.name === S.user.name;
        const blocked = isBlocked({ uid, name: info.name });
        const c = safeColor(info.color, info.name);
        const node = el('div', { class: 'pc-card' }, `
            <div class="pc-card-top">${av(info.seed || seedFor(info), 'lg')}
            <div><b style="color:${c}">${esc(info.name)}</b><small>${uid ? `<span class="pc-copy" data-act="copyid" data-uid="${uid}" title="Copy ID">#${uid}</span>` : 'No ID'}${me ? ' · you' : ''}</small></div></div>
            ${me ? '' : `<div class="pc-card-actions">
                <button class="pc-btn" data-act="c-mention">Mention</button>
                ${uid && hasId() ? '<button class="pc-btn primary" data-act="c-dm">Message</button>' : ''}
                <button class="pc-btn danger" data-act="c-block">${blocked ? 'Unblock' : 'Block'}</button>
            </div>`}
            ${!me && adminSession() ? modSectionHtml(uid) : ''}`);
        E.panel.appendChild(node);
        S.card = { node, anchor, uid, name: info.name, seed: info.seed || '' };
        placeCard();
        if (!me && adminSession()) fillModInfo(node, uid, info.name);
    }

    function placeCard() {
        const c = S.card;
        if (!c || !c.node.isConnected) return;
        const pr = E.panel.getBoundingClientRect(), ar = c.anchor.getBoundingClientRect();
        let top = ar.bottom - pr.top + 6;
        const left = Math.max(8, Math.min(ar.left - pr.left, pr.width - c.node.offsetWidth - 8));
        if (top + c.node.offsetHeight > pr.height - 8) top = ar.top - pr.top - c.node.offsetHeight - 6;
        c.node.style.top = Math.max(8, top) + 'px';
        c.node.style.left = left + 'px';
    }

    const ADMIN_XT = 'https://xternal.leelive2021.workers.dev/admin';
    const NO_ACCESS = "You don't have access to that";
    let modCache = { at: 0, xt: null, chat: null };

    function adminSession() {
        try {
            const s = JSON.parse(sessionStorage.getItem('phantom_admin_session') || 'null');
            return s && typeof s.pass === 'string' && s.pass ? s : null;
        } catch { return null; }
    }

    function adminPermOk(perms, req) {
        if (req && typeof req === 'object' && Array.isArray(req.any)) return req.any.some(r => adminPermOk(perms, r));
        const [g, k] = String(req).split('.');
        return !!(perms && perms[g] && perms[g][k] !== false);
    }

    function adminCan(kind, action) {
        const s = adminSession();
        if (!s) return false;
        if (s.role === 'owner') return true;
        const reqs = ((kind === 'chat' ? s.chatActionPerms : s.actionPerms) || {})[action];
        return Array.isArray(reqs) && reqs.every(r => adminPermOk(s.perms, r));
    }

    async function adminCall(kind, payload) {
        const s = adminSession();
        if (!s) throw new Error('Sign in to admin tools first');
        let res;
        try {
            res = await fetch(kind === 'chat' ? CHAT_URL + '/admin' : ADMIN_XT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pass: s.pass, ...payload }),
            });
        } catch { throw new Error('Network error'); }
        let data = {};
        try { data = await res.json(); } catch { }
        if (res.status === 401) {
            try { sessionStorage.removeItem('phantom_admin_session'); } catch { }
            throw new Error('Admin session expired — sign in again');
        }
        if (res.status === 403) throw new Error(NO_ACCESS);
        if (!res.ok || data.error) throw new Error(String(data.error || 'Error ' + res.status));
        return data;
    }

    async function modData(force) {
        if (!force && modCache.at && Date.now() - modCache.at < 60000) return modCache;
        const s = adminSession();
        if (!s) return modCache;
        const [xt, chat] = await Promise.allSettled([
            fetch(ADMIN_XT + '?pass=' + encodeURIComponent(s.pass)).then(r => r.ok ? r.json() : null),
            adminCan('chat', 'get_config') ? adminCall('chat', { action: 'get_config', roomId: S.room }) : Promise.resolve(null),
        ]);
        modCache = { at: Date.now(), xt: xt.status === 'fulfilled' ? xt.value : null, chat: chat.status === 'fulfilled' ? chat.value : null };
        return modCache;
    }

    function modSectionHtml(uid) {
        const btns = [
            adminCan('chat', 'delete_message') ? '<button class="pc-btn" data-act="m-purge">Delete messages</button>' : '',
            uid && adminCan('chat', 'mute_uid') ? '<button class="pc-btn" data-act="m-mute" data-r2="mmute">Mute</button>' : '',
            uid && adminCan('xt', 'ban_user') ? '<button class="pc-btn danger" data-act="m-ban" data-r2="mban">Ban</button>' : '',
        ].join('');
        return `<div class="pc-mod"><div class="pc-mod-head">${icon('shield', 12)}Admin</div><div class="pc-mod-info" data-r2="minfo"><span class="pc-mod-dim">Loading…</span></div>${btns ? `<div class="pc-card-actions">${btns}</div>` : ''}</div>`;
    }

    async function fillModInfo(node, uid, name) {
        const d = await modData();
        if (!S.card || S.card.node !== node) return;
        const info = node.querySelector('[data-r2=minfo]');
        const rows = [];
        const xt = d.xt || {};
        const user = uid ? (xt.allUsers || []).find(u => String(u.userid) === uid) : null;
        const online = uid && (xt.activeUsers || []).some(u => String(u.userid) === uid);
        const banned = uid && (xt.bannedUsers || []).map(String).includes(uid);
        const muted = uid && ((d.chat && d.chat.config && d.chat.config.mutedUIDs) || []).map(String).includes(uid);
        if (user && user.hostname) rows.push(`<div><span class="pc-mod-dim">Host</span><b>${esc(user.hostname)}</b></div>`);
        if (user && user.location) rows.push(`<div><span class="pc-mod-dim">Location</span><b>${esc(user.location)}</b></div>`);
        if (uid) rows.push(`<div><span class="pc-mod-dim">Status</span><b>${banned ? 'Banned' : online ? 'Online now' : user && user.last_seen ? 'Seen ' + ago(user.last_seen * 1000) : 'Offline'}${muted ? ' · muted' : ''}</b></div>`);
        if (!uid) rows.push('<div><span class="pc-mod-dim">No ID — only their messages can be removed</span></div>');
        info.innerHTML = rows.join('') || '<span class="pc-mod-dim">No info available</span>';
        const mb = node.querySelector('[data-r2=mmute]');
        if (mb) { mb.textContent = muted ? 'Unmute' : 'Mute'; mb.dataset.on = muted ? '1' : ''; }
        const bb = node.querySelector('[data-r2=mban]');
        if (bb) { bb.textContent = banned ? 'Unban' : 'Ban'; bb.dataset.on = banned ? '1' : ''; }
        placeCard();
    }

    async function modDelete(m, btn) {
        if (!m) return;
        btn.disabled = true;
        try {
            await adminCall('chat', { action: 'delete_message', messageId: m.id, roomId: S.room });
            removeMsg(m.id);
        } catch (e) {
            btn.disabled = false;
            toast(e.message);
        }
    }

    async function modPurge(btn) {
        const c = S.card;
        if (!c) return;
        const lname = String(c.name || '').toLowerCase();
        const msgs = S.messages.filter(m => !m.admin && (c.uid ? m.uid === c.uid : m.name.toLowerCase() === lname));
        if (!msgs.length) { toast('No messages from them here', true); return; }
        btn.disabled = true;
        btn.textContent = 'Deleting…';
        let done = 0;
        for (const m of msgs) {
            try {
                await adminCall('chat', { action: 'delete_message', messageId: m.id, roomId: S.room });
                removeMsg(m.id);
                done++;
            } catch (e) { toast(e.message); break; }
        }
        closeCard();
        if (done) toast(`Deleted ${done} message${done === 1 ? '' : 's'}`, true);
    }

    async function modMute(btn) {
        const c = S.card;
        if (!c || !c.uid) return;
        const on = btn.dataset.on === '1';
        btn.disabled = true;
        try {
            await adminCall('chat', { action: on ? 'unmute_uid' : 'mute_uid', uid: c.uid });
            modCache.at = 0;
            toast(`${on ? 'Unmuted' : 'Muted'} ${c.name}`, true);
            closeCard();
        } catch (e) { btn.disabled = false; toast(e.message); }
    }

    async function modBan(btn) {
        const c = S.card;
        if (!c || !c.uid) return;
        const on = btn.dataset.on === '1';
        if (!on && !btn.classList.contains('arm')) {
            btn.classList.add('arm');
            btn.textContent = 'Click to confirm';
            return;
        }
        btn.disabled = true;
        try {
            await adminCall('xt', { action: on ? 'unban_user' : 'ban_user', value: c.uid });
            modCache.at = 0;
            toast(`${on ? 'Unbanned' : 'Banned'} ${c.name}`, true);
            closeCard();
        } catch (e) { btn.disabled = false; toast(e.message); }
    }

    function openCardForName(name, anchor) {
        const lname = String(name).toLowerCase();
        const u = knownUsers().find(x => x.name.toLowerCase() === lname) || { name };
        openCard(anchor, u);
    }

    function closeCard() {
        if (S.card) { S.card.node.remove(); S.card = null; }
    }

    function toggleBlock(info) {
        const uid = showUid(info.uid);
        if (isBlocked({ uid, name: info.name })) {
            const ln = String(info.name).toLowerCase();
            S.user.blocked = S.user.blocked.filter(b => !((uid && b.uid === uid) || (b.name && b.name.toLowerCase() === ln)));
            toast(`Unblocked ${info.name}`, true);
        } else {
            S.user.blocked.push({ uid, name: info.name });
            toast(`Blocked ${info.name}`, true);
        }
        saveUser();
        if (S.view === 'chat') renderChat(true);
        else if (S.view === 'dm') renderThread();
    }

    function setReply(m) {
        S.replyTo = m ? { id: m.id, name: m.name } : null;
        if (!E.replybar) return;
        E.replybar.classList.toggle('show', !!m);
        E.replybar.innerHTML = m ? `${icon('reply', 13)}<span>Replying to <b>${esc(m.name)}</b> — ${esc(m.message.slice(0, 80))}</span><button class="pc-icon sm" data-act="unreply" title="Cancel (Esc)">${icon('close', 13)}</button>` : '';
        if (m) E.input.focus();
    }

    const FORMATS = {
        bold: { cmd: 'bold', label: 'Bold', md: '**' },
        italic: { cmd: 'italic', label: 'Italic', md: '*' },
        strike: { cmd: 'strikeThrough', label: 'Strike', md: '~~' },
        spoiler: { cmd: 'underline', label: 'Spoiler', md: '||' },
    };

    function wrapMd(s, m) {
        if (!s.trim()) return s;
        const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
        return lead + m + s.trim() + m + trail;
    }

    function serializeEd(node) {
        let out = '';
        node.childNodes.forEach(n => {
            if (n.nodeType === 3) { out += n.nodeValue.replace(/ /g, ' '); return; }
            if (n.nodeType !== 1) return;
            const t = n.nodeName;
            if (t === 'BR') { out += '\n'; return; }
            if ((t === 'DIV' || t === 'P') && out && !out.endsWith('\n')) out += '\n';
            let inner = serializeEd(n);
            const st = n.style || {};
            const deco = (st.textDecoration || '') + ' ' + (st.textDecorationLine || '');
            if (t === 'U' || deco.includes('underline')) inner = wrapMd(inner, '||');
            if (t === 'S' || t === 'STRIKE' || t === 'DEL' || deco.includes('line-through')) inner = wrapMd(inner, '~~');
            if (t === 'I' || t === 'EM' || st.fontStyle === 'italic') inner = wrapMd(inner, '*');
            if (t === 'B' || t === 'STRONG' || st.fontWeight === 'bold' || +st.fontWeight >= 600) inner = wrapMd(inner, '**');
            out += inner;
        });
        return out;
    }

    function edEl() {
        if (S.editing && S.editing.el && !S.editing.el.isConnected) S.editing = null;
        return S.editing && S.editing.el ? S.editing.el : E.input;
    }

    function getText(ed = edEl()) {
        return serializeEd(ed).replace(/[\u200B\u2060]/g, '').replace(/\*\*\*\*|~~~~|\|\|\|\|/g, '').replace(/\n+$/, '');
    }

    function mdToHtml(md) {
        return esc(md)
            .replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>')
            .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
            .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)/g, '$1<i>$2</i>')
            .replace(/~~(.+?)~~/g, '<s>$1</s>')
            .replace(/\|\|(.+?)\|\|/g, '<u>$1</u>')
            .replace(/\n/g, '<br>');
    }

    function caretEnd() {
        const r = document.createRange();
        r.selectNodeContents(edEl());
        r.collapse(false);
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
    }

    function ensureCaret() {
        const ed = edEl();
        ed.focus();
        const sel = getSelection();
        if (!sel.rangeCount || !ed.contains(sel.anchorNode)) caretEnd();
    }

    function setText(md) {
        E.input.innerHTML = md ? mdToHtml(md) : '';
        E.input.focus();
        caretEnd();
        updateSend();
    }

    function beforeCaret() {
        const sel = getSelection();
        const ed = edEl();
        if (!sel.rangeCount || !ed.contains(sel.anchorNode)) return '';
        const r = document.createRange();
        r.selectNodeContents(ed);
        r.setEnd(sel.anchorNode, sel.anchorOffset);
        return r.toString().replace(/ /g, ' ');
    }

    function deleteBack(n) {
        const sel = getSelection();
        for (let i = 0; i < n; i++) sel.modify('extend', 'backward', 'character');
        if (!sel.isCollapsed) document.execCommand('delete');
    }

    function toggleStyle(kind) {
        const f = FORMATS[kind];
        if (!f) return;
        ensureCaret();
        document.execCommand('styleWithCSS', false, false);
        document.execCommand(f.cmd);
        updateFmtState();
    }

    function updateFmtState() {
        if (!E.fstate) return;
        const tags = { bold: ['B', 'STRONG'], italic: ['I', 'EM'], strike: ['S', 'STRIKE', 'DEL'], spoiler: ['U'] };
        const inTag = new Set();
        const sel = getSelection();
        for (let n = sel.rangeCount ? sel.anchorNode : null; n && n !== edEl(); n = n.parentNode) inTag.add(n.nodeName);
        const on = document.activeElement === edEl()
            ? Object.keys(FORMATS).filter(k => {
                try { return document.queryCommandState(FORMATS[k].cmd); } catch { return tags[k].some(t => inTag.has(t)); }
            })
            : [];
        const key = on.join(',');
        if (E.fstate.dataset.on === key) return;
        E.fstate.dataset.on = key;
        E.fstate.innerHTML = on.map(k => `<button data-act="untoggle" data-fx="${k}" title="Turn off ${FORMATS[k].label.toLowerCase()}">${FORMATS[k].label} ✕</button>`).join('');
    }

    function updateSend() {
        const text = getText(E.input);
        const len = text.length;
        E.input.classList.toggle('is-empty', !E.input.textContent);
        E.send.disabled = S.sending || !text.trim() || len > MAX_MSG;
        E.count.textContent = len > MAX_MSG - 60 ? String(MAX_MSG - len) : '';
        E.count.classList.toggle('warn', MAX_MSG - len <= 20);
    }

    function clearInput() {
        E.input.innerHTML = '';
        updateSend();
        updateFmtState();
        closePop();
    }

    function insertText(s) {
        ensureCaret();
        document.execCommand('insertText', false, s);
        updateSend();
    }

    function onInput() {
        const ed = edEl();
        ed.classList.toggle('is-empty', !ed.textContent);
        updateSend();
        updateFmtState();
        const before = beforeCaret();
        let m;
        if ((m = before.match(/^\/(\w*)$/))) return openAC(S.editing ? 'fmt' : 'cmd', m[0].length, m[1]);
        if ((m = before.match(/\s\/(\w*)$/))) return openAC('fmt', m[0].length - 1, m[1]);
        if ((m = before.match(/^\/(?:dm|block|unblock|mute|unmute)\s+([@#]?\w*)$/i))) return openAC('user', m[1].length, m[1].replace(/^[@#]/, ''));
        if ((m = before.match(/(?:^|\s)@(\w*)$/))) return openAC('mention', m[1].length + 1, m[1]);
        if ((m = before.match(/(?:^|\s):([a-z0-9_+]{2,})$/i))) return openAC('emoji', m[1].length + 1, m[1]);
        if (S.pop === 'ac') closePop();
    }

    function cmdItem(c) {
        return {
            html: `<span class="k">${icon('slash', 14)}</span><span>${c.name}${c.args ? ` <i>${esc(c.args)}</i>` : ''}</span><small>${esc(c.desc)}</small>`,
            value: `/${c.name} `,
            fmt: c.fmt,
        };
    }

    function openAC(type, back, q) {
        q = q.toLowerCase();
        let items = [];
        if (type === 'cmd') {
            items = COMMANDS.filter(c => c.name.startsWith(q) && cmdAllowed(c)).map(cmdItem);
        } else if (type === 'fmt') {
            items = COMMANDS.filter(c => c.fmt && c.name.startsWith(q)).map(cmdItem);
        } else if (type === 'emoji') {
            items = Object.keys(EMOJI).filter(k => k.includes(q))
                .sort((a, b) => (a.startsWith(q) ? 0 : 1) - (b.startsWith(q) ? 0 : 1))
                .slice(0, 8)
                .map(k => ({ html: `<span class="k">${EMOJI[k]}</span><span>:${k}:</span>`, value: EMOJI[k] }));
        } else {
            const users = knownUsers().filter(u => u.name !== S.user.name && (type === 'mention' || u.uid) && u.name.toLowerCase().includes(q));
            items = users.slice(0, 8).map(u => ({
                html: `${av(u.seed, 'xs')}<span>${esc(u.name)}</span>${u.uid ? `<small>#${u.uid}</small>` : ''}`,
                value: type === 'mention' ? `@${u.name}` : `#${u.uid}`,
            }));
        }
        if (!items.length) { closePop(); return; }
        S.ac = { type, back, items, index: 0 };
        S.pop = 'ac';
        paintAC();
    }

    function paintAC() {
        const t = { cmd: 'Commands', fmt: 'Formatting', emoji: 'Emoji', mention: 'Members', user: 'Members' }[S.ac.type];
        E.pop.innerHTML = `<div class="pc-pop-ttl">${t}</div>` + S.ac.items.map((it, i) => `<div class="pc-opt${i === S.ac.index ? ' active' : ''}" data-i="${i}">${it.html}</div>`).join('');
        E.pop.classList.add('show');
        const a = E.pop.querySelector('.pc-opt.active');
        if (a) a.scrollIntoView({ block: 'nearest' });
    }

    function applyAC(i) {
        const it = S.ac && S.ac.items[i];
        if (!it) return;
        const back = S.ac.back;
        closePop();
        ensureCaret();
        deleteBack(back);
        if (it.fmt) toggleStyle(it.fmt);
        else document.execCommand('insertText', false, it.value.endsWith(' ') ? it.value : it.value + ' ');
        updateSend();
    }

    function openPicker() {
        const seen = new Set();
        const btns = Object.entries(EMOJI).filter(([, e]) => !seen.has(e) && seen.add(e))
            .map(([k, e]) => `<button data-emoji="${e}" title=":${k}:">${e}</button>`).join('');
        E.pop.innerHTML = `<div class="pc-pop-ttl">Emoji</div><div class="pc-grid">${btns}</div>`;
        E.pop.classList.add('show');
        S.pop = 'emoji';
        S.ac = null;
    }

    function closePop() {
        if (!E.pop) return;
        E.pop.classList.remove('show');
        S.pop = null;
        S.ac = null;
    }

    function onInputKey(e) {
        if (S.pop === 'ac' && S.ac) {
            const n = S.ac.items.length;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                S.ac.index = (S.ac.index + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
                paintAC();
                return;
            }
            if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
                const it = S.ac.items[S.ac.index];
                const exactCmd = S.ac.type === 'cmd' && !it.fmt && getText().trim() === it.value.trim();
                if (!exactCmd || e.key === 'Tab') {
                    e.preventDefault();
                    applyAC(S.ac.index);
                    return;
                }
                closePop();
            }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(); return; }
        }
        if ((e.ctrlKey || e.metaKey) && !e.altKey) {
            const k = e.key.toLowerCase();
            const fx = e.shiftKey ? { x: 'strike', h: 'spoiler' }[k] : { b: 'bold', i: 'italic', u: 'spoiler' }[k];
            if (fx) { e.preventDefault(); toggleStyle(fx); return; }
        }
        if (e.key === 'Escape' && S.editing) { e.preventDefault(); e.stopPropagation(); stopEdit(); return; }
        if (e.key === 'ArrowUp' && !getText() && !S.editing && S.view === 'chat') {
            const last = [...S.messages].reverse().find(m => editKeys[m.id]);
            if (last) { e.preventDefault(); startEdit(last); return; }
        }
        if (e.key === 'Enter' && e.shiftKey) {
            e.preventDefault();
            document.execCommand('insertLineBreak');
            return;
        }
        if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            submit();
        }
    }

    function onPaste(e) {
        e.preventDefault();
        const t = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
        document.execCommand('insertText', false, t.slice(0, MAX_MSG));
    }

    function onSelChange() {
        if (E.input && document.activeElement === edEl()) updateFmtState();
    }

    function startEdit(m) {
        if (!m || !editKeys[m.id]) return;
        if (S.editing) stopEdit();
        if (S.view !== 'chat') showView('chat');
        setReply(null);
        closePop();
        const line = E.list.querySelector(`.pc-line[data-id="${CSS.escape(m.id)}"]`);
        if (!line) return;
        const ed = el('div', { class: 'pc-input pc-inline-ed', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true', 'data-ph': 'Edit message' });
        ed.innerHTML = mdToHtml(m.message);
        line.querySelector('.pc-text').replaceWith(ed);
        ed.insertAdjacentHTML('afterend', '<div class="pc-edit-hint">escape to <a data-act="unedit">cancel</a> · enter to <a data-act="saveedit">save</a></div>');
        line.classList.add('editing');
        ed.addEventListener('keydown', onInputKey);
        ed.addEventListener('input', onInput);
        ed.addEventListener('paste', onPaste);
        ed.addEventListener('drop', e => e.preventDefault());
        S.editing = { id: m.id, el: ed };
        ed.focus();
        caretEnd();
        line.scrollIntoView({ block: 'nearest' });
        updateFmtState();
    }

    function refreshLine(id) {
        const m = S.messages.find(x => x.id === id);
        const line = E.list && E.list.querySelector(`.pc-line[data-id="${CSS.escape(id)}"]`);
        if (m && line && S.view === 'chat') line.outerHTML = lineHtml(m, !!line.querySelector('.pc-ltime'));
    }

    function stopEdit() {
        if (!S.editing) return;
        const id = S.editing.id;
        S.editing = null;
        closePop();
        refreshLine(id);
        updateFmtState();
        if (E.input && S.open) E.input.focus();
    }

    async function saveEdit() {
        const id = S.editing.id;
        const m = S.messages.find(x => x.id === id);
        const text = shortcodes(getText().trim()).slice(0, MAX_MSG);
        if (!text) { toast('A message can\'t be empty — use delete instead'); return; }
        if (!m || text === m.message) { stopEdit(); return; }
        if (S.sending) return;
        S.sending = true;
        const r = await api('/edit', { id, key: editKeys[id], message: text });
        S.sending = false;
        if (!E.input) return;
        if (r.ok) {
            m.message = r.data.message || text;
            m.edited = true;
            stopEdit();
        } else {
            if (r.status === 403 && r.data.error === 'not your message') dropKey(id);
            toast(errorText(r));
        }
        updateSend();
    }

    async function deleteOwn(m, btn) {
        if (!m || !editKeys[m.id]) return;
        btn.disabled = true;
        const r = await api('/unsend', { id: m.id, key: editKeys[m.id] });
        if (r.ok || r.status === 404) {
            if (S.editing && S.editing.id === m.id) stopEdit();
            dropKey(m.id);
            removeMsg(m.id);
        } else {
            toast(errorText(r));
        }
    }

    function applyEdit(id, text) {
        const m = S.messages.find(x => x.id === id);
        if (!m) return;
        m.message = text;
        m.edited = true;
        if (S.editing && S.editing.id === id) return;
        refreshLine(id);
    }

    async function submit() {
        if (S.sending || !S.user.name) return;
        if (S.editing) { saveEdit(); return; }
        const text = getText().trim();
        if (!text) return;
        if (/^\/[a-z]/i.test(text) && !/^\/me\s/i.test(text)) {
            const out = await command(text);
            if (out === true) clearInput();
            else if (typeof out === 'string') sendText(out);
            return;
        }
        sendText(text);
    }

    async function command(text) {
        const [, cmd = '', rest = ''] = text.match(/^\/(\w+)\s*([\s\S]*)$/) || [];
        const arg = rest.trim();
        const tail = s => (arg ? arg + ' ' : '') + s;
        switch (cmd.toLowerCase()) {
            case 'help': showHelp(); return true;
            case 'bold':
            case 'italic':
            case 'strikethrough':
            case 'spoiler': {
                const kind = cmd.toLowerCase() === 'strikethrough' ? 'strike' : cmd.toLowerCase();
                if (arg) return wrapMd(arg, FORMATS[kind].md);
                clearInput();
                toggleStyle(kind);
                return false;
            }
            case 'shrug': return tail('¯\\_(ツ)_/¯');
            case 'tableflip': return tail('(╯°□°)╯︵ ┻━┻');
            case 'unflip': return tail('┬─┬ノ( º _ ºノ)');
            case 'lenny': return tail('( ͡° ͜ʖ ͡°)');
            case 'roll': {
                const n = Math.min(1000, Math.max(2, parseInt(arg, 10) || 6));
                return `🎲 rolled a d${n} → **${1 + Math.floor(Math.random() * n)}**`;
            }
            case 'flip': return `🪙 flipped a coin → **${Math.random() < 0.5 ? 'Heads' : 'Tails'}**`;
            case 'nick':
                if (!arg) { showView('settings'); return true; }
                if (!setName(arg)) return false;
                toast(`You are now ${S.user.name}`, true);
                return true;
            case 'join': {
                const [n, p = ''] = arg.split(/\s+/);
                if (!n) { showView('rooms'); return true; }
                const name = n.toLowerCase() === 'global' ? '' : (S.rooms.find(r => r.name.toLowerCase() === n.toLowerCase()) || {}).name || cleanRoom(n);
                return await joinRoom(name, p);
            }
            case 'leave': await joinRoom(''); return true;
            case 'rooms': showView('rooms'); return true;
            case 'dm': {
                const u = resolveUser(arg);
                if (!u) { toast(arg ? `No one called ${arg} — try their #ID` : 'Usage: /dm name or /dm #id'); return false; }
                openDM(u.uid, u.name, u.seed);
                return true;
            }
            case 'block':
            case 'unblock': {
                const u = resolveUser(arg) || (arg ? { uid: '', name: arg.replace(/^@/, '') } : null);
                if (!u) { toast(`Usage: /${cmd} name`); return false; }
                const isB = isBlocked({ uid: u.uid, name: u.name });
                if ((cmd.toLowerCase() === 'block') !== isB) toggleBlock(u);
                else toast(isB ? `${u.name} is already blocked` : `${u.name} isn't blocked`);
                return true;
            }
            case 'clear':
                if (S.view === 'chat') { S.messages = []; renderChat(); }
                return true;
            case 'mute':
            case 'unmute':
                return await muteCommand(cmd.toLowerCase(), arg);
            case 'tag': {
                if (!adminCan('chat', 'admin_send')) { toast('Unknown command /tag — try /help'); return false; }
                const label = cleanTag(arg);
                if (!arg || /^(off|none|clear|stop)$/i.test(arg)) {
                    if (S.adminTag) { setAdminTag(''); toast('Tag off — sending as yourself', true); return true; }
                    toast('Usage: /tag DEV   (then /tag off to stop)');
                    return false;
                }
                if (!label) { toast('Tags can use letters, numbers, spaces and - _ . ! +'); return false; }
                setAdminTag(label);
                toast(`Sending with the ${label} tag — /tag off to stop`, true);
                return true;
            }
            default:
                toast(`Unknown command /${cmd} — try /help`);
                return false;
        }
    }

    function cmdAllowed(c) {
        return !c.admin || adminCan('chat', c.admin);
    }

    const DUR_UNITS = [
        [/^(s|sec|secs|second|seconds)$/, 1000],
        [/^(m|min|mins|minute|minutes)$/, 60000],
        [/^(h|hr|hrs|hour|hours)$/, 3600000],
        [/^(d|day|days)$/, 86400000],
        [/^(w|wk|wks|week|weeks)$/, 604800000],
        [/^(mo|mos|month|months)$/, 2592000000],
        [/^(y|yr|yrs|year|years)$/, 31536000000],
    ];
    const MAX_MUTE_MS = 10 * 31536000000;

    function parseDuration(str) {
        const s = String(str || '').trim().toLowerCase();
        if (!s) return 0;
        if (/^(perm|permanent|permanently|forever|inf|infinite)$/.test(s)) return 0;
        const re = /(\d+(?:\.\d+)?)\s*([a-z]+)/g;
        let total = 0, found = 0, m;
        while ((m = re.exec(s))) {
            const unit = DUR_UNITS.find(([rx]) => rx.test(m[2]));
            if (!unit) return null;
            total += parseFloat(m[1]) * unit[1];
            found++;
        }
        if (!found || s.replace(/(\d+(?:\.\d+)?)\s*([a-z]+)/g, '').replace(/[\s,]|and/g, '')) return null;
        return total >= 1000 ? Math.round(total) : null;
    }

    function fmtDuration(ms) {
        const units = [['year', 31536000000], ['month', 2592000000], ['week', 604800000], ['day', 86400000], ['hour', 3600000], ['minute', 60000], ['second', 1000]];
        for (const [name, size] of units) {
            if (ms >= size) {
                const v = Math.round((ms / size) * 10) / 10;
                return `${v} ${name}${v === 1 ? '' : 's'}`;
            }
        }
        return 'a moment';
    }

    async function muteCommand(cmd, arg) {
        if (!adminCan('chat', cmd === 'mute' ? 'mute_uid' : 'unmute_uid')) {
            toast(`Unknown command /${cmd} — try /help`);
            return false;
        }
        const m = arg.match(/^(\S+)\s*([\s\S]*)$/);
        if (!m) { toast(cmd === 'mute' ? 'Usage: /mute name [10min | 2h | 1d | 0.5yr]' : 'Usage: /unmute name'); return false; }
        const u = resolveUser(m[1]);
        if (!u) { toast(`No one called ${m[1]} — try their #ID`); return false; }
        if (!u.uid) { toast(`${u.name} has no ID, so they can't be muted`); return false; }
        let ms = 0;
        if (cmd === 'mute') {
            ms = parseDuration(m[2]);
            if (ms === null) { toast('Time looks like 10min, 2h, 1d, 2w or 0.5yr'); return false; }
            if (ms > MAX_MUTE_MS) { toast('The longest mute is 10 years'); return false; }
        }
        try {
            const data = await adminCall('chat', cmd === 'mute' ? { action: 'mute_uid', uid: u.uid, duration: ms } : { action: 'unmute_uid', uid: u.uid });
            modCache.at = 0;
            if (cmd === 'mute') toast(`Muted ${u.name} ${ms ? 'for ' + fmtDuration(ms) : 'permanently'}`, true);
            else toast(data.wasMuted === false ? `${u.name} wasn't muted` : `Unmuted ${u.name}`, true);
            return true;
        } catch (e) {
            toast(e.message);
            return false;
        }
    }

    function showHelp() {
        if (S.view !== 'chat') showView('chat');
        const rows = COMMANDS.filter(cmdAllowed).map(c => `<div><code>/${c.name}${c.args ? ' ' + esc(c.args) : ''}</code><span>${esc(c.desc)}</span></div>`).join('');
        E.list.insertAdjacentHTML('beforeend', `<div class="pc-help"><b>Commands</b>${rows}<b>Formatting</b><div><span>Type a style command anywhere in your message to switch it on or off — it formats as you type.</span></div><div><code>Ctrl+B</code><code>Ctrl+I</code><code>Ctrl+Shift+X</code><code>Ctrl+Shift+H</code><code>:fire:</code></div></div>`);
        S.last = { system: true, ts: Date.now() };
        scrollBottom();
    }

    function setName(n) {
        n = String(n || '').trim().replace(/\s+/g, ' ');
        if (n.length < 2) { toast('Nickname needs at least 2 characters'); return false; }
        if (n.length > 20) { toast('Nickname can be at most 20 characters'); return false; }
        S.user.name = n;
        saveUser();
        return true;
    }

    async function sendText(text) {
        text = shortcodes(text).slice(0, MAX_MSG);
        const saved = getText();
        clearInput();
        S.sending = true;
        updateSend();
        let r;
        if (S.view === 'dm' && S.dmTarget) {
            r = await api('/dm/send', { name: S.user.name, message: text, uid: S.user.uid, targetUid: S.dmTarget.uid, targetName: S.dmTarget.name, avatar: S.user.avatar });
            if (r.ok) addToThread(normDM(r.data.message || { id: r.data.id, from: S.user.uid, fromName: S.user.name, message: text, ts: Date.now() }));
        } else {
            const tagged = S.adminTag && adminCan('chat', 'admin_send');
            if (tagged) {
                try {
                    const data = await adminCall('chat', { action: 'admin_send', name: S.user.name, message: text, roomId: S.room, tag: S.adminTag, avatar: S.user.avatar, replyTo: S.replyTo ? { id: S.replyTo.id } : undefined });
                    r = { ok: true, status: 200, data };
                    setReply(null);
                    if (data.message) ingest(data.message, true);
                } catch (e) {
                    r = { ok: false, status: 400, data: { error: e.message } };
                    if (!adminSession()) setAdminTag('');
                }
            } else {
                const body = { name: S.user.name, message: text, uid: S.user.uid, roomId: S.room, roomPass: S.roomPass, avatar: S.user.avatar };
                if (S.replyTo) body.replyTo = { id: S.replyTo.id };
                r = await api('/send', body);
                if (r.ok) {
                    setReply(null);
                    if (r.data.editKey && r.data.id) saveKey(String(r.data.id), r.data.editKey);
                    if (r.data.message) ingest(r.data.message, true);
                    if (r.data.id) refreshLine(String(r.data.id));
                }
            }
        }
        S.sending = false;
        if (!E.input) return;
        if (!r.ok) {
            if (!getText()) setText(saved);
            toast(errorText(r));
        }
        updateSend();
    }

    function errorText(r) {
        if (!r.status) return 'Connection problem — try again';
        const e = String(r.data.error || '');
        if (r.status === 429 || /too fast|slow down/.test(e)) return 'Slow down a little';
        if (r.status === 403 && e === 'chat is disabled') return 'Community chat is turned off right now';
        if (/muted/.test(e)) return r.data.until > Date.now() ? `You are muted for another ${fmtDuration(r.data.until - Date.now())}` : 'You are muted';
        if (e === 'inappropriate name') return 'Your nickname was blocked — change it in settings';
        if (r.data.moderated) return `Blocked: ${e}`;
        return e ? e[0].toUpperCase() + e.slice(1) : 'Failed to send';
    }

    function toast(msg, info) {
        if (!E.panel) return;
        let t = E.panel.querySelector('.pc-toast');
        if (!t) { t = el('div', { class: 'pc-toast', role: 'status' }); E.panel.appendChild(t); }
        t.textContent = msg;
        t.classList.toggle('info', !!info);
        t.classList.add('show');
        clearTimeout(t._h);
        t._h = setTimeout(() => t.classList.remove('show'), 2600);
    }

    function notify(name, text, color, seed, kicker, onClick) {
        if (!S.user.prefs.alerts) return;
        document.querySelectorAll('.pc-notif').forEach(n => n.remove());
        const c = safeColor(color, name);
        const n = el('div', { class: 'pc-notif', role: 'alert' }, `${S.avatars ? av(seed) : ''}<div class="grow"><small>${esc(kicker)}</small><b style="color:${c}">${esc(name)}</b><span>${esc(String(text).slice(0, 160))}</span></div>`);
        n.addEventListener('click', () => { n.remove(); onClick(); });
        document.body.appendChild(n);
        setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 260); }, 6000);
    }

    function openPanel() {
        if (!E.bubble || S.open) return;
        ensurePanel();
        S.open = true;
        E.panel.classList.add('open');
        E.bubble.classList.add('active');
        document.querySelectorAll('.pc-notif').forEach(n => n.remove());
        if (S.view === 'chat') { clearUnread(); scrollBottom(); }
        updateBadge();
        setTimeout(() => {
            if (!S.open) return;
            if (S.view === 'chat' || S.view === 'dm') E.input.focus();
            else { const f = E.sheet.querySelector('input'); if (f) f.focus(); }
        }, 60);
    }

    function closePanel() {
        if (!E.panel) return;
        S.open = false;
        E.panel.classList.remove('open');
        E.bubble.classList.remove('active');
        closePop();
        closeCard();
        updateBadge();
    }

    function toggle() {
        S.open ? closePanel() : openPanel();
    }

    let serverDisabled = false;

    function pageDisabled() {
        const list = (window.SITE_CONFIG || {}).disabledPages;
        return Array.isArray(list) && list.includes('communitychat');
    }

    function syncDisabled() {
        if (pageDisabled() || serverDisabled) { if (E.bubble) destroy(); }
        else if (!E.bubble) init();
    }

    function onServerConfig() {
        serverDisabled = false;
        syncDisabled();
    }

    function init() {
        if (E.bubble || serverDisabled || pageDisabled()) return;
        let settings = {};
        try { settings = JSON.parse(localStorage.getItem('phantom_settings') || '{}'); } catch { }
        const discord = (window.SITE_CONFIG || {}).discord || {};
        const enabled = settings.discordWidget !== undefined ? settings.discordWidget : (discord.widget !== undefined ? discord.widget : true);
        if (!enabled) return;
        build();
    }

    function destroy() {
        disconnect();
        clearInterval(S.resyncTimer);
        clearInterval(S.roomsTimer);
        clearTimeout(S.statusTimer);
        S.resyncTimer = S.roomsTimer = null;
        document.removeEventListener('keydown', onGlobalKey);
        document.removeEventListener('click', onDocClick);
        document.removeEventListener('visibilitychange', onVisibility);
        document.removeEventListener('selectionchange', onSelChange);
        [E.bubble, E.panel, E.style].forEach(n => n && n.remove());
        document.querySelectorAll('.pc-notif').forEach(n => n.remove());
        Object.keys(E).forEach(k => delete E[k]);
        S.open = false;
        S.connected = false;
        S.card = null;
        S.pop = null;
    }

    window.PhantomChatWidget = { init, destroy, toggle, open: openPanel, close: closePanel };

    window.addEventListener('phantom-server-config', onServerConfig);
    try { if (window.top && window.top !== window) window.top.addEventListener('phantom-server-config', onServerConfig); } catch { }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
