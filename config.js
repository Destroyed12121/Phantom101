(() => {
    try {
        const src = document.currentScript && document.currentScript.getAttribute('src');
        if (src && src.includes('config.js')) window.PHANTOM_ROOT = src.split('config.js')[0];
    } catch { }
})();

window.PhantomSW = {
    enabled() {
        try { return (JSON.parse(localStorage.getItem('phantom_settings') || '{}') || {}).offlineMode !== false; } catch { return true; }
    },
    register() {
        if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol) || !this.enabled()) return;
        const url = new URL((window.PHANTOM_ROOT || '') + 'sw.js', location.href);
        navigator.serviceWorker.register(url.pathname).catch(e => console.warn('SW registration failed:', e));
    }
};
window.addEventListener('load', () => {
    const run = () => window.PhantomSW.register();
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 5000 });
    else setTimeout(run, 2000);
}, { once: true });

window.SITE_CONFIG = {
    name: "nxtup_PHANTOM",
    fullName: "nxtup_!PHANTOM",
    brandName: "phantom.",
    version: "2",

    pages: [
        { key: 'music', name: 'Music', icon: 'music', faIcon: 'fa-solid fa-music', link: 'pages/music.html', topbar: true },
        { key: 'movies', name: 'Movies', icon: 'film', faIcon: 'fa-solid fa-film', link: 'pages/movies.html', topbar: true },
        { key: 'games', name: 'Games', icon: 'gamepad-2', faIcon: 'fa-solid fa-gamepad', link: 'pages/games.html', topbar: true },
        { key: 'watch', name: 'Watch', icon: 'play', faIcon: 'fa-solid fa-play', link: 'pages/watch.html', topbar: true, badge: 'LEBRON!' },
        { key: 'cloud', name: 'Cloud', icon: 'cloud', faIcon: 'fa-solid fa-cloud', link: 'pages/cloud.html', topbar: true },
        { key: 'search', name: 'Search', icon: 'search', faIcon: 'fa-solid fa-magnifying-glass', link: 'discover/index.html', topbar: true },
        { key: 'chat', name: 'AI Chat', icon: 'bot', faIcon: 'fa-solid fa-robot', link: 'pages/chat.html', topbar: true },
        { key: 'code', name: 'Code Editor', icon: 'code', faIcon: 'fa-solid fa-code', link: 'pages/tools/code.html' },
        { key: 'dashboard', name: 'Dashboard', icon: 'layout-dashboard', faIcon: 'fa-solid fa-gauge', link: 'pages/dashboard.html' },
        { key: 'legal', name: 'Legal', icon: 'scale', faIcon: 'fa-solid fa-scale-balanced', link: 'pages/info/legal.html' },
        { key: 'settings', name: 'Settings', icon: 'settings', faIcon: 'fa-solid fa-gear', link: 'pages/settings.html', topbar: true }
    ],

    disabledPages: [],

    changelog: [
        "**Phantom v2** is a full rebuild. Each page is new, faster and easier to use",
        "**New homepage**: one search for everything, plus recent picks, live player counts and the daily news ticker",
        "**New topbar** with the music miniplayer built in, and Ctrl+Y for the command menu",
        "**Movies, Watch and Games** got a fresh and improved look",
        "**Player**: a fresh look, downloads and playtime tracking",
        "**Music** keeps playing between pages, and playlists work again",
        "**Cloud gaming**: rebuilt, and clicking a game opens that exact game",
        "**AI Chat**: new layout, readable replies, web search by default",
        "**Community chat**: rooms, DMs, mentions and notifications",
        "**Settings** redesigned, plus new backgrounds, and everything follows your theme",
        "**2-3x faster** on Chromebooks",
        "**About** page redone with updated credits",
        "**Removed** the Domain Finder",
    ],

    quotes: {
        homepage: [
            "welcome back.",
            "what are we getting into today?",
            "pick up where you left off, or start something new.",
            "teacher's not looking.",
        ],
        games: [
            "the usual?",
        ],
        player: [
            "sit back.",
            "don't get caught.",
            "ctrl+x for hacks",
            "snacks ready?",
        ],
        browse: [
            "search like nobody's watching.",
            "go anywhere.",
        ],
        error: [
            "something slipped.",
            "try hitting your chromebook, then try again.",
        ],
        fallback: [
            "phantom.",
            "try ctrl+y.",
            "FULL PIECE",
        ]
    },

    greetingQuotes: [
        "back again?",
        "don't get caught.",
        "phantom mode***😈***",
        "look who it is.",
        "the usual?",
    ],

    todos: [
        "singlefile",
        "phantomv2🥀"
    ],
    cloudmoonUrl: "https://cloudmoon.leelive2021.workers.dev/",
    defaultWisp: "wss://1312.freesrv.com/wisp/",
    wispServers: [
        { name: "Phantom Wisp", url: "wss://1312.freesrv.com/wisp/" },
    ],

    discord: {
        inviteUrl: "https://discord.gg/TdWa6Amp3j",
        widget: true
    },


    firstVisitCloak: true,
    firstVisitCloakKey: "c",
    loadingScreen: true,

    defaults: {
        cloakMode: "none",
        selectedCloakPreset: "NewTab",
        cloakRotation: false,
        cloakInterval: 5000,
        panicKey: "x",
        panicModifiers: ["ctrl"],
        panicUrl: "https://classroom.google.com",
        maxMovieRating: "R",
        gameLibrary: "multi",
        miniplayer: true,

        themeRotation: true,
        lastThemeRotation: 0,
        backgroundRotation: true,
        lastBackgroundRotation: 0,
        morningBackgroundOverlayBoost: 0.1,
        background: { type: 'color', value: '#0a0a0a' },
        customBackground: { id: 'none', type: 'none' },
        accentColor: '#ffffff',
        surfaceColor: '#0f0f0f',
        secondaryColor: '#2e2e33',
        textColor: '#e4e4e7',
        searchEngine: 'https://www.bing.com/search?q=',
        transport: 'epoxy',
        wispAutoswitch: true,
        historyEnabled: true,
        autoSwitchProviders: true,
        backgroundRelay: true,
        musicRelayFallbackAvailable: true,
        autoLaunch: true,
    },
    // use **text** for bold and end pictures with ?picture for pictures
    announcement: {
        message: "",
    },

    themePresets: {
        obsidian: {
            name: 'Obsidian',
            description: 'The default theme',
            weight: 1,
            bg: { type: 'color', value: '#060606' },
            surface: 'rgba(255, 255, 255, 0.03)',
            accent: '#ffffff',
            glassOpacity: 0.03,
            glowIntensity: 0,
            borderStyle: '1px solid rgba(255,255,255,0.06)'
        },
        phantom: {
            name: 'Phantom',
            description: 'Violet haze, mysterious and electric',
            weight: 1,
            bg: { type: 'color', value: '#0c0612' },
            surface: 'rgba(98, 42, 168, 0.08)',
            accent: '#a855f7',
            glassOpacity: 0.06,
            glowIntensity: 0.2,
            glowColor: '#a855f7',
            borderStyle: '1px solid rgba(168, 85, 247, 0.15)'
        },
        arctic: {
            name: 'Arctic',
            description: 'Ice-cold clarity, sharp and open',
            weight: 1,
            bg: { type: 'color', value: '#060d17' },
            surface: 'rgba(56, 189, 248, 0.04)',
            accent: '#38bdf8',
            glassOpacity: 0.07,
            glowIntensity: 0.12,
            glowColor: '#38bdf8',
            borderStyle: '1px solid rgba(56, 189, 248, 0.1)'
        },
        ember: {
            name: 'Ember',
            description: 'Fiery oranges and warm amber',
            weight: 1,
            bg: { type: 'color', value: '#0e0602' },
            surface: 'rgba(234, 88, 12, 0.05)',
            accent: '#ea580c',
            glassOpacity: 0.06,
            glowIntensity: 0.15,
            glowColor: '#ea580c',
            borderStyle: '1px solid rgba(234, 88, 12, 0.12)'
        },
        crimson: {
            name: 'Crimson',
            description: 'Bold reds, intense and alive',
            weight: 1,
            bg: { type: 'color', value: '#0a0204' },
            surface: 'rgba(220, 38, 38, 0.06)',
            accent: '#ef4444',
            glassOpacity: 0.06,
            glowIntensity: 0.15,
            glowColor: '#ef4444',
            borderStyle: '1px solid rgba(239, 68, 68, 0.15)'
        },
        twilight: {
            name: 'Twilight',
            description: 'Soft indigo, calm and focused',
            weight: 1,
            bg: { type: 'color', value: '#080810' },
            surface: 'rgba(99, 102, 241, 0.05)',
            accent: '#818cf8',
            glassOpacity: 0.06,
            glowIntensity: 0.12,
            glowColor: '#818cf8',
            borderStyle: '1px solid rgba(129, 140, 248, 0.15)'
        },

        rose: {
            name: 'Rose',
            description: 'Soft pink, elegant and modern',
            weight: 1,
            bg: { type: 'color', value: '#0f0608' },
            surface: 'rgba(244, 63, 94, 0.04)',
            accent: '#fb7185',
            glassOpacity: 0.05,
            glowIntensity: 0.12,
            glowColor: '#fb7185',
            borderStyle: '1px solid rgba(251, 113, 133, 0.1)'
        },
        nord: {
            name: 'Nord',
            description: 'Arctic, muted and minimal',
            weight: 1,
            bg: { type: 'color', value: '#0b0f14' },
            surface: 'rgba(136, 192, 208, 0.04)',
            accent: '#88c0d0',
            glassOpacity: 0.05,
            glowIntensity: 0.08,
            glowColor: '#88c0d0',
            borderStyle: '1px solid rgba(136, 192, 208, 0.08)'
        },
        sand: {
            name: 'Sand',
            description: 'Warm neutrals, earthy and calm',
            weight: 1,
            bg: { type: 'color', value: '#0e0c08' },
            surface: 'rgba(194, 165, 120, 0.05)',
            accent: '#c2a578',
            glassOpacity: 0.06,
            glowIntensity: 0.08,
            glowColor: '#c2a578',
            borderStyle: '1px solid rgba(194, 165, 120, 0.08)'
        }
    },

    backgroundPresets: [
        { id: 'none', name: 'None (Theme Default)', type: 'none', weight: 1 },
        { id: 'f1 car', name: 'F1 Car', type: 'image', weight: 1, url: 'https://images.pexels.com/photos/14401632/pexels-photo-14401632.jpeg?w=1920&q=80', overlay: 0.35 },
        { id: 'moon-landing', name: 'Moon Landing', type: 'image', weight: 1, url: 'https://images.pexels.com/photos/41162/moon-landing-apollo-11-nasa-buzz-aldrin-41162.jpeg?w=1920&q=80', overlay: 0.15, objectPosition: 'top left' },
        { id: 'deep-space', name: 'Deep Space', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1920&q=80', overlay: 0.38 },
        { id: 'lightning', name: 'Lightning', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1461511669078-d46bf351cd6e?w=1920&q=80', overlay: 0.38 },
        { id: 'nebula', name: 'Nebula', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=1920&q=80', overlay: 0.38, objectPosition: 'center' },
        { id: 'city-lights', name: 'City Lights', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?w=1920&q=80', overlay: 0.38 },
        { id: 'Mountain-clouds', name: 'Mountain Clouds', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=1920&q=80', overlay: 0.38 },
        { id: 'aurora', name: 'Aurora', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?w=1920&q=80', overlay: 0.38 },
        { id: 'mountain', name: 'Mountain', type: 'image', weight: 1, url: 'https://raw.githubusercontent.com/evanhnry/brave-wallpapers/refs/heads/main/Brave/clay-banks-u27Rrbs9Dwc-unsplash.jpg' },
        { id: 'fog', name: 'Fog', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1487621167305-5d248087c724?w=1920&q=80', overlay: 0.38 },
        { id: 'moon', name: 'Moon', type: 'image', weight: 1, url: 'https://www.nasa.gov/wp-content/uploads/2026/04/art002e009288orig.jpg?w=1920&q=80', overlay: 0.38 },
        { id: 'canyon', name: 'Canyon', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1768409234914-96f61529b7e2?q=80&w=1470&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D?w=1920&q=80', overlay: 0.38 },
        { id: 'cave', name: 'Cave', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1766109020990-367125084c35?q=80&w=1471&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D?w=1920&q=80', overlay: 0.08 },
        { id: 'mountain peak', name: 'Mountain Peak', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1764014588206-3c2647a34911?q=80&w=1511&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D?w=1920&q=80', overlay: 0.08 },
        { id: 'starry-mountains', name: 'Starry Mountains', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=1920&q=80', overlay: 0.38 },
        { id: 'mountain-peaks', name: 'Mountain Peaks', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1783081312236-82cc1126d761?q=80&w=1470&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D', overlay: 0.38 },
        { id: 'ocean-wave', name: 'Ocean Wave', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1505118380757-91f5f5632de0?w=1920&q=80', overlay: 0.38 },
        { id: 'sunset-clouds', name: 'Sunset Clouds', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?w=1920&q=80', overlay: 0.38 },
        { id: 'forest-lake', name: 'Forest Lake', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1773613007146-650c070ffc59?q=80&w=1470&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', overlay: 0.08 },
        { id: 'alpine-lake', name: 'Alpine Lake', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1783586879543-3378ba2eede0?q=80&w=1470&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', overlay: 0.38 },
        { id: 'waterfall', name: 'Waterfall', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1783473855377-5dc01c0fbd80?q=80&w=1470&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', overlay: 0.3 },
        { id: 'night-city', name: 'Night City', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1651874012131-3ea07c21d2ec?q=80&w=1470&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', overlay: 0.3 },
        { id: 'rocky-shore', name: 'Rocky Shore', type: 'image', weight: 1, url: 'https://images.unsplash.com/photo-1780995174272-3515544edd64?q=80&w=1470&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D', overlay: 0.38 },
    ],
cloakPresets: [
        { name: "Phantom", icon: "/favicon.svg", title: "Phantom" },
        { name: "Edpuzzle", icon: "https://edpuzzle.imgix.net/favicons/favicon-32.png", title: "Edpuzzle" },
        { name: "Google Docs", icon: "https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico", title: "Untitled document - Google Docs" },
        { name: "Canvas", icon: "https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico", title: "Dashboard" },
        { name: "Desmos", icon: "https://www.desmos.com/favicon.ico", title: "Desmos | Graphing Calculator" },
        { name: "Khan Academy", icon: "https://cdn.kastatic.org/images/favicon.ico", title: "Khan Academy" },
        { name: "Wikipedia", icon: "https://en.wikipedia.org/favicon.ico", title: "World War II - Wikipedia" },
        { name: "Classroom", icon: "https://ssl.gstatic.com/classroom/favicon.png", title: "Home - Classroom" },
        { name: "Canva", icon: "https://static.canva.com/static/images/android-192x192-2.png", title: "Home - Canva" },
        { name: "Quiz", icon: "https://ssl.gstatic.com/docs/spreadsheets/forms/forms_icon_2023q4.ico", title: "You've already responded" },
        { name: "Blooket", icon: "https://play.blooket.com/favicon.ico", title: "Play Blooket | Blooket" },
        { name: "Gmail", icon: "https://ssl.gstatic.com/ui/v1/icons/mail/rfr/gmail.ico", title: "Gmail" },
        { name: "YouTube", icon: "https://www.youtube.com/favicon.ico", title: "YouTube" },
        { name: "Powerschool", icon: "https://waverlyk12.powerschool.com/favicon.ico", title: "Grades and Attendance" },
        { name: "NewTab", icon: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAIsSURBVFhH7VfdTcMwEO4IjMAIjMAIbAAjdAO6Ad0ANuARidh8Ik7Vx47QETIC6GI7OZ+dS9y+9pM+EeHz+f7tbjY3VMABjw5m79CcHEzvYP4C6Rt+DY9y39U4wL60MGd2oMoO5vwL8yz1VOOIr/vgWXbIGpIhpEPqXQXyQIT5UvYtzJPUr4I2FBRdxaqU1OS7gv3qdHSw24KCQNs7NDuK0hG4ryGAO3nWLGaKb1+lpBYdzHv8dmio58fDOzRbLkuGHIAH6vuSUX5mlCllB0wHTgIO5jOEfRf/R4e1sG+yQ8h4nmM/lLIIBhaMcPgZNlDvRo8obw72FGXoAK1A+V766+sllyPj+NkD0pxPHlOY43cH81FQlrBF8zbpbHZyPegfnRohrO1lXr1HUlGR415lnvRc9wApxAvSr6dFqTFGzacwXydy3eGAXIgXywHfD/n6HP2+SgOKBYO4vlBUCWMKlKiVUjDc8VIwmeF6a3ny1ClFOzo2IrahpGytFlZpQ3umsEedSsuW2nA2XElr0QG5Z0NqkjHt0LxKPRMLg4iw4F02isloqnjZsuEhk+kIes5cNgE9veSGlPZV7ikhj9DExXfBzC04kmqCCo3COF210x3gL6h8n9+reB8R5v+qdotcV3i253IqlBGakbedlsIL34V6JHjbzd+Utv5RGkHKtc7gBRXeCFIGq8Ouwf8wSQ3hBSXbjtYWq/0ShGFFExM8rGHohJ9mTXnI3DCDf1FIiX8RAXxwAAAAAElFTkSuQmCC", title: "New Tab" },
        { name: "nothing", icon: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", title: "​" },
    ],

    news: {
        enabled: true,
        title: "News",
        icon: "fa-globe",
        model: "groq/openai/gpt-oss-120b",
        prompt: `Pick 2 big national news stories from this week. Use this format: Title - Description. Keep it short. No URLs, links, or citations.`
    },
    ai: {
        defaultSystemPrompt: "You are Phantom, a fast and direct AI assistant. You don't waste words. You answer questions clearly, help with homework, explain concepts, write code, and have natural conversations. You're sharp, a little witty, and you never talk down to people. You adapt to how the user talks: casual if they're casual, detailed if they need depth.",
        allowCustomPrompt: true,
        defaultTextModel: "groq/openai/gpt-oss-120b",
        textModels: [
            "groq/openai/gpt-oss-120b",
            "deepseek/deepseek-v4-flash",
            "openai/gpt-5.4-nano",

        ],
        textModelsEnabled: {},
        defaultImageModel: "flux",
        imageModels: ["flux",],
        imageModelsEnabled: {}
    },
    games: {
        enabledLibraries: ["gnmath", "ugs", "gmshelf"]
    }
}
