(function () {
    'use strict';

    // weight: missing/invalid = 1, 0 = never auto-picked.
    const getWeight = (entry) => {
        if (entry == null) return 1;
        const raw = (typeof entry === 'object') ? entry.weight : entry;
        if (raw == null || raw === '') return 1;
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) return 1;
        return n;
    };

    const pickWeighted = (entries) => {
        let total = 0;
        for (const e of entries) total += e.weight;
        if (!(total > 0) || entries.length === 0) return null;
        let roll = Math.random() * total;
        for (const e of entries) {
            roll -= e.weight;
            if (roll <= 0) return e.key;
        }
        return entries[entries.length - 1].key;
    };

    const rotateTheme = (settings) => {
        const presets = window.SITE_CONFIG?.themePresets || {};
        const keys = Object.keys(presets).filter(k => getWeight(presets[k]) > 0);
        if (keys.length > 0) {
            let randomKey = null;
            if (keys.length > 1) {
                let attempts = 0;
                do {
                    randomKey = pickWeighted(keys.map(k => ({ key: k, weight: getWeight(presets[k]) })));
                    attempts++;
                } while (randomKey && presets[randomKey].surface === settings.surfaceColor && attempts < 5);
            } else {
                randomKey = keys[0];
            }

            if (randomKey) {
                const theme = presets[randomKey];
                window.Settings.update({
                    background: theme.bg,
                    surfaceColor: theme.surface,
                    surfaceHoverColor: theme.surfaceHover,
                    surfaceActiveColor: theme.surfaceActive,
                    secondaryColor: theme.secondary,
                    borderColor: theme.border,
                    borderLightColor: theme.borderLight,
                    textColor: theme.text,
                    textSecondaryColor: theme.textSec,
                    textDimColor: theme.textDim,
                    accentColor: theme.accent,
                    lastThemeRotation: Date.now()
                });
            }
        }
    };

    const rotateBackground = (settings) => {
        const presets = (window.SITE_CONFIG?.backgroundPresets || [])
            .filter(p => p.id !== 'custom' && getWeight(p) > 0);
        if (presets.length > 0) {
            let randomPreset = null;
            if (presets.length > 1) {
                let attempts = 0;
                const currentId = settings.customBackground?.id;
                do {
                    const pickedId = pickWeighted(presets.map(p => ({ key: p.id, weight: getWeight(p) })));
                    randomPreset = presets.find(p => p.id === pickedId) || null;
                    attempts++;
                } while (randomPreset && randomPreset.id === currentId && attempts < 5);
            } else {
                randomPreset = presets[0];
            }
            if (randomPreset) {
                window.Settings.update({
                    customBackground: randomPreset,
                    lastBackgroundRotation: Date.now()
                });
            }
        }
    };

    window.RotationManager = {
        rotateTheme: () => rotateTheme(window.Settings.getAll()),
        rotateBackground: () => rotateBackground(window.Settings.getAll())
    };

    const checkRotation = () => {
        if (!window.Settings) return;
        const settings = window.Settings.getAll();
        const now = Date.now();
        const TWO_DAYS = 172800000;

        if (settings.themeRotation) {
            const lastRotation = settings.lastThemeRotation || 0;
            if (now - lastRotation >= TWO_DAYS) {
                rotateTheme(settings);
            }
        }

        if (settings.backgroundRotation) {
            const lastRotation = settings.lastBackgroundRotation || 0;
            if (now - lastRotation >= TWO_DAYS) {
                rotateBackground(settings);
            }
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', checkRotation);
    } else {
        checkRotation();
    }
})();
