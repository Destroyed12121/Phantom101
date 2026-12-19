(function () {
    if (document.querySelector('.cmd-palette-backdrop')) return;

    const hasRoot = typeof window.PHANTOM_ROOT === 'string';
    let rootPrefix = hasRoot ? window.PHANTOM_ROOT : '';
    if (!hasRoot) try { rootPrefix = window.PhantomUtils?.detectRootPrefix('scripts/ui/controls.js') || ''; } catch (e) {}
    if (!rootPrefix && !hasRoot) {
        const script = document.currentScript || Array.from(document.querySelectorAll('script')).find(s => s.src.includes('controls.js'));
        if (script && script.src.includes('scripts/ui/controls.js')) {
            rootPrefix = script.src.split('scripts/ui/controls.js')[0];
        }
    }

    const TMDB_TRENDING_KEY = '2713804610e1e236b1cf44bfac3a7776';
    const TMDB_SEARCH_KEY = '5ec283626d03d420f8398e94fa1f9748';
    const HOME_PLACEHOLDER = 'Search games, movies, sites, pages\u2026';
    const USAGE_KEY = 'phantom_palette_usage';

    const USER_BASE = '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>';
    const SPEAKER = '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/>';
    const SHIELD = '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>';
    const BUBBLE = '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>';
    const PIN = '<line x1="12" x2="12" y1="17" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/>';

    const ICONS = {
        'search': '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
        'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
        'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
        'chevron-right': '<path d="m9 18 6-6-6-6"/>',
        'corner-down-left': '<polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/>',
        'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        'globe': '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
        'gamepad': '<line x1="6" x2="10" y1="12" y2="12"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="15" x2="15.01" y1="13" y2="13"/><line x1="18" x2="18.01" y1="11" y2="11"/><rect width="20" height="12" x="2" y="6" rx="2"/>',
        'file': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
        'zap': '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
        'film': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/>',
        'tv': '<rect width="20" height="15" x="2" y="7" rx="2"/><polyline points="17 2 12 7 7 2"/>',
        'palette': '<circle cx="13.5" cy="6.5" r="1" fill="currentColor"/><circle cx="17.5" cy="10.5" r="1" fill="currentColor"/><circle cx="8.5" cy="7.5" r="1" fill="currentColor"/><circle cx="6.5" cy="12.5" r="1" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
        'mask': '<path d="M2 12a5 5 0 0 0 5 5 8 8 0 0 1 5 2 8 8 0 0 1 5-2 5 5 0 0 0 5-5V7h-5a8 8 0 0 0-5 2 8 8 0 0 0-5-2H2Z"/><path d="M6 11c1.5 0 3 .5 3 2-2 0-3 0-3-2Z"/><path d="M18 11c-1.5 0-3 .5-3 2 2 0 3 0 3-2Z"/>',
        'puzzle': '<path d="M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 1.998c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z"/>',
        'music': '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
        'newspaper': '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/>',
        'history': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
        'shield': SHIELD,
        'shield-check': SHIELD + '<path d="m9 12 2 2 4-4"/>',
        'key': '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
        'megaphone': '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
        'user-plus': USER_BASE + '<line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
        'user-check': USER_BASE + '<polyline points="16 11 18 13 22 9"/>',
        'user-x': USER_BASE + '<line x1="17" x2="22" y1="8" y2="13"/><line x1="22" x2="17" y1="8" y2="13"/>',
        'users': USER_BASE + '<path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
        'user-circle': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>',
        'bell-off': '<path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="m2 2 20 20"/>',
        'eye': '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
        'eye-off': '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
        'messages-square': '<path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"/>',
        'message-square': BUBBLE,
        'message-square-x': BUBBLE + '<path d="m14.5 7.5-5 5"/><path d="m9.5 7.5 5 5"/>',
        'message-circle': '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
        'layout-dashboard': '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
        'bar-chart': '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
        'ban': '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
        'mail': '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
        'eraser': '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
        'volume-x': SPEAKER + '<line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>',
        'volume-2': SPEAKER + '<path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
        'image': '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
        'image-off': '<line x1="2" x2="22" y1="2" y2="22"/><path d="M10.41 10.41a2 2 0 1 1-2.83-2.83"/><line x1="13.5" x2="6" y1="13.5" y2="21"/><line x1="18" x2="21" y1="12" y2="15"/><path d="M3.59 3.59A1.99 1.99 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59"/><path d="M21 15V5a2 2 0 0 0-2-2H9"/>',
        'smile': '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" x2="9.01" y1="9" y2="9"/><line x1="15" x2="15.01" y1="9" y2="9"/>',
        'circle-x': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
        'hash': '<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>',
        'trash': '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
        'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
        'alert-triangle': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
        'alert-circle': '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
        'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
        'loader': '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
        'refresh': '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
        'pin': PIN,
        'pin-off': PIN + '<line x1="2" x2="22" y1="2" y2="22"/>',
        'siren': '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/>',
        'play': '<polygon points="6 3 20 12 6 21 6 3"/>',
        'cloud': '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
        'bot': '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
        'code': '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
        'scale': '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
        'settings': '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
        'sparkles': '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
        'activity': '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
        'trending-up': '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
        'keyboard': '<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>',
        'command': '<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>'
    };
    ICONS['gamepad-2'] = ICONS.gamepad;

    function svg(name, cls) {
        const body = ICONS[name] || ICONS.sparkles;
        return `<svg class="cmd-svg${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
    }

    const FA_GLYPH = {
        'fa-music': 'music', 'fa-film': 'film', 'fa-gamepad': 'gamepad', 'fa-robot': 'bot', 'fa-code': 'code',
        'fa-gear': 'settings', 'fa-globe': 'globe', 'fa-image': 'image', 'fa-newspaper': 'newspaper',
        'fa-clock-rotate-left': 'history', 'fa-play': 'play', 'fa-cloud': 'cloud', 'fa-magnifying-glass': 'search',
        'fa-gauge': 'layout-dashboard', 'fa-gauge-high': 'layout-dashboard', 'fa-scale-balanced': 'scale', 'fa-mask': 'mask',
        'fa-palette': 'palette', 'fa-puzzle-piece': 'puzzle', 'fa-envelope': 'mail', 'fa-tv': 'tv', 'fa-bolt': 'zap',
        'fa-file': 'file', 'fa-trash': 'trash', 'fa-thumbtack': 'pin', 'fa-cube': 'gamepad', 'fa-chess': 'gamepad'
    };

    function faviconFor(url) {
        try {
            const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname;
            return host && host.includes('.') ? `https://www.google.com/s2/favicons?domain=${host}&sz=64` : '';
        } catch (e) { return ''; }
    }

    const SITES = [
        { name: 'TikTok', url: 'https://www.tiktok.com', icon: 'fa-brands fa-tiktok', featured: true },
        { name: 'YouTube', url: 'https://www.youtube.com', icon: 'fa-brands fa-youtube', featured: true },
        { name: 'Twitch', url: 'https://www.twitch.tv', icon: 'fa-brands fa-twitch', featured: true },
        { name: 'Discord', url: 'https://discord.com', icon: 'fa-brands fa-discord', featured: true },
        { name: 'Spotify', url: 'https://spotify.com', icon: 'fa-brands fa-spotify', featured: true },
        { name: 'SoundCloud', url: 'https://soundcloud.com', icon: 'fa-brands fa-soundcloud', featured: true },
        { name: 'ChatGPT', url: 'https://chatgpt.com', icon: 'fa-solid fa-robot' },
        { name: 'Roblox', url: 'https://roblox.com', icon: 'fa-solid fa-cube' },
        { name: 'Chess.com', url: 'https://chess.com', icon: 'fa-chess' },
        { name: 'GitHub', url: 'https://github.com', icon: 'fa-brands fa-github' },
        { name: 'Instagram', url: 'https://instagram.com', icon: 'fa-brands fa-instagram' },
        { name: 'Google', url: 'https://www.google.com', icon: 'fa-brands fa-google' },
        { name: 'Reddit', url: 'https://www.reddit.com', icon: 'fa-brands fa-reddit' },
        { name: 'Netflix', url: 'https://www.netflix.com', icon: 'fa-solid fa-film' },
        { name: 'Wikipedia', url: 'https://www.wikipedia.org', icon: 'fa-brands fa-wikipedia-w' },
        { name: 'Pinterest', url: 'https://www.pinterest.com', icon: 'fa-brands fa-pinterest' },
        { name: 'X', url: 'https://x.com', icon: 'fa-brands fa-twitter' },
        { name: 'Facebook', url: 'https://www.facebook.com', icon: 'fa-brands fa-facebook' },
        { name: 'Snapchat', url: 'https://www.snapchat.com', icon: 'fa-brands fa-snapchat' },
        { name: 'Gmail', url: 'https://mail.google.com', icon: 'fa-solid fa-envelope' },
        { name: 'Google Drive', url: 'https://drive.google.com', icon: 'fa-brands fa-google-drive' },
        { name: 'Amazon', url: 'https://www.amazon.com', icon: 'fa-brands fa-amazon' },
        { name: 'Poki', url: 'https://poki.com', icon: 'fa-solid fa-gamepad' },
        { name: 'Coolmath Games', url: 'https://www.coolmathgames.com', icon: 'fa-solid fa-gamepad' }
    ];
    window.PhantomSites = SITES;

    const featuredGame = (name, file, cover) => ({
        name,
        url: `pages/player.html?type=game&title=${encodeURIComponent(name)}&url=https://cdn.jsdelivr.net/gh/Destroyed12121/html@main/${file}&img=https://cdn.jsdelivr.net/gh/Destroyed12121/covers@main/${cover}`,
        img: `https://cdn.jsdelivr.net/gh/Destroyed12121/covers@main/${cover}`,
        type: 'featured-game',
        score: 100
    });

    const FEATURED_GAMES = [
        featuredGame('OvO', '1-fde.html', '1.png'),
        featuredGame('Slope', '198.html', '198.png'),
        featuredGame('Basketball Stars', '272.html', '272.png'),
        featuredGame('Basket Bros', '285.html', '285.png'),
        featuredGame('Geometry Dash', '27-f.html', '27.png')
    ];

    const WIDGETS = [
        { name: 'Music Miniplayer', key: 'miniplayer', type: 'widget-item', glyph: 'music' },
        { name: 'News Ticker', key: 'news', type: 'widget-item', glyph: 'newspaper' },
        { name: 'Activity History', key: 'historyEnabled', type: 'widget-item', glyph: 'history' }
    ];

    const GROUP_ORDER = ['quick', 'admin-stat', 'admin-run', 'recent-activity', 'admin', 'admin-site', 'admin-users', 'admin-chat', 'admin-page', 'featured-game', 'site', 'customize', 'action', 'movie', 'tv', 'game', 'page', 'theme-item', 'cloak-item', 'widget-item', 'web'];
    const GROUP_LABELS = {
        'quick': 'Jump to',
        'admin-run': 'Admin',
        'admin-stat': 'Overview',
        'admin-site': 'Admin \u00b7 Site',
        'admin-users': 'Admin \u00b7 Users',
        'admin-chat': 'Admin \u00b7 Chat',
        'admin-page': 'Pages',
        'admin': 'Admin',
        'recent-activity': 'Recent',
        'site': 'Popular sites',
        'featured-game': 'Featured games',
        'movie': 'Trending movies',
        'tv': 'Trending TV',
        'game': 'Games',
        'page': 'Pages',
        'action': 'Actions',
        'customize': 'Customize',
        'web': 'Web',
        'theme-item': 'Themes',
        'cloak-item': 'Tab cloaks',
        'widget-item': 'Widgets'
    };
    const TYPE_GLYPH = {
        'site': 'globe', 'game': 'gamepad', 'featured-game': 'gamepad', 'page': 'file', 'quick': 'file',
        'action': 'zap', 'customize': 'sparkles', 'web': 'search', 'movie': 'film', 'tv': 'tv',
        'theme-item': 'palette', 'cloak-item': 'mask', 'widget-item': 'puzzle', 'recent-activity': 'history'
    };
    const TYPE_TONE = {
        'site': 'site', 'game': 'game', 'featured-game': 'game', 'page': 'page', 'quick': 'page',
        'action': 'action', 'customize': 'theme', 'web': 'site', 'movie': 'media', 'tv': 'media',
        'theme-item': 'theme', 'cloak-item': 'theme', 'widget-item': 'widget', 'recent-activity': 'game'
    };
    const MODE_META = {
        theme: { label: 'Theme', glyph: 'palette' },
        cloak: { label: 'Tab cloak', glyph: 'mask' },
        widget: { label: 'Widgets', glyph: 'puzzle' },
        'admin-login': { label: 'Admin', glyph: 'key' },
        'admin-menu': { label: 'Admin', glyph: 'shield' },
        'admin-stats': { label: 'Admin \u00b7 Stats', glyph: 'bar-chart' },
        'admin-pages-off': { label: 'Admin \u00b7 Disable page', glyph: 'eye-off' },
        'admin-pages-on': { label: 'Admin \u00b7 Enable page', glyph: 'eye' }
    };

    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${rootPrefix}styles/components/controls.css`;
    document.head.appendChild(link);

    const backdrop = document.createElement('div');
    backdrop.className = 'cmd-palette-backdrop';
    backdrop.style.display = 'none';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Command palette');
    backdrop.innerHTML = `
        <div class="cmd-palette">
            <div class="cmd-palette-head">
                <span class="cmd-palette-lead">${svg('search')}</span>
                <button type="button" class="cmd-palette-chip" hidden aria-label="Go back">${svg('arrow-left', 'cmd-chip-back')}<span class="cmd-chip-icon"></span><span class="cmd-chip-label"></span></button>
                <input type="text" class="cmd-palette-input" placeholder="${HOME_PLACEHOLDER}" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="cmd-palette-results" aria-autocomplete="list" autocomplete="off">
                <span class="cmd-palette-admin-badge" hidden></span>
                <button type="button" class="cmd-palette-esc" aria-label="Close">Esc</button>
            </div>
            <div class="cmd-palette-status" role="status" aria-live="polite" hidden></div>
            <div class="cmd-palette-results" id="cmd-palette-results" role="listbox" aria-label="Results"></div>
            <div class="cmd-palette-foot">
                <span class="cmd-foot-hint"><kbd>\u2191</kbd><kbd>\u2193</kbd> navigate</span>
                <span class="cmd-foot-hint"><kbd>\u21b5</kbd> <span class="cmd-foot-enter">open</span></span>
                <span class="cmd-foot-hint"><kbd>Esc</kbd> <span class="cmd-foot-esc">close</span></span>
                <span class="cmd-foot-brand">${svg('command')}<span>Ctrl Y</span></span>
            </div>
        </div>
    `;
    document.body.appendChild(backdrop);

    const panel = backdrop.querySelector('.cmd-palette');
    const input = backdrop.querySelector('.cmd-palette-input');
    const resultsContainer = backdrop.querySelector('.cmd-palette-results');
    const statusEl = backdrop.querySelector('.cmd-palette-status');
    const adminBadge = backdrop.querySelector('.cmd-palette-admin-badge');
    const leadEl = backdrop.querySelector('.cmd-palette-lead');
    const chipEl = backdrop.querySelector('.cmd-palette-chip');
    const escBtn = backdrop.querySelector('.cmd-palette-esc');
    const footEnter = backdrop.querySelector('.cmd-foot-enter');
    const footEsc = backdrop.querySelector('.cmd-foot-esc');

    let suggestions = [];
    let selectedIndex = 0;
    let mode = null;
    let parentMode = null;
    let previousSuggestions = [];
    let searchSeq = 0;
    let searchTimer = null;
    let closeTimer = null;
    let searchController = null;
    let trendingPromise = null;
    let lastQuery = '';
    let animateNext = false;

    const isOpen = () => backdrop.classList.contains('open');
    const getThemes = () => window.SITE_CONFIG?.themePresets || {};
    const getCloaks = () => window.SITE_CONFIG?.cloakPresets || [];
    const getDisabledPages = () => new Set(window.SITE_CONFIG?.disabledPages || []);

    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw === null ? fallback : JSON.parse(raw);
        } catch (e) { return fallback; }
    }

    function getSetting(key) {
        try { if (window.Settings) return window.Settings.get(key); } catch (e) {}
        const settings = readJSON('phantom_settings', {});
        return settings && typeof settings === 'object' ? settings[key] : undefined;
    }

    function setSetting(key, value) {
        if (window.Settings) { window.Settings.set(key, value); return; }
        const settings = readJSON('phantom_settings', {});
        settings[key] = value;
        try { localStorage.setItem('phantom_settings', JSON.stringify(settings)); } catch (e) {}
    }

    function notify(kind, title, body) {
        if (window.Notify && typeof window.Notify[kind] === 'function') window.Notify[kind](title, body);
    }

    function reloadTop() {
        try { if (window.top && window.top !== window) { window.top.location.reload(); return; } } catch (e) {}
        location.reload();
    }

    function navigate(targetUrl) {
        if (!targetUrl) return;
        try { window.parent?.showLoading?.(); } catch (e) {}
        if (window.self === window.top && document.getElementById('main-frame')) {
            document.getElementById('main-frame').src = targetUrl;
        } else {
            window.location.href = targetUrl;
        }
    }

    function resolveUrl(url) {
        if (!url) return '';
        if (/^(https?:)?\/\//i.test(url) || url.startsWith('data:')) return url;
        return rootPrefix + url.replace(/^\//, '');
    }

    function panicRedirect() {
        const url = getSetting('panicUrl') || window.SITE_CONFIG?.defaults?.panicUrl || 'https://classroom.google.com';
        notify('info', 'Panic', 'Redirecting...');
        setTimeout(() => {
            try { if (window.top) window.top.location.replace(url); else window.location.replace(url); }
            catch (e) { window.location.replace(url); }
        }, 400);
    }

    function panicKeys() {
        const mods = getSetting('panicModifiers') || window.SITE_CONFIG?.defaults?.panicModifiers || ['ctrl'];
        const key = String(getSetting('panicKey') || window.SITE_CONFIG?.defaults?.panicKey || 'x');
        const parts = (Array.isArray(mods) ? mods : ['ctrl']).map(m => String(m)).filter(m => /^[a-z]+$/i.test(m)).map(m => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
        if (/^[a-z0-9]$/i.test(key)) parts.push(key.toUpperCase());
        return parts.length ? parts : ['Ctrl', 'X'];
    }

    function fuzzyScore(query, text) {
        if (text === null || text === undefined) return -1;
        const q = String(query).toLowerCase();
        const t = String(text).toLowerCase();
        if (!q) return 0;
        if (t === q) return 1000;
        if (t.startsWith(q)) return 600 - Math.min(t.length, 200);
        const wordIdx = t.indexOf(' ' + q);
        if (wordIdx !== -1) return 450 - Math.min(t.length, 200);
        const idx = t.indexOf(q);
        if (idx !== -1) return 300 - Math.min(t.length, 200) - Math.min(idx, 50);
        let ti = 0;
        let first = -1;
        let last = -1;
        for (let i = 0; i < t.length && ti < q.length; i++) {
            if (t[i] === q[ti]) {
                if (ti === 0) first = i;
                last = i;
                ti++;
            }
        }
        if (ti !== q.length) return -1;
        return 150 - (last - first - q.length) - Math.min(t.length, 100);
    }

    function scoreQuery(query, text) {
        const q = String(query).toLowerCase().trim();
        if (!q) return 0;
        const direct = fuzzyScore(q, text);
        if (direct > 0) return direct;
        const tokens = q.split(/\s+/).filter(Boolean);
        if (tokens.length < 2) return -1;
        let total = 0;
        for (const token of tokens) {
            const score = fuzzyScore(token, text);
            if (score <= 0) return -1;
            total += score;
        }
        return Math.round(total / tokens.length);
    }

    function matchesAliases(query, aliases) {
        const q = String(query).toLowerCase().trim();
        if (!q) return true;
        return aliases.some(alias => alias === q || alias.includes(q) || q.includes(alias) || scoreQuery(q, alias) > 0);
    }

    function matchRanges(query, text) {
        const q = String(query || '').toLowerCase().trim();
        const t = String(text || '').toLowerCase();
        if (!q || !t) return [];
        const idx = t.indexOf(q);
        if (idx !== -1) return [[idx, idx + q.length]];
        const tokens = q.split(/\s+/).filter(Boolean);
        if (tokens.length > 1) {
            const ranges = tokens.map(tok => { const i = t.indexOf(tok); return i === -1 ? null : [i, i + tok.length]; });
            if (ranges.every(Boolean)) return mergeRanges(ranges);
        }
        const flatQ = q.replace(/\s+/g, '');
        const ranges = [];
        let qi = 0;
        for (let i = 0; i < t.length && qi < flatQ.length; i++) {
            if (t[i] === flatQ[qi]) { ranges.push([i, i + 1]); qi++; }
        }
        return qi === flatQ.length ? mergeRanges(ranges) : [];
    }

    function mergeRanges(ranges) {
        const sorted = ranges.slice().sort((a, b) => a[0] - b[0]);
        const out = [];
        sorted.forEach(r => {
            const prev = out[out.length - 1];
            if (prev && r[0] <= prev[1]) prev[1] = Math.max(prev[1], r[1]);
            else out.push([r[0], r[1]]);
        });
        return out;
    }

    function truncate(text, max) {
        if (!text) return null;
        const value = String(text);
        return value.length > max ? value.slice(0, max - 3) + '...' : value;
    }

    function readStoredList(keys) {
        for (const key of keys) {
            const data = readJSON(key, []);
            if (Array.isArray(data) && data.length) return data;
        }
        return [];
    }

    function usageId(item) {
        if (!item || !item.name) return '';
        const type = item.type === 'quick' ? 'page' : item.type;
        if (!type || /^(admin|theme-item|cloak-item|widget-item|web|customize)/.test(type)) return '';
        return `${type}|${item.name}`;
    }

    function readUsage() {
        const data = readJSON(USAGE_KEY, {});
        return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    }

    function recordUsage(item) {
        const id = usageId(item);
        if (!id) return;
        const usage = readUsage();
        usage[id] = { n: (usage[id]?.n || 0) + 1, t: Date.now() };
        const entries = Object.entries(usage).sort((a, b) => (b[1]?.t || 0) - (a[1]?.t || 0)).slice(0, 80);
        try { localStorage.setItem(USAGE_KEY, JSON.stringify(Object.fromEntries(entries))); } catch (e) {}
    }

    function usageBoost(usage, type, name) {
        const entry = usage[`${type}|${name}`];
        if (!entry) return 0;
        return Math.min(entry.n || 0, 10) * 6 + (Date.now() - (entry.t || 0) < 3 * 864e5 ? 20 : 0);
    }

    function getRecentActivity() {
        const now = Date.now();
        const games = readStoredList(['recent_games', 'phantom_recent_games']).slice(0, 3).map((game, i) => {
            const rawUrl = String(game?.url || game?.href || '');
            const title = String(game?.name || game?.title || '');
            if (!rawUrl || !title) return null;
            return {
                name: title,
                url: rawUrl.includes('player.html')
                    ? rawUrl
                    : `pages/player.html?type=game&title=${encodeURIComponent(title)}&url=${encodeURIComponent(rawUrl)}&img=${encodeURIComponent(game.img || '')}`,
                img: game.img || game.thumbnail || '',
                glyph: 'gamepad',
                tone: 'game',
                type: 'recent-activity',
                badge: 'Game',
                score: 200,
                timestamp: game.timestamp || (now - i * 1000)
            };
        }).filter(Boolean);

        const movies = readStoredList(['watch_history', 'continue_watching']).slice(0, 2).map((movie, i) => ({
            name: String(movie?.title || movie?.name || ''),
            url: String(movie?.url || 'pages/movies.html'),
            img: movie?.img || movie?.thumbnail || movie?.poster || '',
            glyph: 'film',
            tone: 'media',
            type: 'recent-activity',
            badge: 'Movie',
            score: 190,
            mediaData: movie?.mediaData || movie,
            timestamp: movie?.timestamp || (now - i * 1000)
        })).filter(item => item.name);

        const sites = readStoredList(['browsing_history']).slice(0, 2).map((site, i) => {
            const rawUrl = String(site?.url || site?.href || '');
            if (!rawUrl) return null;
            return {
                name: String(site?.title || rawUrl),
                url: rawUrl.startsWith('discover/')
                    ? rawUrl
                    : `discover/index.html#${encodeURIComponent(rawUrl.replace(/^https?:\/\//, ''))}`,
                img: site.icon || (rawUrl.startsWith('discover/') ? '' : faviconFor(rawUrl)),
                glyph: 'globe',
                tone: 'site',
                favicon: true,
                type: 'recent-activity',
                badge: 'Site',
                score: 180,
                timestamp: site.timestamp || (now - i * 1000)
            };
        }).filter(Boolean);

        return [...games, ...movies, ...sites].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    }

    async function getTrending() {
        if (trendingPromise) return trendingPromise;
        trendingPromise = (async () => {
            const cacheKey = 'phantom_trending_cache';
            const cached = readJSON(cacheKey, null);
            if (cached && Array.isArray(cached.items) && Date.now() - cached.timestamp < 3600000) return cached.items;
            try {
                const [mRes, tRes] = await Promise.all([
                    fetch(`https://api.themoviedb.org/3/trending/movie/day?api_key=${TMDB_TRENDING_KEY}`),
                    fetch(`https://api.themoviedb.org/3/trending/tv/day?api_key=${TMDB_TRENDING_KEY}`)
                ]);
                if (!mRes.ok || !tRes.ok) return [];
                const [mData, tData] = await Promise.all([mRes.json(), tRes.json()]);
                const mapItem = (m, type) => {
                    const title = type === 'movie' ? m.title : m.name;
                    if (!title || !m.id) return null;
                    const poster = m.poster_path ? `https://image.tmdb.org/t/p/w200${m.poster_path}` : '';
                    const fullPoster = m.poster_path ? `https://image.tmdb.org/t/p/w300${m.poster_path}` : '';
                    return {
                        name: title,
                        url: `pages/player.html?type=${type}&id=${m.id}&title=${encodeURIComponent(title)}${fullPoster ? `&img=${encodeURIComponent(fullPoster)}` : ''}`,
                        img: poster,
                        description: truncate(m.overview, 80),
                        mediaData: { id: m.id, title, overview: m.overview, media_type: type },
                        type,
                        score: 90
                    };
                };
                const items = [
                    ...(mData.results || []).slice(0, 8).map(m => mapItem(m, 'movie')),
                    ...(tData.results || []).slice(0, 2).map(s => mapItem(s, 'tv'))
                ].filter(Boolean);
                try { localStorage.setItem(cacheKey, JSON.stringify({ items, timestamp: Date.now() })); } catch (e) {}
                return items;
            } catch (e) { return []; }
        })();
        trendingPromise.then(items => { if (!items.length) trendingPromise = null; });
        return trendingPromise;
    }

    async function externalSearch(query, signal) {
        const q = String(query || '').trim();
        if (q.length < 3) return [];
        try {
            const res = await fetch(`https://api.themoviedb.org/3/search/multi?api_key=${TMDB_SEARCH_KEY}&query=${encodeURIComponent(q)}`, { signal });
            if (!res.ok) return [];
            const data = await res.json();
            if (!Array.isArray(data.results)) return [];
            return data.results
                .filter(m => (m.media_type === 'movie' || m.media_type === 'tv') && (m.title || m.name) && m.id)
                .slice(0, 3)
                .map((m, i) => {
                    const title = m.title || m.name;
                    const type = m.media_type === 'tv' ? 'tv' : 'movie';
                    return {
                        name: title,
                        id: m.id,
                        description: truncate(m.overview, 80),
                        type,
                        img: m.poster_path ? `https://image.tmdb.org/t/p/w92${m.poster_path}` : null,
                        url: `pages/player.html?type=${type}&id=${m.id}&title=${encodeURIComponent(title)}`,
                        mediaData: { id: m.id, title, overview: m.overview, media_type: m.media_type },
                        score: 140 - i * 5 + Math.max(scoreQuery(q, title), 0) / 10
                    };
                });
        } catch (e) { return []; }
    }

    const ADMIN_KEY = 'phantom_admin_session';
    const ADMIN_XT_URL = 'https://xternal.leelive2021.workers.dev/admin';
    const ADMIN_CHAT_URL = 'https://chat.leelive2021.workers.dev/admin';
    const ADMIN_REVALIDATE_MS = 10 * 60 * 1000;
    const ADMIN_PAGE_KEYS = ['music', 'movies', 'games', 'watch', 'cloud', 'search', 'chat', 'code', 'dashboard', 'legal', 'settings', 'communitychat'];
    const ADMIN_PAGE_LABELS = { communitychat: 'Community chat', chat: 'Phantom AI', code: 'Code editor' };
    const NO_ACCESS = "You don't have access to that";

    let adminCmd = null;
    let adminConfirm = null;
    let adminBusy = false;
    let adminValidating = null;
    let statusTimer = null;

    function getAdmin() {
        try {
            const s = JSON.parse(sessionStorage.getItem(ADMIN_KEY) || 'null');
            return s && typeof s.pass === 'string' && s.pass ? s : null;
        } catch (e) { return null; }
    }

    function isTopRole() {
        return getAdmin()?.role === 'owner';
    }

    function safeError(message) {
        const text = String(message || 'Something went wrong');
        return !isTopRole() && /owner/i.test(text) ? NO_ACCESS : text;
    }

    function saveAdmin(pass, who) {
        const session = { pass, role: who.role === 'owner' ? 'owner' : 'admin', perms: who.perms || {}, actionPerms: who.actionPerms || {}, chatActionPerms: who.chatActionPerms || {}, ts: Date.now() };
        try { sessionStorage.setItem(ADMIN_KEY, JSON.stringify(session)); } catch (e) {}
        updateAdminBadge();
        announceAdmin();
        return session;
    }

    function clearAdmin() {
        try { sessionStorage.removeItem(ADMIN_KEY); } catch (e) {}
        updateAdminBadge();
        announceAdmin();
    }

    function announceAdmin() {
        const targets = [window];
        try { if (window.top && window.top !== window) targets.push(window.top); } catch (e) {}
        targets.forEach(w => { try { w.dispatchEvent(new w.CustomEvent('phantom-admin-changed')); } catch (e) {} });
    }

    function updateAdminBadge() {
        const s = getAdmin();
        adminBadge.hidden = !s;
        adminBadge.replaceChildren();
        if (s) {
            adminBadge.insertAdjacentHTML('afterbegin', svg('shield-check'));
            adminBadge.append(s.role === 'owner' ? 'OWNER' : 'ADMIN');
        }
        adminBadge.classList.toggle('is-top', !!s && s.role === 'owner');
    }

    const STATUS_GLYPH = { ok: 'check-circle', error: 'alert-circle', warn: 'alert-triangle', pending: 'loader' };

    function setStatus(kind, text) {
        clearTimeout(statusTimer);
        if (!text) { statusEl.hidden = true; statusEl.replaceChildren(); statusEl.className = 'cmd-palette-status'; return; }
        const shown = kind === 'error' ? safeError(text) : String(text);
        statusEl.hidden = false;
        statusEl.className = `cmd-palette-status ${kind}`;
        statusEl.innerHTML = svg(STATUS_GLYPH[kind] || 'sparkles', kind === 'pending' ? 'cmd-spin' : '');
        const span = document.createElement('span');
        span.textContent = shown;
        statusEl.appendChild(span);
        if (kind !== 'pending' && kind !== 'warn') statusTimer = setTimeout(() => setStatus(), 7000);
    }

    function permOk(perms, req) {
        if (req && typeof req === 'object' && Array.isArray(req.any)) return req.any.some(r => permOk(perms, r));
        const [group, key] = String(req).split('.');
        return !!(perms && perms[group] && perms[group][key] !== false);
    }

    function adminCan(kind, action) {
        const s = getAdmin();
        if (!s) return false;
        if (s.role === 'owner' || !action) return true;
        const map = kind === 'chat' ? s.chatActionPerms : s.actionPerms;
        const reqs = map && map[action];
        if (!Array.isArray(reqs)) return true;
        return reqs.every(r => permOk(s.perms, r));
    }

    async function adminRequest(kind, payload, passOverride) {
        const pass = passOverride || getAdmin()?.pass;
        if (!pass) throw new Error('Sign in first');
        let res;
        try {
            res = await fetch(kind === 'chat' ? ADMIN_CHAT_URL : ADMIN_XT_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pass, ...payload })
            });
        } catch (e) { throw new Error('Network error'); }
        let data = {};
        try { data = JSON.parse(await res.text()) || {}; } catch (e) {}
        if (res.status === 401) {
            if (!passOverride) clearAdmin();
            const err = new Error(passOverride ? 'Wrong password' : 'Session expired. Sign in again');
            err.status = 401;
            throw err;
        }
        if (res.status === 403) throw new Error(NO_ACCESS);
        if (!res.ok || data.error) throw new Error(safeError(data.error || `Error ${res.status}`));
        return data;
    }

    async function adminStatsRequest() {
        const pass = getAdmin()?.pass;
        if (!pass) throw new Error('Sign in first');
        let res;
        try { res = await fetch(`${ADMIN_XT_URL}?pass=${encodeURIComponent(pass)}`); }
        catch (e) { throw new Error('Network error'); }
        if (res.status === 401) { clearAdmin(); throw new Error('Session expired. Sign in again'); }
        if (res.status === 403) throw new Error(NO_ACCESS);
        if (!res.ok) throw new Error(`Error ${res.status}`);
        return res.json();
    }

    async function adminSignIn(pass) {
        if (!pass) { setStatus('error', 'Enter your password'); return; }
        if (adminBusy) return;
        adminBusy = true;
        setStatus('pending', 'Signing in...');
        try {
            const who = await adminRequest('xt', { action: 'whoami' }, pass);
            const s = saveAdmin(pass, who);
            input.value = '';
            parentMode = null;
            previousSuggestions = [];
            exitMode();
            setStatus('ok', `Signed in as ${s.role}`);
        } catch (e) {
            setStatus('error', e.message);
            input.select();
        } finally { adminBusy = false; }
    }

    function revalidateAdmin() {
        const s = getAdmin();
        if (!s || adminValidating || Date.now() - (s.ts || 0) < ADMIN_REVALIDATE_MS) return;
        adminValidating = adminRequest('xt', { action: 'whoami' })
            .then(who => { saveAdmin(s.pass, who); })
            .catch(() => {})
            .finally(() => {
                adminValidating = null;
                if (isOpen() && !mode && !input.value.trim()) updateSearch('');
            });
    }

    function pageLabel(key) {
        const page = (window.SITE_CONFIG?.pages || []).find(p => p.key === key);
        return ADMIN_PAGE_LABELS[key] || page?.name || key.charAt(0).toUpperCase() + key.slice(1);
    }

    function broadcastConfig(patch) {
        const targets = [window];
        try { if (window.top && window.top !== window) targets.push(window.top); } catch (e) {}
        targets.forEach(w => {
            try {
                if (w.SITE_CONFIG) Object.assign(w.SITE_CONFIG, patch);
                w.dispatchEvent(new w.CustomEvent('phantom-server-config', { detail: patch }));
            } catch (e) {}
        });
    }

    async function setPageDisabled(key, disabled) {
        const current = [...getDisabledPages()];
        const next = disabled ? [...new Set([...current, key])] : current.filter(k => k !== key);
        const data = await adminRequest('xt', { action: 'set_disabled_pages', value: next });
        broadcastConfig({ disabledPages: next });
        return data.message || `${pageLabel(key)} ${disabled ? 'disabled' : 'enabled'}`;
    }

    function parseUid(value) {
        const m = String(value || '').trim().match(/^#?(\d+)$/);
        if (!m) throw new Error('Enter a user ID like #12');
        return m[1];
    }

    function parseUidMessage(value) {
        const m = String(value || '').trim().match(/^#?(\d+)\s+([\s\S]+)$/);
        if (!m) throw new Error('Format: #id message');
        return { uid: m[1], message: m[2].trim() };
    }

    function requireText(value, label) {
        const v = String(value || '').trim();
        if (!v) throw new Error(`${label} is required`);
        return v;
    }

    function cleanRoomName(value) {
        const v = String(value || '').trim().replace(/^#/, '').replace(/[:\s]+/g, '-').replace(/[^\w-]/g, '').slice(0, 10);
        if (!v || v.toLowerCase() === 'global') throw new Error('Room names use letters, numbers, - and _');
        return v;
    }

    const ADMIN_COMMANDS = [
        { id: 'announce', name: 'Announce to everyone', type: 'admin-site', glyph: 'megaphone', kind: 'xt', act: 'set_announcement', aliases: ['announcement', 'broadcast', 'notice'], hint: 'Announcement message', home: true,
            run: async v => (await adminRequest('xt', { action: 'set_announcement', value: requireText(v, 'Message') })).message || 'Announcement sent' },
        { id: 'announce-new', name: 'Announce to new users only', type: 'admin-site', glyph: 'user-plus', kind: 'xt', act: 'announce_new_only', aliases: ['announce new', 'new users'], hint: 'Message for first-time visitors',
            run: async v => (await adminRequest('xt', { action: 'announce_new_only', value: requireText(v, 'Message') })).message || 'Saved for new users' },
        { id: 'announce-cancel', name: 'Cancel announcement', type: 'admin-site', glyph: 'bell-off', kind: 'xt', act: 'cancel_announcement', aliases: ['remove announcement', 'clear announcement'],
            run: async () => { await adminRequest('xt', { action: 'cancel_announcement' }); return 'Announcements canceled'; } },
        { id: 'page-off', name: 'Disable page...', type: 'admin-site', glyph: 'eye-off', kind: 'xt', act: 'set_disabled_pages', aliases: ['hide page', 'turn off page'], sub: 'admin-pages-off' },
        { id: 'page-on', name: 'Enable page...', type: 'admin-site', glyph: 'eye', kind: 'xt', act: 'set_disabled_pages', aliases: ['show page', 'turn on page'], sub: 'admin-pages-on' },
        { id: 'toggle-community', name: 'Toggle community chat', type: 'admin-site', glyph: 'messages-square', kind: 'xt', act: 'set_disabled_pages', aliases: ['community chat', 'disable chat', 'enable chat', 'chat widget'],
            describe: () => getDisabledPages().has('communitychat') ? 'Currently off' : 'Currently on',
            run: async () => setPageDisabled('communitychat', !getDisabledPages().has('communitychat')) },
        { id: 'dashboard', name: 'Open dashboard', type: 'admin-site', glyph: 'layout-dashboard', aliases: ['dashboard', 'admin panel'], url: 'pages/dashboard.html', home: true },
        { id: 'stats', name: 'Show stats', type: 'admin-users', glyph: 'bar-chart', aliases: ['stats', 'online', 'active users', 'users online', 'count'], sub: 'admin-stats', home: true },
        { id: 'refresh-counter', name: 'Refresh counter', type: 'admin-users', glyph: 'refresh', kind: 'xt', act: 'refresh_counter', aliases: ['counter', 'refresh', 'recount', 'user counter', 'visit counter'],
            run: async () => { const data = await adminRequest('xt', { action: 'refresh_counter', value: '' }); return data.message || 'Counter refreshed'; } },
        { id: 'reset-cache', name: 'Reset all cache', type: 'admin-site', glyph: 'refresh', danger: true, confirm: true, kind: 'xt', act: 'reset_cache', aliases: ['clear cache', 'purge cache', 'reset cache', 'cache', 'force update'],
            describe: () => 'Everyone reloads with fresh files on their next page',
            run: async () => { const data = await adminRequest('xt', { action: 'reset_cache', value: '' }); return data.message || 'Cache reset for everyone'; } },
        { id: 'ban', name: 'Ban user #id', type: 'admin-users', glyph: 'ban', danger: true, kind: 'xt', act: 'ban_user', aliases: ['ban', 'block user'], hint: '#id',
            run: async v => { const uid = parseUid(v); await adminRequest('xt', { action: 'ban_user', value: uid }); return `Banned #${uid}`; } },
        { id: 'unban', name: 'Unban user #id', type: 'admin-users', glyph: 'user-check', kind: 'xt', act: 'unban_user', aliases: ['unban'], hint: '#id',
            run: async v => { const uid = parseUid(v); await adminRequest('xt', { action: 'unban_user', value: uid }); return `Unbanned #${uid}`; } },
        { id: 'message-user', name: 'Message user #id', type: 'admin-users', glyph: 'mail', kind: 'xt', act: 'set_user_announcement', aliases: ['dm user', 'message', 'notify user'], hint: '#id message',
            run: async v => { const { uid, message } = parseUidMessage(v); await adminRequest('xt', { action: 'set_user_announcement', users: [uid], value: { message } }); return `Message queued for #${uid}`; } },
        { id: 'delete-user', name: 'Delete user #id', type: 'admin-users', glyph: 'user-x', kind: 'xt', act: 'delete_user', aliases: ['remove user'], hint: '#id', confirm: true,
            run: async v => { const uid = parseUid(v); await adminRequest('xt', { action: 'delete_user', value: uid }); return `Deleted #${uid}`; } },
        { id: 'chat-say', name: 'Say as admin in #global', type: 'admin-chat', glyph: 'message-circle', kind: 'chat', act: 'admin_send', aliases: ['say', 'admin message', 'chat send'], hint: 'Message to post in #global (start with [TAG] for a custom tag)', home: true,
            run: async v => {
                const m = String(v || '').trim().match(/^\[([^\]]{1,12})\]\s*([\s\S]+)$/);
                const tag = m ? m[1].replace(/[^\w \-.!+]/g, '').trim() : '';
                await adminRequest('chat', { action: 'admin_send', name: 'Admin', message: requireText(m ? m[2] : v, 'Message'), roomId: '', tag });
                return tag ? `Posted to #global as ${tag}` : 'Posted to #global';
            } },
        { id: 'chat-clear', name: 'Clear chat (global)', type: 'admin-chat', glyph: 'eraser', kind: 'chat', act: 'clear_all', aliases: ['clear chat', 'wipe chat'], confirm: true,
            run: async () => { await adminRequest('chat', { action: 'clear_all', roomId: '' }); return 'Global chat cleared'; } },
        { id: 'chat-delete-last', name: 'Delete last chat message', type: 'admin-chat', glyph: 'message-square-x', kind: 'chat', act: 'delete_message', aliases: ['delete message', 'remove message'], prepare: prepareDeleteLast },
        { id: 'chat-mute', name: 'Chat mute #id', type: 'admin-chat', glyph: 'volume-x', kind: 'chat', act: 'mute_uid', aliases: ['mute'], hint: '#id',
            run: async v => { const uid = parseUid(v); await adminRequest('chat', { action: 'mute_uid', uid }); return `Muted #${uid} in chat`; } },
        { id: 'chat-unmute', name: 'Chat unmute #id', type: 'admin-chat', glyph: 'volume-2', kind: 'chat', act: 'unmute_uid', aliases: ['unmute'], hint: '#id',
            run: async v => { const uid = parseUid(v); await adminRequest('chat', { action: 'unmute_uid', uid }); return `Unmuted #${uid}`; } },
        { id: 'chat-avatars-on', name: 'Chat avatars on', type: 'admin-chat', glyph: 'user-circle', kind: 'chat', act: 'update_config', aliases: ['avatars', 'enable avatars'],
            run: async () => { await adminRequest('chat', { action: 'update_config', config: { avatarsEnabled: true } }); return 'Chat avatars enabled'; } },
        { id: 'chat-avatars-off', name: 'Chat avatars off', type: 'admin-chat', glyph: 'image-off', kind: 'chat', act: 'update_config', aliases: ['avatars', 'disable avatars'],
            run: async () => { await adminRequest('chat', { action: 'update_config', config: { avatarsEnabled: false } }); return 'Chat avatars disabled'; } },
        { id: 'chat-welcome', name: 'Set welcome message', type: 'admin-chat', glyph: 'smile', kind: 'chat', act: 'set_welcome', aliases: ['welcome', 'greeting'], hint: 'Welcome message shown to chatters',
            run: async v => { await adminRequest('chat', { action: 'set_welcome', message: requireText(v, 'Message') }); return 'Welcome message set'; } },
        { id: 'chat-welcome-clear', name: 'Clear welcome message', type: 'admin-chat', glyph: 'circle-x', kind: 'chat', act: 'set_welcome', aliases: ['remove welcome'],
            run: async () => { await adminRequest('chat', { action: 'set_welcome', message: '' }); return 'Welcome message cleared'; } },
        { id: 'chat-room-add', name: 'Add main room', type: 'admin-chat', glyph: 'hash', kind: 'chat', act: 'create_room', aliases: ['create room', 'new room', 'room'], hint: 'Room name (letters, numbers, - _ \u00b7 max 10)',
            run: async v => { const data = await adminRequest('chat', { action: 'create_room', name: cleanRoomName(v) }); return `Room #${data.name || cleanRoomName(v)} added`; } },
        { id: 'chat-room-delete', name: 'Delete room', type: 'admin-chat', glyph: 'trash', kind: 'chat', act: 'delete_room', aliases: ['remove room', 'room'], hint: 'Room name', confirm: true,
            run: async v => { const name = String(v || '').trim().replace(/^#/, ''); await adminRequest('chat', { action: 'delete_room', name: requireText(name, 'Room name') }); return `Room #${name} deleted`; } },
        { id: 'signout', name: 'Admin: Sign out', type: 'admin-site', glyph: 'log-out', aliases: ['logout', 'log out', 'sign out'], home: true,
            run: async () => { clearAdmin(); return 'Signed out'; } }
    ];

    async function prepareDeleteLast() {
        const data = await adminRequest('chat', { action: 'get_config', roomId: '' });
        const msgs = Array.isArray(data.recentMessages) ? data.recentMessages : [];
        const last = msgs.reduce((a, m) => (!a || (m.ts || 0) >= (a.ts || 0)) ? m : a, null);
        if (!last) throw new Error('No messages in #global');
        return {
            id: 'chat-delete-last-run',
            name: `Delete: ${last.name || 'anon'}: ${truncate(last.message, 60) || ''}`,
            glyph: 'message-square-x',
            confirm: true,
            run: async () => { await adminRequest('chat', { action: 'delete_message', messageId: last.id, roomId: '' }); return 'Message deleted'; }
        };
    }

    function adminCommandItem(cmd, type, score) {
        const needsArg = !!cmd.hint;
        return {
            name: cmd.name,
            description: cmd.describe ? cmd.describe() : (needsArg ? cmd.hint : ''),
            glyph: cmd.glyph,
            tone: cmd.confirm || cmd.danger ? 'danger' : 'admin',
            type,
            score,
            badge: cmd.confirm ? 'Confirm' : '',
            badgeTone: cmd.confirm ? 'danger' : '',
            url: cmd.url,
            submenu: !!(cmd.sub || cmd.hint || cmd.confirm || cmd.prepare),
            preventClose: !cmd.url,
            action: cmd.url ? null : () => startAdminCommand(cmd)
        };
    }

    function visibleAdminCommands() {
        return ADMIN_COMMANDS.filter(cmd => adminCan(cmd.kind, cmd.act));
    }

    function adminMenuItem(session, type, score) {
        return { name: 'Admin commands', description: `Signed in as ${session.role}`, glyph: 'shield', tone: 'admin', type, score, submenu: true, preventClose: true, action: () => enterMode('admin-menu') };
    }

    function adminItems(query) {
        if (mode) return [];
        const q = String(query || '').toLowerCase().trim();
        const session = getAdmin();
        if (!session) {
            if (q.length >= 2 && ['admin', 'dashboard', 'login', 'log in', 'mod', 'moderator', 'sign in'].some(a => a.startsWith(q) || q.startsWith(a))) {
                return [{ name: 'Admin', description: 'Sign in', glyph: 'key', tone: 'admin', type: 'admin', score: 800, submenu: true, preventClose: true, action: () => enterMode('admin-login') }];
            }
            return [];
        }
        if (!q) {
            return [
                adminMenuItem(session, 'admin', 100),
                ...visibleAdminCommands().filter(c => c.home).map(c => adminCommandItem(c, 'admin', 90))
            ];
        }
        const items = [];
        if (matchesAliases(q, ['admin', 'admin commands', 'mod'])) items.push(adminMenuItem(session, 'admin-site', 900));
        visibleAdminCommands().forEach(cmd => {
            const score = Math.max(scoreQuery(q, cmd.name), ...cmd.aliases.map(a => scoreQuery(q, a)));
            if (score > 0) items.push(adminCommandItem(cmd, cmd.type, score + 60));
        });
        return items;
    }

    async function startAdminCommand(cmd) {
        if (cmd.sub) { enterMode(cmd.sub); return; }
        if (cmd.prepare) {
            if (adminBusy) return;
            adminBusy = true;
            setStatus('pending', 'Loading...');
            try {
                const next = await cmd.prepare();
                setStatus();
                adminCmd = next;
                adminConfirm = null;
                enterMode('admin-arg');
            } catch (e) { setStatus('error', e.message); }
            finally { adminBusy = false; }
            return;
        }
        if (cmd.hint || cmd.confirm) {
            adminCmd = cmd;
            adminConfirm = null;
            enterMode('admin-arg');
            return;
        }
        await runAdminCommand(cmd, '');
    }

    async function runAdminCommand(cmd, value) {
        if (adminBusy) return;
        adminBusy = true;
        setStatus('pending', `${cmd.name}...`);
        try {
            const msg = await cmd.run(value);
            setStatus('ok', msg || 'Done');
            adminCmd = null;
            adminConfirm = null;
            if (mode === 'admin-arg') exitMode();
            else if (!mode) updateSearch(input.value);
            else renderResults(buildModeItems(mode, input.value.trim()));
        } catch (e) {
            setStatus('error', e.message);
            if (!getAdmin()) {
                parentMode = null;
                previousSuggestions = [];
                if (!exitMode()) updateSearch('');
            }
        } finally { adminBusy = false; }
    }

    function submitAdminArg() {
        const cmd = adminCmd;
        if (!cmd) return;
        const value = input.value.trim();
        if (cmd.hint && !value) { setStatus('error', `Type: ${cmd.hint}`); return; }
        if (cmd.confirm && adminConfirm !== value) {
            adminConfirm = value;
            setStatus('warn', 'Press Enter again to confirm');
            renderResults(buildModeItems('admin-arg', value));
            return;
        }
        runAdminCommand(cmd, value);
    }

    let statsCache = null;

    function kpi(label, value, glyph, tone, wide) {
        return { name: label, kpi: true, value: String(value), glyph, tone, wide: !!wide, type: 'admin-stat' };
    }

    async function loadAdminStats() {
        statsCache = null;
        if (mode === 'admin-stats') renderResults(buildModeItems('admin-stats', ''));
        setStatus('pending', 'Loading stats...');
        const [site, chat] = await Promise.allSettled([adminStatsRequest(), adminRequest('chat', { action: 'get_config', roomId: '' })]);
        if (mode !== 'admin-stats') return;
        const rows = [];
        if (site.status === 'fulfilled') {
            const d = site.value || {};
            rows.push(kpi('Online now', d.totalOnline ?? 0, 'activity', 'ok'));
            rows.push(kpi('Known users', (d.allUsers || []).length, 'users', 'page'));
            rows.push(kpi('Banned', (d.bannedUsers || []).length, 'ban', 'danger'));
            rows.push(kpi('Peak', d.peak ?? 0, 'trending-up', 'action'));
        } else rows.push(kpi('Site stats', safeError(site.reason?.message || 'unavailable'), 'alert-triangle', 'danger', true));
        if (chat.status === 'fulfilled') {
            const s = chat.value?.stats || {};
            rows.push(kpi('Chat online', s.online ?? 0, 'message-circle', 'widget'));
            rows.push(kpi('#global messages', s.totalMessages ?? 0, 'message-square', 'theme'));
        } else rows.push(kpi('Chat stats', safeError(chat.reason?.message || 'unavailable'), 'alert-triangle', 'danger', true));
        if (site.status === 'fulfilled' && site.value?.announcement) rows.push(kpi('Live announcement', site.value.announcement, 'megaphone', 'admin', true));
        statsCache = rows;
        statsCache.push({ name: 'Refresh stats', glyph: 'refresh', tone: 'admin', type: 'admin-run', preventClose: true, action: loadAdminStats });
        setStatus('ok', 'Stats updated');
        renderResults(buildModeItems('admin-stats', input.value.trim()));
    }

    function buildAdminModeItems(nextMode, query) {
        if (nextMode === 'admin-login') {
            return [{ name: 'Sign in', description: 'Press Enter', glyph: 'key', tone: 'admin', type: 'admin-run', preventClose: true, action: () => adminSignIn(input.value) }];
        }
        if (nextMode === 'admin-arg') {
            const cmd = adminCmd;
            if (!cmd) return [];
            const confirming = cmd.confirm && adminConfirm !== null && adminConfirm === query;
            return [{
                name: cmd.name.replace(/^Admin:\s*/, ''),
                argValue: query,
                prompt: true,
                confirming,
                description: confirming
                    ? 'Press Enter again to confirm'
                    : (cmd.hint ? `Type ${cmd.hint}, then press Enter` : (cmd.confirm ? 'This can\u2019t be undone. Press Enter to continue' : 'Press Enter to continue')),
                glyph: confirming ? 'alert-triangle' : cmd.glyph,
                tone: confirming || cmd.confirm || cmd.danger ? 'danger' : 'admin',
                type: 'admin-run',
                runLabel: confirming ? 'Confirm' : 'Run',
                preventClose: true,
                action: submitAdminArg
            }];
        }
        if (nextMode === 'admin-stats') {
            return statsCache || ['Online now', 'Known users', 'Banned', 'Peak', 'Chat online', '#global messages'].map(label => ({ ...kpi(label, '', 'loader', 'admin'), loading: true }));
        }
        if (nextMode === 'admin-pages-off' || nextMode === 'admin-pages-on') {
            const disabled = getDisabledPages();
            const wantOff = nextMode === 'admin-pages-off';
            const registry = window.SITE_CONFIG?.pages || [];
            return ADMIN_PAGE_KEYS.filter(k => disabled.has(k) !== wantOff).map(key => ({
                name: pageLabel(key),
                description: key,
                glyph: registry.find(p => p.key === key)?.icon || (key === 'communitychat' ? 'messages-square' : 'file'),
                tone: wantOff ? 'admin' : 'ok',
                type: 'admin-page',
                badge: disabled.has(key) ? 'Off' : 'On',
                badgeTone: disabled.has(key) ? 'off' : 'on',
                pageKey: key,
                preventClose: true,
                action: () => runAdminCommand({ name: `${wantOff ? 'Disable' : 'Enable'} ${pageLabel(key)}`, run: () => setPageDisabled(key, wantOff) }, '')
            }));
        }
        if (nextMode === 'admin-menu') {
            const q = String(query || '').toLowerCase().trim();
            return visibleAdminCommands()
                .filter(cmd => !q || scoreQuery(q, cmd.name) > 0 || cmd.aliases.some(a => scoreQuery(q, a) > 0))
                .map(cmd => adminCommandItem(cmd, cmd.type, 0));
        }
        return null;
    }

    function getPages() {
        const disabledPages = getDisabledPages();
        const registry = window.SITE_CONFIG?.pages || [];
        if (registry.length) {
            return registry.filter(p => !disabledPages.has(p.key) && p.key !== 'dashboard').map(p => ({ name: p.name, url: p.link, glyph: p.icon, icon: p.faIcon || '', pageKey: p.key, topbar: !!p.topbar }));
        }
        return [
            { name: 'Games', url: 'pages/games.html', glyph: 'gamepad', pageKey: 'games', topbar: true },
            { name: 'Movies & TV', url: 'pages/movies.html', glyph: 'film', pageKey: 'movies', topbar: true },
            { name: 'Phantom AI', url: 'pages/chat.html', glyph: 'bot', pageKey: 'chat', topbar: true },
            { name: 'Code Editor', url: 'pages/tools/code.html', glyph: 'code', pageKey: 'code' },
            { name: 'Music', url: 'pages/music.html', glyph: 'music', pageKey: 'music', topbar: true },
            { name: 'Settings', url: 'pages/settings.html', glyph: 'settings', pageKey: 'settings', topbar: true },
            { name: 'Legal', url: 'pages/info/legal.html', glyph: 'scale', pageKey: 'legal' }
        ].filter(p => ![...disabledPages].some(k => p.url.includes(k)));
    }

    function quickTiles() {
        const pins = readJSON('phantom_topbar_pins', []);
        const pinned = Array.isArray(pins) ? pins : [];
        const usage = readUsage();
        const ranked = getPages().map((page, i) => {
            const isPinned = pinned.includes(page.pageKey);
            const used = usageBoost(usage, 'page', page.name);
            const rank = (isPinned ? 1000 : 0) + used * 4 + (page.topbar ? 40 : 0) - i - (page.pageKey === 'legal' ? 200 : 0);
            return { ...page, pinned: isPinned, rank };
        }).sort((a, b) => b.rank - a.rank).slice(0, 6);
        return ranked.map(page => ({ ...page, type: 'quick', grid: 'tiles', score: 300 }));
    }

    function buildHomeItems() {
        return [
            ...quickTiles(),
            ...getRecentActivity(),
            ...adminItems(''),
            ...FEATURED_GAMES.map(g => ({ ...g, grid: 'covers' })),
            ...SITES.filter(s => s.featured).map(s => ({ ...s, type: 'site', score: 100 })),
            ...modeActionItems('')
        ];
    }

    function buildLocalItems(query) {
        const q = String(query).toLowerCase().trim();
        const items = [];
        const registry = window.SITE_CONFIG?.pages || [];
        const disabledPages = getDisabledPages();
        const usage = readUsage();

        SITES.forEach(site => {
            const score = Math.max(scoreQuery(q, site.name), scoreQuery(q, site.url.replace(/^https?:\/\//, '').replace(/^www\./, '')));
            if (score > 0) items.push({ ...site, type: 'site', score: score + usageBoost(usage, 'site', site.name) });
        });

        getPages().forEach(page => {
            const score = scoreQuery(q, page.name);
            if (score > 0) items.push({ ...page, type: 'page', score: score + usageBoost(usage, 'page', page.name) });
        });

        FEATURED_GAMES.forEach(game => {
            const score = scoreQuery(q, game.name);
            if (score > 0) items.push({ ...game, score: score + usageBoost(usage, 'featured-game', game.name) });
        });

        (window.SITE_CONFIG?.backgroundPresets || []).forEach(bg => {
            const score = scoreQuery(q, bg.name);
            if (score > 0) {
                items.push({
                    name: bg.name,
                    description: 'Set as background',
                    glyph: 'image',
                    tone: 'theme',
                    type: 'action',
                    score,
                    action: () => {
                        setSetting('customBackground', bg);
                        notify('success', 'Background Changed', `Applied: ${bg.name}`);
                        try {
                            if (window.top?.BackgroundEngine) window.top.BackgroundEngine.update();
                            else if (window.BackgroundEngine) window.BackgroundEngine.update();
                        } catch (e) {}
                    }
                });
            }
        });

        const actions = [
            {
                name: 'Panic Key',
                description: 'Leave instantly to your panic URL',
                glyph: 'siren',
                tone: 'danger',
                keys: panicKeys(),
                action: panicRedirect
            },
            {
                name: 'Clear Game History',
                description: 'Forget recently played games',
                glyph: 'trash',
                action: () => {
                    try { localStorage.removeItem('phantom_recent_games'); localStorage.removeItem('recent_games'); } catch (e) {}
                    notify('success', 'Cleared', 'Recently played games removed');
                    window.dispatchEvent(new Event('storage'));
                    try { if (window.top && window.top !== window) window.top.dispatchEvent(new Event('storage')); } catch (e) {}
                }
            },
            {
                name: 'Keyboard Shortcuts',
                description: 'Show every shortcut',
                glyph: 'keyboard',
                keys: ['?'],
                action: () => setTimeout(() => window.showShortcutSheet?.(), 160)
            }
        ];

        const pins = readJSON('phantom_topbar_pins', []);
        const pinnedList = Array.isArray(pins) ? pins : [];
        registry.filter(p => !disabledPages.has(p.key) && p.key !== 'dashboard').forEach(page => {
            const pinned = pinnedList.includes(page.key);
            actions.push({
                name: (pinned ? 'Unpin ' : 'Pin ') + page.name + ' to topbar',
                glyph: pinned ? 'pin-off' : 'pin',
                action: () => {
                    const current = readJSON('phantom_topbar_pins', []);
                    const list = Array.isArray(current) ? current : [];
                    const next = list.includes(page.key) ? list.filter(k => k !== page.key) : [...list, page.key];
                    try { localStorage.setItem('phantom_topbar_pins', JSON.stringify(next)); } catch (e) {}
                    window.dispatchEvent(new Event('phantom-topbar-pins'));
                    try { if (window.top && window.top !== window) window.top.dispatchEvent(new Event('phantom-topbar-pins')); } catch (e) {}
                    notify('success', 'Topbar', (next.includes(page.key) ? 'Pinned: ' : 'Unpinned: ') + page.name);
                }
            });
        });

        actions.forEach(action => {
            const score = scoreQuery(q, action.name);
            if (score > 0) items.push({ ...action, type: 'action', score: score + 50 + usageBoost(usage, 'action', action.name) });
        });

        items.push(...modeActionItems(q));
        items.push(...adminItems(q));

        const allGames = window.Gloader?.games || window.Games?.allGames || [];
        if (Array.isArray(allGames) && allGames.length) {
            const gameResults = [];
            allGames.forEach(game => {
                const gameName = game.name || game.title;
                if (!gameName || !game.url) return;
                const score = scoreQuery(q, gameName);
                if (score > 0) {
                    gameResults.push({
                        name: gameName,
                        url: `pages/player.html?type=game&title=${encodeURIComponent(gameName)}&url=${encodeURIComponent(game.url)}&img=${encodeURIComponent(game.img || '')}`,
                        img: game.img,
                        type: 'game',
                        score: score + usageBoost(usage, 'game', gameName)
                    });
                }
            });
            gameResults.sort((a, b) => (b.score - a.score) || (a.img ? 0 : 1) - (b.img ? 0 : 1));
            items.push(...gameResults.slice(0, 3));
        }

        items.sort((a, b) => (b.score || 0) - (a.score || 0));
        items.push({ name: `Search the web for "${query.trim()}"`, highlight: false, type: 'web', query, glyph: 'search', score: -1 });
        return items;
    }

    function modeActionItems(query) {
        if (mode) return [];
        const q = String(query || '').toLowerCase().trim();
        const items = [];
        const enter = nextMode => () => enterMode(nextMode);

        if (matchesAliases(q, ['change theme', 'theme', 'themes', 'dark mode', 'appearance', 'change appearance'])) {
            items.push({ name: 'Change Theme', description: 'Colors and backgrounds', glyph: 'palette', tone: 'theme', type: 'customize', score: q ? 1000 : 120, submenu: true, preventClose: true, action: enter('theme') });
        }
        if (matchesAliases(q, ['cloak', 'tab cloak', 'disguise', 'tab disguise', 'favicon'])) {
            items.push({ name: 'Change Tab Cloak', description: 'Disguise the tab title and icon', glyph: 'mask', tone: 'action', type: 'customize', score: q ? 950 : 115, submenu: true, preventClose: true, action: enter('cloak') });
        }
        if (matchesAliases(q, ['widget', 'widgets', 'toggle widget', 'toggle widgets', 'miniplayer', 'news ticker'])) {
            items.push({ name: 'Toggle Widgets', description: 'Miniplayer, news ticker, history', glyph: 'puzzle', tone: 'widget', type: 'customize', score: q ? 900 : 110, submenu: true, preventClose: true, action: enter('widget') });
        }
        return items;
    }

    function buildModeItems(nextMode, query) {
        const q = String(query || '').toLowerCase().trim();
        let list = [];
        const adminList = nextMode.startsWith('admin-') ? buildAdminModeItems(nextMode, String(query || '').trim()) : null;
        if (adminList && !nextMode.startsWith('admin-pages')) return adminList;
        if (adminList) {
            list = adminList;
        } else if (nextMode === 'theme') {
            const current = getSetting('selectedTheme');
            list = Object.entries(getThemes()).map(([id, theme]) => ({
                name: theme.name || id,
                description: theme.description || '',
                themePreview: theme.bg?.value || theme.bg || '',
                themeAccent: theme.accent || '',
                themeId: id,
                badge: current === id ? 'Current' : '',
                badgeTone: 'on',
                type: 'theme-item'
            }));
        } else if (nextMode === 'cloak') {
            const current = getSetting('selectedCloakPreset');
            list = getCloaks().map(cloak => ({ ...cloak, badge: current && current === cloak.name ? 'Current' : '', badgeTone: 'on', type: 'cloak-item' }));
        } else if (nextMode === 'widget') {
            list = WIDGETS.map(widget => {
                const on = !!getSetting(widget.key);
                return { ...widget, badge: on ? 'On' : 'Off', badgeTone: on ? 'on' : 'off' };
            });
        }
        if (!q) return list;
        return list.filter(item => scoreQuery(q, item.name) > 0 || String(item.description || '').toLowerCase().includes(q));
    }

    const MODE_PLACEHOLDERS = {
        theme: 'Pick a theme\u2026',
        cloak: 'Pick a tab cloak\u2026',
        widget: 'Toggle a widget\u2026',
        'admin-login': 'Password',
        'admin-menu': 'Search admin commands\u2026',
        'admin-stats': 'Live stats',
        'admin-pages-off': 'Disable which page?',
        'admin-pages-on': 'Enable which page?'
    };

    function modePlaceholder(nextMode) {
        if (nextMode === 'admin-arg' && adminCmd) return adminCmd.hint ? `${adminCmd.hint}\u2026` : 'Press Enter to continue';
        return MODE_PLACEHOLDERS[nextMode] || HOME_PLACEHOLDER;
    }

    function syncChrome() {
        const meta = mode === 'admin-arg' && adminCmd
            ? { label: `Admin \u00b7 ${adminCmd.name.replace(/^Admin:\s*/, '').replace(/\.\.\.$/, '')}`, glyph: adminCmd.glyph || 'shield' }
            : MODE_META[mode];
        const isAdminMode = !!mode && mode.startsWith('admin-');
        panel.classList.toggle('is-admin', isAdminMode && mode !== 'admin-login');
        panel.classList.toggle('in-mode', !!mode);
        chipEl.hidden = !meta;
        if (meta) {
            chipEl.querySelector('.cmd-chip-icon').innerHTML = svg(meta.glyph);
            chipEl.querySelector('.cmd-chip-label').textContent = meta.label;
        }
        leadEl.innerHTML = svg(mode === 'admin-login' ? 'key' : isAdminMode ? 'shield' : 'search');
        footEsc.textContent = mode ? 'back' : 'close';
        footEnter.textContent = mode === 'admin-arg' || mode === 'admin-login' ? 'run' : mode ? 'select' : 'open';
        escBtn.setAttribute('aria-label', mode ? 'Go back' : 'Close');
    }

    function enterMode(nextMode) {
        if (mode) parentMode = mode;
        else previousSuggestions = suggestions;
        mode = nextMode;
        searchSeq++;
        input.value = '';
        input.type = nextMode === 'admin-login' ? 'password' : 'text';
        input.placeholder = modePlaceholder(nextMode);
        if (nextMode === 'admin-stats') statsCache = null;
        syncChrome();
        animateNext = true;
        renderResults(buildModeItems(nextMode, ''));
        if (nextMode === 'admin-stats') loadAdminStats();
        input.focus();
    }

    function exitMode() {
        if (!mode) return false;
        input.type = 'text';
        if (mode === 'admin-arg') { adminCmd = null; adminConfirm = null; }
        if (mode.startsWith('admin-') && statusEl.classList.contains('warn')) setStatus();
        animateNext = true;
        if (parentMode) {
            mode = parentMode;
            parentMode = null;
            input.value = '';
            input.placeholder = modePlaceholder(mode);
            syncChrome();
            renderResults(buildModeItems(mode, ''));
            return true;
        }
        mode = null;
        const restore = previousSuggestions;
        previousSuggestions = [];
        input.value = '';
        input.placeholder = HOME_PLACEHOLDER;
        lastQuery = '';
        syncChrome();
        if (restore.length) renderResults(restore);
        else updateSearch('');
        return true;
    }

    function dedupeItems(items) {
        const seen = new Set();
        return items.filter(item => {
            if (!item || !item.name) return false;
            const key = `${item.type || ''}|${item.name}|${item.url || item.themeId || item.key || ''}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    async function updateSearch(rawQuery) {
        const query = String(rawQuery ?? input.value ?? '');
        const q = query.toLowerCase().trim();
        const seq = ++searchSeq;
        lastQuery = query.trim();
        if (searchController) searchController.abort();
        searchController = typeof AbortController !== 'undefined' ? new AbortController() : null;

        let items = q ? buildLocalItems(query) : buildHomeItems();
        items = dedupeItems(items);
        suggestions = items;
        renderResults(items);

        if (!isOpen() || mode || seq !== searchSeq) return;

        if (!q) {
            const trending = await getTrending();
            if (!isOpen() || mode || seq !== searchSeq) return;
            if (trending.length) renderResults(dedupeItems([...items, ...trending]), true);
            return;
        }

        const external = await externalSearch(query, searchController?.signal);
        if (!isOpen() || mode || seq !== searchSeq || !external.length) return;
        const merged = dedupeItems([...items.filter(item => item.type !== 'web'), ...external, ...items.filter(item => item.type === 'web')])
            .sort((a, b) => (b.score || 0) - (a.score || 0));
        const web = merged.find(item => item.type === 'web');
        const rest = merged.filter(item => item.type !== 'web');
        renderResults(web ? [...rest, web] : rest, true);
    }

    function scheduleSearch() {
        clearTimeout(searchTimer);
        const query = input.value;
        searchTimer = setTimeout(() => { updateSearch(query); }, query.trim() ? 120 : 0);
    }

    function isImageSource(value) {
        return typeof value === 'string' && value.length > 0 && (/^(https?:)?\/\//i.test(value) || value.startsWith('data:image') || value.startsWith('/') || /\.(png|jpe?g|gif|svg|webp|ico)(\?|#|$)/i.test(value));
    }

    function faClass(icon) {
        const tokens = String(icon || '').trim().split(/\s+/).filter(token => /^[a-z0-9-]+$/i.test(token) && token.startsWith('fa'));
        if (!tokens.length || isImageSource(icon)) return '';
        if (!tokens.some(t => /^(fa-solid|fa-brands|fa-regular|fas|fab|far)$/.test(t))) tokens.unshift('fa-solid');
        return tokens.join(' ');
    }

    function glyphFor(item) {
        if (item.glyph && ICONS[item.glyph]) return item.glyph;
        const tokens = String(item.icon || '').split(/\s+/);
        const mapped = tokens.map(t => FA_GLYPH[t]).find(Boolean);
        return mapped || '';
    }

    function toneFor(item) {
        return item.tone || TYPE_TONE[item.type] || (String(item.type || '').startsWith('admin') ? 'admin' : 'page');
    }

    function makeTile(item, extra) {
        const tile = document.createElement('span');
        tile.className = `cmd-tile tone-${toneFor(item)}${item.type === 'site' ? ' is-site' : ''}${extra ? ' ' + extra : ''}`;
        tile.setAttribute('aria-hidden', 'true');

        if (item.type === 'theme-item') {
            tile.classList.add('is-swatch');
            if (item.themePreview) tile.style.background = String(item.themePreview);
            if (item.themeAccent) {
                const dot = document.createElement('span');
                dot.className = 'cmd-tile-dot';
                dot.style.background = String(item.themeAccent);
                tile.appendChild(dot);
            }
            if (!item.themePreview && !item.themeAccent) tile.innerHTML = svg('palette');
            return tile;
        }

        const fillGlyph = () => {
            tile.classList.remove('has-img', 'is-favicon');
            const glyph = item.type === 'site' ? '' : glyphFor(item);
            const fa = !glyph ? faClass(item.icon) : '';
            if (fa) {
                const i = document.createElement('i');
                i.className = fa;
                tile.appendChild(i);
            } else {
                tile.innerHTML = svg(glyph || TYPE_GLYPH[item.type] || 'sparkles');
            }
        };

        let src = item.img || (item.type === 'cloak-item' && isImageSource(item.icon) ? item.icon : '');
        const favicon = !!item.favicon;
        if (src) {
            tile.classList.add('has-img');
            if (favicon) tile.classList.add('is-favicon');
            const img = document.createElement('img');
            img.alt = '';
            if (!favicon) img.loading = 'lazy';
            img.decoding = 'async';
            img.referrerPolicy = 'no-referrer';
            img.onerror = () => { img.remove(); fillGlyph(); };
            img.src = src;
            tile.appendChild(img);
            return tile;
        }
        fillGlyph();
        return tile;
    }

    function highlightInto(node, text, query) {
        const value = String(text || '');
        const ranges = query ? matchRanges(query, value) : [];
        if (!ranges.length) { node.textContent = value; return; }
        let pos = 0;
        ranges.forEach(([start, end]) => {
            if (start > pos) node.appendChild(document.createTextNode(value.slice(pos, start)));
            const mark = document.createElement('mark');
            mark.textContent = value.slice(start, end);
            node.appendChild(mark);
            pos = end;
        });
        if (pos < value.length) node.appendChild(document.createTextNode(value.slice(pos)));
    }

    function makeKeys(keys) {
        const wrap = document.createElement('span');
        wrap.className = 'cmd-keys';
        keys.forEach(k => {
            const kbd = document.createElement('kbd');
            kbd.textContent = k;
            wrap.appendChild(kbd);
        });
        return wrap;
    }

    function highlightQuery() {
        if (!mode) return lastQuery;
        if (/^admin-(arg|login|stats)$/.test(mode)) return '';
        return input.value.trim();
    }

    function buildRow(item, index, query) {
        const el = document.createElement('div');
        el.className = 'cmd-palette-item';
        if (item.prompt) el.classList.add('is-prompt');
        if (item.confirming) el.classList.add('is-confirming');
        if (String(item.type || '').startsWith('admin')) el.classList.add('is-admin');
        el.appendChild(makeTile(item, item.prompt ? 'is-lg' : ''));

        const textWrap = document.createElement('div');
        textWrap.className = 'cmd-palette-item-text-wrapper';
        const text = document.createElement('div');
        text.className = 'cmd-palette-item-text';
        if (item.prompt) {
            text.textContent = item.name;
            if (item.argValue) {
                const arg = document.createElement('span');
                arg.className = 'cmd-arg';
                arg.textContent = item.argValue;
                text.appendChild(arg);
            }
        } else {
            highlightInto(text, item.name, item.highlight === false ? '' : query);
        }
        textWrap.appendChild(text);
        if (item.description) {
            const description = document.createElement('div');
            description.className = 'cmd-palette-item-description';
            description.textContent = item.description;
            textWrap.appendChild(description);
        }
        el.appendChild(textWrap);

        const meta = document.createElement('div');
        meta.className = 'cmd-palette-item-meta';
        if (item.badge) {
            const badge = document.createElement('span');
            badge.className = `cmd-palette-item-badge${item.badgeTone ? ' is-' + item.badgeTone : ''}`;
            badge.textContent = item.badge;
            meta.appendChild(badge);
        }
        if (Array.isArray(item.keys) && item.keys.length) meta.appendChild(makeKeys(item.keys));
        if (item.prompt) {
            const run = document.createElement('span');
            run.className = 'cmd-run';
            run.innerHTML = svg('corner-down-left');
            run.append(item.runLabel || 'Run');
            meta.appendChild(run);
        } else {
            const go = document.createElement('span');
            go.className = 'cmd-go';
            go.innerHTML = svg(item.submenu ? 'chevron-right' : 'corner-down-left');
            meta.appendChild(go);
        }
        el.appendChild(meta);
        return el;
    }

    function buildGridCell(item) {
        const el = document.createElement('div');
        el.className = `cmd-palette-item cmd-cell cmd-cell-${item.grid}`;
        if (item.grid === 'covers') {
            const cover = document.createElement('span');
            cover.className = 'cmd-cover';
            const img = document.createElement('img');
            img.alt = '';
            img.loading = 'lazy';
            img.decoding = 'async';
            img.onerror = () => { img.remove(); cover.innerHTML = svg('gamepad'); };
            img.src = item.img || '';
            cover.appendChild(img);
            el.appendChild(cover);
        } else {
            el.appendChild(makeTile(item, 'is-lg'));
            if (item.pinned) {
                const pin = document.createElement('span');
                pin.className = 'cmd-cell-pin';
                pin.innerHTML = svg('pin');
                el.appendChild(pin);
            }
        }
        const label = document.createElement('span');
        label.className = 'cmd-cell-label';
        label.textContent = item.name;
        el.appendChild(label);
        el.title = item.name;
        return el;
    }

    function buildKpiGrid(items) {
        const grid = document.createElement('div');
        grid.className = 'cmd-kpis';
        items.forEach(item => {
            const card = document.createElement('div');
            card.className = `cmd-kpi tone-${toneFor(item)}${item.wide ? ' is-wide' : ''}${item.loading ? ' is-loading' : ''}`;
            const head = document.createElement('div');
            head.className = 'cmd-kpi-head';
            head.innerHTML = svg(item.loading ? 'loader' : item.glyph, item.loading ? 'cmd-spin' : '');
            const label = document.createElement('span');
            label.textContent = item.name;
            head.appendChild(label);
            const value = document.createElement('div');
            value.className = 'cmd-kpi-value';
            value.textContent = item.loading ? '\u2014' : item.value;
            card.append(head, value);
            grid.appendChild(card);
        });
        return grid;
    }

    function emptyState(query) {
        const wrap = document.createElement('div');
        wrap.className = 'cmd-palette-empty';
        const art = document.createElement('div');
        art.className = 'cmd-empty-art';
        art.innerHTML = svg(mode && mode.startsWith('admin-pages') ? 'check-circle' : 'search');
        const title = document.createElement('div');
        title.className = 'cmd-empty-title';
        if (mode === 'admin-pages-on') title.textContent = 'Every page is already enabled';
        else if (mode === 'admin-pages-off') title.textContent = 'Every page is already disabled';
        else if (mode === 'admin-menu' && !query) title.textContent = 'No admin commands available';
        else title.textContent = query ? `Nothing matches \u201c${query}\u201d` : 'Nothing here yet';
        wrap.append(art, title);
        const actions = document.createElement('div');
        actions.className = 'cmd-empty-actions';
        const addAction = (label, glyph, fn) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cmd-empty-btn';
            btn.innerHTML = svg(glyph);
            btn.append(label);
            btn.addEventListener('click', fn);
            actions.appendChild(btn);
        };
        if (query) addAction('Clear search', 'x', () => { input.value = ''; input.dispatchEvent(new Event('input')); input.focus(); });
        if (mode) addAction('Go back', 'arrow-left', () => { exitMode(); input.focus(); });
        if (actions.childNodes.length) wrap.appendChild(actions);
        return wrap;
    }

    function renderResults(items, preserveSelection = false) {
        const list = Array.isArray(items) ? items : [];
        const groups = new Map();
        list.forEach(item => {
            const type = item.type || 'other';
            if (!groups.has(type)) groups.set(type, []);
            groups.get(type).push(item);
        });

        let orderedTypes = [
            ...GROUP_ORDER.filter(type => groups.has(type)),
            ...[...groups.keys()].filter(type => !GROUP_ORDER.includes(type))
        ];
        if (!mode && lastQuery) {
            const best = type => type === 'web' ? -Infinity : Math.max(...groups.get(type).map(i => i.score || 0));
            orderedTypes = orderedTypes.slice().sort((a, b) => best(b) - best(a));
        }
        const flat = orderedTypes.flatMap(type => groups.get(type)).filter(item => !item.kpi);
        suggestions = flat;

        resultsContainer.replaceChildren();
        if (animateNext) {
            animateNext = false;
            resultsContainer.classList.remove('cmd-anim');
            void resultsContainer.offsetWidth;
            resultsContainer.classList.add('cmd-anim');
        }

        const query = highlightQuery();

        if (!list.length) {
            selectedIndex = 0;
            resultsContainer.appendChild(emptyState(mode ? input.value.trim() : lastQuery));
            input.removeAttribute('aria-activedescendant');
            return;
        }

        selectedIndex = preserveSelection ? Math.max(0, Math.min(selectedIndex, flat.length - 1)) : 0;

        let renderedIndex = 0;
        orderedTypes.forEach(type => {
            const groupItems = groups.get(type);
            const section = document.createElement('div');
            section.className = `cmd-section cmd-section-${type}`;
            if (type.startsWith('admin')) section.classList.add('is-admin');
            const showLabel = !(mode === 'admin-arg' || mode === 'admin-login');
            if (showLabel) {
                const label = document.createElement('div');
                label.className = 'cmd-palette-group-label';
                if (type.startsWith('admin') && !mode) label.insertAdjacentHTML('afterbegin', svg('shield'));
                label.append(GROUP_LABELS[type] || type);
                section.appendChild(label);
            }

            const kpis = groupItems.filter(item => item.kpi);
            if (kpis.length) section.appendChild(buildKpiGrid(kpis));

            const selectable = groupItems.filter(item => !item.kpi);
            const gridKind = selectable[0]?.grid;
            const host = gridKind ? document.createElement('div') : section;
            if (gridKind) { host.className = `cmd-grid cmd-grid-${gridKind}`; section.appendChild(host); }

            selectable.forEach(item => {
                const index = renderedIndex++;
                const el = item.grid ? buildGridCell(item) : buildRow(item, index, query);
                el.id = `cmd-palette-item-${index}`;
                el.dataset.index = String(index);
                el.setAttribute('role', 'option');
                const active = index === selectedIndex;
                el.classList.toggle('selected', active);
                el.setAttribute('aria-selected', active ? 'true' : 'false');
                el.addEventListener('click', () => selectItem(item));
                el.addEventListener('mousemove', () => {
                    if (selectedIndex === index) return;
                    selectedIndex = index;
                    updateSelection(false);
                });
                host.appendChild(el);
            });
            resultsContainer.appendChild(section);
        });

        if (!preserveSelection) resultsContainer.scrollTop = 0;
        if (flat.length) input.setAttribute('aria-activedescendant', `cmd-palette-item-${selectedIndex}`);
        else input.removeAttribute('aria-activedescendant');
    }

    function updateSelection(scroll = true) {
        const nodes = resultsContainer.querySelectorAll('.cmd-palette-item');
        nodes.forEach((node, i) => {
            const active = i === selectedIndex;
            node.classList.toggle('selected', active);
            node.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        const activeNode = nodes[selectedIndex];
        if (activeNode && scroll) {
            const first = selectedIndex === 0;
            if (first) resultsContainer.scrollTop = 0;
            else activeNode.scrollIntoView({ block: 'nearest' });
        }
        if (activeNode) input.setAttribute('aria-activedescendant', activeNode.id);
    }

    function moveSelection(delta) {
        if (!suggestions.length) return;
        selectedIndex = (selectedIndex + delta + suggestions.length) % suggestions.length;
        updateSelection();
    }

    function gridBounds(index) {
        const item = suggestions[index];
        if (!item || !item.grid) return null;
        let start = index;
        let end = index;
        while (start > 0 && suggestions[start - 1]?.type === item.type && suggestions[start - 1]?.grid) start--;
        while (end < suggestions.length - 1 && suggestions[end + 1]?.type === item.type && suggestions[end + 1]?.grid) end++;
        return { start, end };
    }

    function moveVertical(delta) {
        const len = suggestions.length;
        if (!len) return;
        const bounds = gridBounds(selectedIndex);
        let next = bounds ? (delta > 0 ? bounds.end + 1 : bounds.start - 1) : selectedIndex + delta;
        next = (next + len) % len;
        const landing = gridBounds(next);
        if (landing) next = landing.start;
        selectedIndex = next;
        updateSelection();
    }

    function open() {
        clearTimeout(closeTimer);
        clearTimeout(searchTimer);
        backdrop.style.display = 'block';
        void backdrop.offsetHeight;
        backdrop.classList.add('open');
        input.value = '';
        input.type = 'text';
        input.placeholder = HOME_PLACEHOLDER;
        mode = null;
        parentMode = null;
        adminCmd = null;
        adminConfirm = null;
        previousSuggestions = [];
        selectedIndex = 0;
        suggestions = [];
        lastQuery = '';
        resultsContainer.replaceChildren();
        resultsContainer.scrollTop = 0;
        setStatus();
        updateAdminBadge();
        syncChrome();
        revalidateAdmin();
        animateNext = true;
        updateSearch('');
        setTimeout(() => input.focus(), 5);
    }

    function close() {
        searchSeq++;
        clearTimeout(searchTimer);
        if (searchController) searchController.abort();
        backdrop.classList.remove('open');
        input.blur();
        try { window.focus(); } catch (e) {}
        if (input.type === 'password') input.value = '';
        input.type = 'text';
        mode = null;
        parentMode = null;
        adminCmd = null;
        adminConfirm = null;
        previousSuggestions = [];
        suggestions = [];
        selectedIndex = 0;
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => {
            if (!isOpen()) backdrop.style.display = 'none';
        }, 200);
    }

    function applyTheme(item) {
        const id = item.themeId;
        setSetting('selectedTheme', id);
        const preset = getThemes()[id];
        if (preset) {
            const root = document.documentElement.style;
            if (typeof preset.bg?.value === 'string') root.setProperty('--bg', preset.bg.value);
            else if (typeof preset.bg === 'string') root.setProperty('--bg', preset.bg);
            if (preset.accent) root.setProperty('--accent', preset.accent);
            if (preset.surface) root.setProperty('--surface', preset.surface);
            notify('success', 'Theme Changed', `Switched to ${preset.name || id}`);
        }
        close();
        if (!window.Settings) reloadTop();
    }

    function applyCloak(item) {
        setSetting('selectedCloakPreset', item.name);
        if (item.title) document.title = item.title;
        notify('success', 'Cloak Applied', `Now mimicking: ${item.name}`);
        close();
        setTimeout(reloadTop, 500);
    }

    function toggleWidget(item) {
        const current = getSetting(item.key);
        const next = !current;
        setSetting(item.key, next);
        notify('info', 'Widget Updated', `${item.name}: ${next ? 'Enabled' : 'Disabled'}`);
        close();
        setTimeout(reloadTop, 500);
    }

    function openTvPicker(item) {
        document.getElementById('cmd-tv-modal')?.remove();
        const modal = document.createElement('div');
        modal.className = 'modal-overlay show';
        modal.id = 'cmd-tv-modal';
        modal.style.zIndex = '20003';

        const box = document.createElement('div');
        box.className = 'modal glass';
        box.style.cssText = 'max-width: 350px; width: 90%; text-align: center; padding: 24px;';

        const title = document.createElement('h2');
        title.className = 'modal-title';
        title.style.marginBottom = '16px';
        title.textContent = item.name;

        const fields = document.createElement('div');
        fields.style.cssText = 'display: flex; gap: 16px; justify-content: center; margin-bottom: 24px;';

        const makeField = (labelText, id) => {
            const wrap = document.createElement('div');
            wrap.style.cssText = 'display: flex; flex-direction: column; align-items: center; gap: 8px;';
            const label = document.createElement('label');
            label.textContent = labelText;
            label.htmlFor = id;
            label.style.cssText = 'color: var(--text-muted); font-size: 0.8rem;';
            const field = document.createElement('input');
            field.type = 'number';
            field.id = id;
            field.min = '1';
            field.value = '1';
            field.style.cssText = 'width: 60px; padding: 8px; background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 6px; text-align: center; outline: none; color-scheme: dark;';
            wrap.append(label, field);
            fields.appendChild(wrap);
            return field;
        };

        const seasonInput = makeField('Season', 'cmd-szn');
        const episodeInput = makeField('Episode', 'cmd-ep');

        const buttons = document.createElement('div');
        buttons.style.cssText = 'display: flex; gap: 12px;';
        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'btn btn-secondary';
        cancelBtn.style.flex = '1';
        cancelBtn.textContent = 'Cancel';
        const playBtn = document.createElement('button');
        playBtn.className = 'btn btn-primary cmd-play-btn';
        playBtn.style.flex = '1';
        playBtn.innerHTML = svg('play');
        playBtn.append(' Play');
        buttons.append(cancelBtn, playBtn);

        box.append(title, fields, buttons);
        modal.appendChild(box);
        document.body.appendChild(modal);

        const dismiss = () => {
            document.removeEventListener('keydown', onKey, true);
            modal.remove();
        };
        const play = () => {
            const season = Math.max(1, parseInt(seasonInput.value, 10) || 1);
            const episode = Math.max(1, parseInt(episodeInput.value, 10) || 1);
            dismiss();
            try { sessionStorage.setItem('currentMovie', JSON.stringify(item.mediaData || {})); } catch (e) {}
            let targetUrl = `${rootPrefix}pages/player.html?type=tv&id=${encodeURIComponent(item.id || item.mediaData?.id || '')}&title=${encodeURIComponent(item.name)}&season=${season}&episode=${episode}`;
            if (item.img) targetUrl += `&img=${encodeURIComponent(item.img)}`;
            navigate(targetUrl);
        };
        const onKey = e => {
            if (e.key === 'Escape') { e.preventDefault(); dismiss(); }
            else if (e.key === 'Enter') { e.preventDefault(); play(); }
        };
        cancelBtn.addEventListener('click', dismiss);
        playBtn.addEventListener('click', play);
        modal.addEventListener('click', e => { if (e.target === modal) dismiss(); });
        document.addEventListener('keydown', onKey, true);
        seasonInput.focus();
        seasonInput.select();
    }

    function selectItem(item) {
        if (!item || item.kpi) return;

        if (item.type === 'theme-item') return applyTheme(item);
        if (item.type === 'cloak-item') return applyCloak(item);
        if (item.type === 'widget-item') return toggleWidget(item);

        recordUsage(item);

        if (item.action) {
            const preventClose = item.preventClose;
            item.action();
            if (!preventClose) close();
            return;
        }

        close();

        if (item.type === 'tv') {
            openTvPicker(item);
            return;
        }

        let targetUrl = '';
        if (item.type === 'site') {
            const dest = String(item.url || '').replace(/^https?:\/\//, '');
            targetUrl = `${rootPrefix}discover/index.html#${dest}`;
        } else if (item.type === 'web') {
            const engine = getSetting('searchEngine') || 'https://www.bing.com/search?q=';
            targetUrl = `${rootPrefix}discover/index.html#${encodeURIComponent(engine + encodeURIComponent(item.query || ''))}`;
        } else if (item.url) {
            if (item.type === 'movie' || item.type === 'recent-activity') {
                try { if (item.mediaData) sessionStorage.setItem('currentMovie', JSON.stringify(item.mediaData)); } catch (e) {}
            }
            targetUrl = resolveUrl(item.url);
        }

        if (targetUrl) navigate(targetUrl);
    }

    document.addEventListener('keydown', e => {
        const target = e.target;
        const tag = target?.tagName || '';
        const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable;

        if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'y') {
            e.preventDefault();
            try {
                const loading = (window.top || window).document.getElementById('loading-screen');
                if (loading && !loading.classList.contains('hidden')) return;
            } catch (err) {}
            isOpen() ? close() : open();
            return;
        }

        if (e.key === 'Escape' && isOpen()) {
            e.preventDefault();
            if (!exitMode()) close();
            return;
        }

        if (isInput || isOpen()) return;

        if (e.key === '?') {
            e.preventDefault();
            window.showShortcutSheet?.();
            return;
        }

        const panicKey = String(getSetting('panicKey') || window.SITE_CONFIG?.defaults?.panicKey || 'x').toLowerCase();
        const panicMods = getSetting('panicModifiers') || window.SITE_CONFIG?.defaults?.panicModifiers || ['ctrl'];
        if (String(e.key || '').toLowerCase() !== panicKey) return;

        const mods = Array.isArray(panicMods) ? panicMods.map(m => String(m).toLowerCase()) : ['ctrl'];
        const wantCtrl = mods.includes('ctrl');
        const wantShift = mods.includes('shift');
        const wantAlt = mods.includes('alt');
        const ctrlMatches = wantCtrl ? (e.ctrlKey || e.metaKey) : !(e.ctrlKey || e.metaKey);
        const shiftMatches = wantShift ? e.shiftKey : !e.shiftKey;
        const altMatches = wantAlt ? e.altKey : !e.altKey;
        if (ctrlMatches && shiftMatches && altMatches) {
            e.preventDefault();
            panicRedirect();
        }
    });

    backdrop.addEventListener('click', e => {
        if (e.target === backdrop) close();
    });

    chipEl.addEventListener('click', () => { exitMode(); input.focus(); });
    escBtn.addEventListener('click', () => { if (!exitMode()) close(); else input.focus(); });

    input.addEventListener('input', () => {
        if (mode) renderResults(buildModeItems(mode, input.value.trim()));
        else scheduleSearch();
    });

    input.addEventListener('keydown', e => {
        const current = suggestions[selectedIndex];
        if (e.key === 'ArrowDown') { e.preventDefault(); moveVertical(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); moveVertical(-1); }
        else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && current?.grid && !input.value) {
            e.preventDefault();
            const bounds = gridBounds(selectedIndex);
            const step = e.key === 'ArrowRight' ? 1 : -1;
            selectedIndex = Math.max(bounds.start, Math.min(bounds.end, selectedIndex + step));
            updateSelection();
        }
        else if (e.key === 'Tab' && suggestions.length) { e.preventDefault(); moveSelection(e.shiftKey ? -1 : 1); }
        else if (e.key === 'PageDown') { e.preventDefault(); selectedIndex = Math.min(selectedIndex + 10, Math.max(suggestions.length - 1, 0)); updateSelection(); }
        else if (e.key === 'PageUp') { e.preventDefault(); selectedIndex = Math.max(selectedIndex - 10, 0); updateSelection(); }
        else if (e.key === 'Home' && !input.value) { e.preventDefault(); selectedIndex = 0; updateSelection(); }
        else if (e.key === 'End' && !input.value) { e.preventDefault(); selectedIndex = Math.max(suggestions.length - 1, 0); updateSelection(); }
        else if (e.key === 'Enter') {
            if (current) { e.preventDefault(); selectItem(current); }
        } else if (e.key === 'Backspace' && mode && input.value === '') {
            e.preventDefault();
            exitMode();
        }
    });

    window.showShortcutSheet = function () {
        const existing = document.getElementById('shortcut-modal');
        if (existing) {
            if (!existing.dataset.bound) bindShortcutSheet(existing);
            existing.classList.add('show');
            return;
        }

        const modal = document.createElement('div');
        modal.id = 'shortcut-modal';
        modal.className = 'modal-overlay';
        modal.style.zIndex = '20002';
        const isPlayer = window.location.pathname.includes('player.html');
        const panicChord = panicKeys().map(k => `<kbd>${k.toUpperCase()}</kbd>`).join(' + ');
        const row = (label, keys) => `<div class="shortcut-row" style="display: flex; justify-content: space-between; margin-bottom: 8px;"><span>${label}</span><span>${keys}</span></div>`;
        const cell = (label, keys) => `<div class="shortcut-row" style="display: flex; justify-content: space-between;"><span>${label}</span> <span>${keys}</span></div>`;

        modal.innerHTML = `
            <div class="modal glass" style="max-width: 500px; width: 90%;">
                <div class="modal-header">
                    <h2 class="modal-title cmd-sheet-title">${svg('keyboard')} Keyboard Shortcuts</h2>
                    <button class="modal-close" aria-label="Close">${svg('x')}</button>
                </div>
                <div class="modal-body">
                    <div class="shortcut-section">
                        <h3 style="font-size: 0.9rem; color: var(--accent); margin-bottom: 12px; font-weight: 600;">Global</h3>
                        ${row('Open Search', '<kbd>Ctrl</kbd> + <kbd>Y</kbd>')}
                        ${row('Show Shortcuts', '<kbd>?</kbd>')}
                        ${row('Panic Key (Hide Site)', panicChord)}
                    </div>
                    ${isPlayer ? `
                    <div class="shortcut-section" style="margin-top: 24px;">
                        <h3 style="font-size: 0.9rem; color: var(--accent); margin-bottom: 12px; font-weight: 600;">Player</h3>
                        <div class="shortcut-grid" style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px;">
                            ${cell('Play/Pause', '<kbd>Space</kbd>')}
                            ${cell('Fullscreen player', '<kbd>F</kbd> <kbd>T</kbd>')}
                            ${cell('Mute', '<kbd>M</kbd>')}
                            ${cell('Reload', '<kbd>R</kbd>')}
                            ${cell('Back 10s', '<kbd>\u2190</kbd>')}
                            ${cell('Forward 10s', '<kbd>\u2192</kbd>')}
                            ${cell('Twitch Chat', '<kbd>C</kbd>')}
                            ${cell('Ambiance', '<kbd>A</kbd>')}
                        </div>
                    </div>
                    ` : ''}
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        bindShortcutSheet(modal);
        setTimeout(() => modal.classList.add('show'), 10);
    };

    function bindShortcutSheet(modal) {
        if (modal.dataset.bound) return;
        modal.dataset.bound = 'true';
        const closeModal = () => {
            modal.classList.remove('show');
            delete modal.dataset.bound;
            document.removeEventListener('keydown', keyHandler, true);
            setTimeout(() => { if (!modal.classList.contains('show')) modal.remove(); }, 300);
        };
        const keyHandler = e => {
            if (e.key === 'Escape' && modal.classList.contains('show')) {
                e.preventDefault();
                closeModal();
            }
        };
        modal.querySelector('.modal-close')?.addEventListener('click', closeModal);
        modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
        document.addEventListener('keydown', keyHandler, true);
    }
})();
