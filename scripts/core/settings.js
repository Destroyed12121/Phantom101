(function () {
    'use strict';

    (function migrateStorage() {
        try {
            if (localStorage.getItem('phantom_v2_migrated')) return;
            const migrations = {
                'void_settings': 'phantom_settings',
                'arcora_playlists': 'phantom_playlists',
                'arcora_recent': 'phantom_music_recent',
                'arcora_radio_mode': 'phantom_radio_mode',
                'arcora_last_volume': 'phantom_last_volume',
                'arcora_player_state': 'phantom_player_state',
                'arcora_video_cache': 'phantom_video_cache',
                'recent_games': 'phantom_recent_games',
                'customWisps': 'phantom_custom_wisps'
            };
            for (const [oldKey, newKey] of Object.entries(migrations)) {
                try {
                    const val = localStorage.getItem(oldKey);
                    if (val !== null && localStorage.getItem(newKey) === null) {
                        localStorage.setItem(newKey, val);
                    }
                } catch (e) {}
            }
            localStorage.setItem('phantom_v2_migrated', 'true');
        } catch (e) {}
    })();

    // Separate flag so installs that already set phantom_v2_migrated still migrate.
    (function migrateWispKeys() {
        try {
            if (localStorage.getItem('phantom_wisp_v1_migrated')) return;
            let parsed = null;
            try {
                parsed = JSON.parse(localStorage.getItem('phantom_settings') || 'null');
            } catch (e) { parsed = null; }
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) parsed = {};
            let changed = false;
            try {
                if (parsed.proxServer == null) {
                    const legacy = localStorage.getItem('proxServer');
                    if (legacy) { parsed.proxServer = legacy; changed = true; }
                }
            } catch (e) {}
            try {
                if (parsed.wispAutoswitch == null) {
                    const legacyAuto = localStorage.getItem('wispAutoswitch');
                    if (legacyAuto !== null) { parsed.wispAutoswitch = legacyAuto !== 'false'; changed = true; }
                }
            } catch (e) {}
            try {
                if (changed) localStorage.setItem('phantom_settings', JSON.stringify(parsed));
            } catch (e) {}
            try {
                localStorage.setItem('phantom_wisp_v1_migrated', 'true');
            } catch (e) {}
        } catch (e) {}
    })();
    
    const hexToRgb = (hex) => {
        try {
            if (!hex || typeof hex !== 'string') return '0, 0, 0';
            const rgbMatch = hex.match(/^rgba?\(([^)]+)\)$/i);
            if (rgbMatch) {
                return rgbMatch[1].split(',').slice(0, 3).map(part => part.trim()).join(', ');
            }
            hex = hex.replace('#', '');
            if (hex.length === 3) hex = hex.split('').map(s => s + s).join('');
            const r = parseInt(hex.substring(0, 2), 16);
            const g = parseInt(hex.substring(2, 4), 16);
            const b = parseInt(hex.substring(4, 6), 16);
            if ([r, g, b].some(Number.isNaN)) return '0, 0, 0';
            return `${r}, ${g}, ${b}`;
        } catch (e) { return '0, 0, 0'; }
    };

    try {
        const remoteCfg = localStorage.getItem('phantom_server_config');
        if (remoteCfg) {
            const parsed = JSON.parse(remoteCfg);
            const isUnsafeKey = (key) => key === '__proto__' || key === 'constructor' || key === 'prototype';
            const merge = (target, source) => {
                for (const key in source) {
                    if (isUnsafeKey(key)) continue;
                    if (Object.prototype.hasOwnProperty.call(source, key) === false) continue;
                    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
                        if (!target[key]) target[key] = {};
                        merge(target[key], source[key]);
                    } else {
                        target[key] = source[key];
                    }
                }
            };
            merge(window.SITE_CONFIG, parsed);
        }
        // Owner's wisp stays listed even when a pushed site config replaces wispServers.
        const ownWisp = { name: 'Phantom Wisp', url: 'wss://1312.freesrv.com/wisp/' };
        if (!Array.isArray(window.SITE_CONFIG.wispServers)) window.SITE_CONFIG.wispServers = [];
        if (!window.SITE_CONFIG.wispServers.some(s => s && s.url === ownWisp.url)) window.SITE_CONFIG.wispServers.unshift(ownWisp);
        window.SITE_CONFIG.defaultWisp = ownWisp.url;
    } catch (e) {
        console.error("Failed to apply remote configuration", e);
    }

    const STORAGE_KEY = 'phantom_settings';

    const getDefaults = () => {
        const c = window.SITE_CONFIG || {};
        const d = c.defaults || {};
        const ds = c.discord || {};
        return {
            ...d,
            discordWidget: ds.widget !== undefined ? ds.widget : true,
            offlineGames: [],
            customCloaks: [],
            customBackgrounds: [],
            customWisps: [],
            ambianceByDefault: true,
            newsEnabled: true,
        };
    };

    const load = () => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);

                return { ...getDefaults(), ...parsed };
            }
        } catch (e) {
            console.warn('Failed to load settings:', e);
        }
        return getDefaults();
    };

    const save = (settings) => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
            window.dispatchEvent(new CustomEvent('settings-changed', { detail: settings }));
            if (window.parent !== window) {
                window.parent.postMessage({ type: 'settings-update' }, window.location.origin);
            }
        } catch (e) {
            console.warn('Failed to save settings:', e);
        }
    };

    let _settings = load();

    const detectOptimalPerformance = () => {
        const memory = navigator.deviceMemory || 8; 
        const cores = navigator.hardwareConcurrency || 8;
        
        if (memory <= 2 || cores <= 2) {
            return { mode: 'balanced', reason: 'system hardware' };
        }
        
        return { mode: 'full', reason: 'system hardware' };
    };

    const getBackgroundOverlay = (settings, defaults) => {
        const currentHour = new Date().getHours();
        const baseOverlay = Number(settings.backgroundOverlay ?? defaults.backgroundOverlay ?? 0);
        const morningBoost = Number(defaults.morningBackgroundOverlayBoost ?? 0.1);

        if (currentHour < 9) {
            return Math.min(baseOverlay + morningBoost, 1);
        }

        return baseOverlay;
    };

    const getThemeBackgroundColor = (background, fallback = '#0a0a0a') => {
        try {
            if (!background) return fallback;
            if (typeof background === 'string') return background;
            if (typeof background === 'object' && background.type === 'color' && background.value) return background.value;
            return fallback;
        } catch (e) { return fallback; }
    };

    window.Settings = {
        detectOptimalPerformance,
        get(key) {
            try {
                if (key == null) return undefined;
                if (_settings != null && _settings[key] !== undefined && _settings[key] !== null) return _settings[key];
                try {
                    if (key === 'proxServer') {
                        const legacy = localStorage.getItem('proxServer');
                        if (legacy) return legacy;
                    }
                    if (key === 'wispAutoswitch') {
                        const legacyAuto = localStorage.getItem('wispAutoswitch');
                        if (legacyAuto !== null) return legacyAuto !== 'false';
                    }
                } catch (e) {}
                return _settings != null ? _settings[key] : undefined;
            } catch (e) { return undefined; }
        },

        getAll() {
            try { return { ..._settings }; }
            catch (e) { return {}; }
        },

        set(key, value) {
            try {
                if (key == null) return value;
                _settings[key] = value;
                save(_settings);
                try { this.apply(); } catch (e) {}
                return value;
            } catch (e) { return value; }
        },

        update(partial) {
            try {
                if (!partial || typeof partial !== 'object') return;
                _settings = { ..._settings, ...partial };
                save(_settings);
                try { this.apply(); } catch (e) {}
            } catch (e) {}
        },

        reset() {
            try {
                _settings = getDefaults();
                save(_settings);
                try { this.apply(); } catch (e) {}
            } catch (e) {}
        },

        apply() {
            const root = document.documentElement;
            const s = _settings;
            const d = window.SITE_CONFIG?.defaults || {};

            const userPerfMode = s.performanceMode; 
            const autoResult = detectOptimalPerformance();
            const activeMode = userPerfMode || autoResult.mode;

            root.classList.remove('perf-full', 'perf-balanced', 'perf-lite');
            root.classList.add(`perf-${activeMode}`);

            const vars = {
                '--accent': s.accentColor || d.accentColor || '#ffffff',
                '--accent-rgb': hexToRgb(s.accentColor || d.accentColor || '#ffffff'),
                '--surface': s.surfaceColor || d.surfaceColor || '#0f0f0f',
                '--surface-hover': s.surfaceHoverColor || d.surfaceHoverColor || '#1a1a1a',
                '--surface-active': s.surfaceActiveColor || d.surfaceActiveColor || '#252525',
                '--secondary': s.secondaryColor || d.secondaryColor || '#2e2e33',
                '--border': s.borderColor || d.borderColor || '#1f1f1f',
                '--border-light': s.borderLightColor || d.borderLightColor || '#2a2a2a',
                '--text': s.textColor || d.textColor || '#e4e4e7',
                '--text-muted': s.textSecondaryColor || d.textSecondaryColor || '#71717a',
                '--text-dim': s.textDimColor || d.textDimColor || '#52525b',
                '--toggle': s.toggleColor || d.toggleColor,
                '--toggle-knob': s.toggleKnobColor || d.toggleKnobColor
            };

            Object.entries(vars).forEach(([key, val]) => {
                if (val) root.style.setProperty(key, val);
            });

            const themeBg = s.background || d.background || { type: 'color', value: '#0a0a0a' };
            const themeBgColor = getThemeBackgroundColor(themeBg, getThemeBackgroundColor(d.background));
            const customBg = s.customBackground;
            const isCustomActive = customBg && customBg.id !== 'none' && customBg.type !== 'none';

            if (themeBgColor) {
                const themeBgRgb = hexToRgb(themeBgColor);
                root.style.setProperty('--bg', themeBgColor);
                root.style.setProperty('--bg-rgb', themeBgRgb);
                root.style.setProperty('--bg-overlay-rgb', themeBgRgb);
            }

            let overlayValue = getBackgroundOverlay(s, d);
            if (isCustomActive) {
                let resolved = { ...customBg };
                if (customBg.id && customBg.id !== 'custom') {
                    const preset = window.SITE_CONFIG?.backgroundPresets?.find(b => b.id === customBg.id);
                    if (preset) resolved = { ...customBg, ...preset };
                }
                if (resolved.overlay !== undefined) {
                    overlayValue = resolved.overlay;
                }
            }
            if (isCustomActive && typeof s.backgroundDim === 'number') overlayValue = s.backgroundDim;
            root.style.setProperty('--bg-overlay', `${overlayValue}`);
            root.style.setProperty('--bg-blur', `${Number(s.backgroundBlur) || 0}px`);

            if (isCustomActive && customBg.url) {
                root.style.setProperty('--bg-image', 'none');

                let position = customBg.objectPosition;
                if (customBg.id && customBg.id !== 'custom') {
                    const preset = window.SITE_CONFIG?.backgroundPresets?.find(b => b.id === customBg.id);
                    if (preset?.objectPosition) position = preset.objectPosition;
                }

                root.style.setProperty('--bg-image-position', position || 'center');
            } else {
                root.style.setProperty('--bg-image', 'none');
            }

            const titleEl = document.querySelector('.site-title');
            if (titleEl && window.SITE_CONFIG?.fullName && !titleEl.id) {
                titleEl.textContent = window.SITE_CONFIG.fullName;
            }

            if (s.glassOpacity !== undefined) {
                root.style.setProperty('--glass-bg', `rgba(12, 12, 12, ${s.glassOpacity})`);
            }
            if (s.glowColor && s.glowIntensity !== undefined) {
                root.style.setProperty('--accent-glow', `rgba(${hexToRgb(s.glowColor)}, ${s.glowIntensity})`);
            }
            if (s.borderStyle) {
                root.style.setProperty('--glass-border', s.borderStyle.replace('1px solid ', '') || 'rgba(255, 255, 255, 0.08)');
            }
        },

        onChange(callback) {
            window.addEventListener('settings-changed', (e) => callback(e.detail));
        },

        isRatingAllowed(rating) {
            if (!rating || rating === 'NR' || rating === 'NC-17') return false;
            const ratingOrder = ['G', 'PG', 'PG-13', 'R'];
            const maxIndex = ratingOrder.indexOf(_settings.maxMovieRating);
            const ratingIndex = ratingOrder.indexOf(rating);
            return maxIndex !== -1 && ratingIndex !== -1 && ratingIndex <= maxIndex;
        }
    };

    const handlePanic = (e) => {
        const mods = _settings.panicModifiers || [];
        const key = _settings.panicKey || 'x';

        if (mods.includes('ctrl') !== e.ctrlKey) return;
        if (mods.includes('shift') !== e.shiftKey) return;
        if (mods.includes('alt') !== e.altKey) return;

        if (e.key.toLowerCase() === key.toLowerCase()) {
            e.preventDefault();
            const overlayId = 'panic-overlay';
            let overlay = window.parent?.document?.getElementById(overlayId) || document.getElementById(overlayId);

            if (!overlay) {
                overlay = document.createElement('div');
                overlay.id = overlayId;
                overlay.style.cssText = 'position:fixed;inset:0;background:white;z-index:99999;';
                document.body.appendChild(overlay);
            } else {
                overlay.style.display = 'block';
            }

            window.location.replace(_settings.panicUrl || 'https://classroom.google.com');
        }
    };

    const init = () => {
        if (localStorage.getItem('phantom_stealth_mode') === 'true' && _settings.cloakMode !== 'none') {
            Settings.update({ cloakMode: 'none' });
        }
        Settings.apply();

        document.addEventListener('keydown', handlePanic, true);

        window.addEventListener('storage', (e) => {
            if (e.key === STORAGE_KEY) {
                _settings = load();
                Settings.apply();
                window.dispatchEvent(new CustomEvent('settings-changed', { detail: _settings }));
            }
        });

        window.addEventListener('message', (e) => {
            if (e.origin !== window.location.origin) return;
            if (e.data?.type === 'settings-update' || e.data === 'updateCloak') {
                _settings = load();
                Settings.apply();
                window.dispatchEvent(new CustomEvent('settings-changed', { detail: _settings }));
            }
        });


    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
