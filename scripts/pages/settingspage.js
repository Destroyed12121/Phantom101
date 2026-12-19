const config = window.SITE_CONFIG || { cloakPresets: [] };
let settings = Settings.getAll();
const saveSettings = (s) => {
    Settings.update(s);
    settings = Settings.getAll();
};

function activateSettingsTab(name) {
    const tab = document.querySelector(`.settings-tab[data-tab="${name}"]`);
    const panel = document.getElementById('panel-' + name);
    if (!tab || !panel) return;
    document.querySelectorAll('.settings-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.settings-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    panel.classList.add('active');
}

document.querySelectorAll('.settings-tab').forEach(tab => {
    tab.onclick = () => {
        const search = document.getElementById('settings-search');
        if (search && search.value) {
            search.value = '';
            search.dispatchEvent(new Event('input'));
        }
        activateSettingsTab(tab.dataset.tab);
        history.replaceState(null, '', '#' + tab.dataset.tab);
        if (window.innerWidth <= 860) tab.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
        else window.scrollTo({ top: 0, behavior: 'smooth' });
    };
});
if (location.hash) activateSettingsTab(location.hash.slice(1));

function renderCloaks() {
    const grid = document.getElementById('cloaks-grid');
    const allCloaks = [...(config.cloakPresets || []), ...(settings.customCloaks || [])];
    const activeCloak = settings.selectedCloakPreset || '';
    grid.innerHTML = allCloaks.map(c => {
        const isActive = c.name === activeCloak;
        return '<button class="cloak-btn ' + (isActive ? 'active' : '') + '" data-name="' + c.name + '" data-title="' + (c.title || '') + '" data-icon="' + (c.icon || '') + '">' +
            (c.icon ? '<img src="' + c.icon + '" onerror="this.style.display=\'none\'">' : '<i class="fa-solid fa-globe"></i>') +
            '<span>' + (c.name ? c.name.charAt(0).toUpperCase() + c.name.slice(1) : c.name) + '</span></button>';
    }).join('');

    const addBtn = document.createElement('button');
    addBtn.className = 'cloak-btn';
    addBtn.id = 'add-cloak-btn';
    addBtn.innerHTML = '<i class="fa-solid fa-plus"></i><span>Add</span>';
    addBtn.onclick = () => {
        const form = document.getElementById('add-cloak-form');
        if (form) form.classList.toggle('show');
    };
    grid.appendChild(addBtn);

    grid.querySelectorAll('.cloak-btn:not(#add-cloak-btn)').forEach(btn => {
        btn.onclick = () => {
            settings.selectedCloakPreset = btn.dataset.name;
            saveSettings(settings);
            renderCloaks();
            const presets = [...(config.cloakPresets || []), ...(settings.customCloaks || [])];
            const selected = presets.find(p => p.name === btn.dataset.name);
            if (selected && selected.title) {
                document.title = selected.title;
                if (window.Cloaking?.apply) window.Cloaking.apply(selected);
            }
        };
    });
}
renderCloaks();

const addCloakForm = document.getElementById('add-cloak-form');
const cancelCloakBtn = document.getElementById('cancel-cloak');
const saveCloakBtn = document.getElementById('save-cloak');

if (cancelCloakBtn && addCloakForm) {
    cancelCloakBtn.onclick = () => addCloakForm.classList.remove('show');
}

if (saveCloakBtn) {
    saveCloakBtn.onclick = () => {
        const nameInput = document.getElementById('new-cloak-name');
        const titleInput = document.getElementById('new-cloak-title');
        const iconInput = document.getElementById('new-cloak-icon');
        if (!nameInput || !titleInput || !iconInput) return;

        const name = nameInput.value.trim();
        const title = titleInput.value.trim();
        const icon = iconInput.value.trim();
        if (name && title) {
            settings.customCloaks = settings.customCloaks || [];
            settings.customCloaks.push({ name, title, icon });
            settings.selectedCloakPreset = name;
            saveSettings(settings);
            renderCloaks();
            if (addCloakForm) addCloakForm.classList.remove('show');
            nameInput.value = '';
            titleInput.value = '';
            iconInput.value = '';
        }
    };
}

document.getElementById('bg-color').value = settings.background?.value || '#0a0a0a';
document.getElementById('cloak-mode').value = settings.cloakMode || 'about:blank';
document.getElementById('panic-url').value = settings.panicUrl || 'https://classroom.google.com';
document.getElementById('accent-color').value = settings.accentColor || '#ffffff';
document.getElementById('surface-color').value = settings.surfaceColor || '#0f0f0f';
document.getElementById('secondary-color').value = settings.secondaryColor || '#2e2e33';
document.getElementById('text-color').value = settings.textColor || '#e4e4e7';
document.getElementById('text-secondary-color').value = settings.textSecondaryColor || '#71717a';
document.getElementById('text-dim-color').value = settings.textDimColor || '#52525b';
document.getElementById('surface-hover-color').value = settings.surfaceHoverColor || '#1a1a1a';
document.getElementById('surface-active-color').value = settings.surfaceActiveColor || '#252525';
document.getElementById('border-color').value = settings.borderColor || '#1f1f1f';
document.getElementById('border-light-color').value = settings.borderLightColor || '#2a2a2a';

document.getElementById('search-engine-select').value = settings.searchEngine || "https://www.bing.com/search?q=";
document.getElementById('search-engine-select').onchange = (e) => {
    settings.searchEngine = e.target.value;
    saveSettings(settings);
    if (window.Notify) Notify.success('Saved', 'Search engine updated');
};

document.getElementById('relay-transport-select').value = settings.transport || "epoxy";
document.getElementById('relay-transport-select').onchange = (e) => {
    settings.transport = e.target.value;
    saveSettings(settings);
    const transportName = e.target.value === 'libcurl' ? 'Libcurl' : 'Epoxy';
    if (window.Notify) Notify.success('Transport Updated', `${transportName} selected. Reloading...`);
    setTimeout(() => location.reload(), 1000);
};

const isWispAutoswitch = settings.wispAutoswitch !== false;
if (isWispAutoswitch) document.getElementById('wisp-autoswitch-toggle').classList.add('active');

document.getElementById('wisp-autoswitch-toggle').onclick = function () {
    this.classList.toggle('active');
    const enabled = this.classList.contains('active');
    settings.wispAutoswitch = enabled;
    saveSettings(settings);
    if (window.Notify) Notify.success('Saved', 'Auto-switch ' + (enabled ? 'enabled' : 'disabled'));
};

async function pingWispServer(url) {
    const start = Date.now();
    try {
        return new Promise((resolve) => {
            const socket = new WebSocket(url);
            const timeout = setTimeout(() => {
                socket.close();
                resolve({ success: false, latency: null });
            }, 2500);

            socket.onopen = () => {
                const latency = Date.now() - start;
                clearTimeout(timeout);
                socket.close();
                resolve({ success: true, latency });
            };

            socket.onerror = () => {
                clearTimeout(timeout);
                socket.close();
                resolve({ success: false, latency: null });
            };
        });
    } catch (e) {
        return { success: false, latency: null };
    }
}

function renderWispServers() {
    const list = document.getElementById('wisp-server-list');
    if (!list) return;
    list.innerHTML = '';

    const currentWisp = settings.proxServer || (window.SITE_CONFIG?.defaultWisp || "wss://glseries.net/wisp/");
    const customWisps = settings.customWisps || [];
    const allWisps = [...(window.SITE_CONFIG?.wispServers || []), ...customWisps];

    allWisps.forEach((server, index) => {
        const isActive = server.url === currentWisp;
        const card = document.createElement('div');
        card.className = 'wisp-option' + (isActive ? ' active' : '');

        const isCustom = customWisps.some(w => w.url === server.url);

        card.innerHTML = `
            <div class="wisp-option-header">
                <span class="wisp-option-name">${server.name}</span>
                <span class="server-status">
                    <span class="ping-text">...</span>
                    <span class="status-indicator"></span>
                    ${isCustom ? '<button class="delete-wisp-btn" aria-label="Remove server"><i class="fa-solid fa-trash"></i></button>' : ''}
                </span>
            </div>
            <div class="wisp-option-url">${server.url}</div>
        `;

        pingWispServer(server.url).then(result => {
            const dot = card.querySelector('.status-indicator');
            const txt = card.querySelector('.ping-text');
            if (!dot || !txt) return;

            if (result.success) {
                dot.classList.add('is-online');
                txt.textContent = `${result.latency}ms`;
                txt.classList.add(result.latency < 150 ? 'is-good' : 'is-ok');
            } else {
                dot.classList.add('is-offline');
                txt.textContent = 'Offline';
                txt.classList.add('is-bad');
            }
        });

        card.onclick = (e) => {
            if (e.target.closest('.delete-wisp-btn')) {
                settings.customWisps = (settings.customWisps || []).filter(w => w.url !== server.url);
                if (settings.proxServer === server.url) settings.proxServer = window.SITE_CONFIG.defaultWisp;
                saveSettings(settings);
                renderWispServers();
                return;
            }
            settings.proxServer = server.url;
            saveSettings(settings);
            renderWispServers();
            if (window.Notify) Notify.success('Switching Relay', 'Wisp server updated');
        };

        list.appendChild(card);
    });
}
renderWispServers();

document.getElementById('add-custom-wisp').onclick = () => {
    const urlInput = document.getElementById('custom-wisp-url');
    const url = urlInput.value.trim();
    if (url && (url.startsWith('ws://') || url.startsWith('wss://'))) {
        settings.customWisps = settings.customWisps || [];
        if (!settings.customWisps.some(w => w.url === url)) {
            settings.customWisps.push({ name: 'Custom Server', url: url });
            saveSettings(settings);
            renderWispServers();
            urlInput.value = '';
            if (window.Notify) Notify.success('Success', 'Custom Wisp server added');
        }
    } else {
        if (window.Notify) Notify.error('Invalid URL', 'Must start with ws:// or wss://');
    }
};

document.getElementById('max-rating').value = settings.maxMovieRating || 'R';

const MOVIE_PROVIDERS = [{ id: 'vidsrc_su', name: 'Vidsrc.su' }];
const defaultProviderSelect = document.getElementById('default-provider-select');
if (defaultProviderSelect) {
    MOVIE_PROVIDERS.forEach(p => {
        defaultProviderSelect.add(new Option(p.name, p.id));
    });
    defaultProviderSelect.value = MOVIE_PROVIDERS.some(p => p.id === settings.defaultProvider) ? settings.defaultProvider : MOVIE_PROVIDERS[0].id;
    defaultProviderSelect.onchange = (e) => {
        settings.defaultProvider = e.target.value;
        saveSettings(settings);
        if (window.Notify) Notify.success('Saved', `Default provider set to ${e.target.options[e.target.selectedIndex].text}`);
    };
}

function renderBackgrounds() {
    const grid = document.getElementById('backgrounds-grid');
    if (!grid) return;

    const bgPresets = window.SITE_CONFIG?.backgroundPresets || [];
    const currentBg = settings.customBackground;
    const currentBgId = currentBg?.id || (currentBg?.url ? 'custom' : 'none');

    const customBgs = settings.customBackgrounds || [];
    const allBgs = [...bgPresets, ...customBgs];

    grid.innerHTML = allBgs.map(bg => {
        const isActive = bg.id === currentBgId || (bg.id === 'custom' && bg.url === currentBg?.url);
        let preview = '';
        if (bg.type === 'youtube') {
            const ytId = bg.url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/)?.[1];
            preview = ytId ? `<img src="https://img.youtube.com/vi/${ytId}/hqdefault.jpg" style="width:100%; height:100%; object-fit:cover;">` : '';
        } else if (bg.type === 'video') {
            preview = `<video src="${bg.url}" muted loop playsinline volume="0" style="width:100%; height:100%; object-fit:cover;"></video>`;
        } else if (bg.type === 'image') {
            preview = `<img src="${bg.url}" style="width:100%; height:100%; object-fit:cover;">`;
        } else {
            preview = `<div style="width:100%; height:100%; background:linear-gradient(45deg, var(--surface), var(--surface-hover)); display:flex; align-items:center; justify-content:center; color:var(--text-dim);"><i class="fa-solid fa-ban" style="font-size: 2.5rem; opacity: 0.5;"></i></div>`;
        }

        const isDeletable = customBgs.some(cb => cb.url === bg.url);

        return `
            <button class="bg-preset-btn ${isActive ? 'active' : ''}" data-id="${bg.id}" data-url="${bg.url || ''}">
                <div class="bg-preset-preview">${preview}</div>
                <div class="bg-preset-name">${bg.name}</div>
                ${(bg.type === 'video' || bg.type === 'youtube') ? '<div class="bg-preset-badge"><i class="fa-solid fa-play"></i></div>' : ''}
                ${isDeletable ? `<div class="bg-preset-delete" data-url="${bg.url}"><i class="fa-solid fa-trash"></i></div>` : ''}
            </button>
        `;
    }).join('');

    grid.querySelectorAll('.bg-preset-btn').forEach(btn => {
        btn.onclick = (e) => {
            if (e.target.closest('.bg-preset-delete')) return;

            const bgId = btn.dataset.id;
            const bgUrl = btn.dataset.url;

            if (bgId === 'none') {
                settings.customBackground = { id: 'none', type: 'none' };
                if (window.Notify) Notify.success('Background Removed', 'Reverted to theme default');
            } else {
                const bg = allBgs.find(b => (bgId !== 'custom' && b.id === bgId) || (bgId === 'custom' && b.url === bgUrl));
                settings.customBackground = { ...bg };
                if (window.Notify) Notify.success('Background Applied', `Switched to ${bg.name}`);
            }

            saveSettings(settings);
            renderBackgrounds();
            syncBgAdjustments();

            const urlInput = document.getElementById('custom-bg-url');
            if (urlInput) urlInput.value = '';
        };

        const deleteBtn = btn.querySelector('.bg-preset-delete');
        if (deleteBtn) {
            deleteBtn.onclick = (e) => {
                e.stopPropagation();
                const url = deleteBtn.dataset.url;
                settings.customBackgrounds = (settings.customBackgrounds || []).filter(bg => bg.url !== url);

                if (settings.customBackground?.url === url) {
                    settings.customBackground = { id: 'none', type: 'none' };
                }

                saveSettings(settings);
                renderBackgrounds();
                if (window.Notify) Notify.success('Deleted', 'Custom background removed');
            };
        }

        const video = btn.querySelector('video');
        if (video) {
            btn.onmouseenter = () => {
                video.muted = true;
                video.volume = 0;
                video.play().catch(() => { });
            };
            btn.onmouseleave = () => {
                video.pause();
                video.currentTime = 0;
            };
        }
    });
}
renderBackgrounds();

const bgDimSlider = document.getElementById('bg-dim-slider');
const bgDimValue = document.getElementById('bg-dim-value');
const bgBlurSlider = document.getElementById('bg-blur-slider');
const bgBlurValue = document.getElementById('bg-blur-value');

function currentBgOverlay() {
    const bg = settings.customBackground;
    if (!bg || bg.id === 'none' || bg.type === 'none') return 0;
    const preset = bg.id !== 'custom' && window.SITE_CONFIG?.backgroundPresets?.find(b => b.id === bg.id);
    const overlay = (preset || bg).overlay;
    return typeof overlay === 'number' ? overlay : 0.5;
}

function syncBgAdjustments() {
    const dim = typeof settings.backgroundDim === 'number' ? settings.backgroundDim : currentBgOverlay();
    const brightness = Math.round((1 - dim) * 100);
    const blur = Number(settings.backgroundBlur) || 0;
    bgDimSlider.value = brightness;
    bgDimValue.textContent = brightness + '%';
    bgBlurSlider.value = blur;
    bgBlurValue.textContent = blur + 'px';
}

bgDimSlider.addEventListener('input', () => {
    settings.backgroundDim = Math.round((1 - bgDimSlider.value / 100) * 100) / 100;
    bgDimValue.textContent = bgDimSlider.value + '%';
    saveSettings(settings);
});
bgBlurSlider.addEventListener('input', () => {
    settings.backgroundBlur = Number(bgBlurSlider.value);
    bgBlurValue.textContent = bgBlurSlider.value + 'px';
    saveSettings(settings);
});
document.getElementById('bg-adjust-reset').onclick = () => {
    settings.backgroundDim = null;
    settings.backgroundBlur = 0;
    saveSettings(settings);
    syncBgAdjustments();
};
syncBgAdjustments();

const applyCustomBgBtn = document.getElementById('apply-custom-bg');
if (applyCustomBgBtn) {
    applyCustomBgBtn.onclick = () => {
        const urlInput = document.getElementById('custom-bg-url');
        const url = urlInput?.value?.trim();

        if (!url) {
            if (window.Notify) Notify.error('Error', 'Please enter a URL');
            return;
        }

        let type = 'image';
        const urlLower = url.toLowerCase();
        if (urlLower.match(/\.(mp4|webm|ogg|mov|m4v)$/)) {
            type = 'video';
        } else if (urlLower.match(/(youtube\.com|youtu\.be)/)) {
            type = 'youtube';
        } else if (urlLower.includes('video') || urlLower.includes('stream')) {
            type = 'video';
        }

        const objectPositionInput = document.getElementById('custom-bg-position');
        const objectPosition = objectPositionInput?.value?.trim() || null;

        const newBg = {
            id: 'custom',
            name: 'Custom',
            type: type,
            url: url,
            overlay: 0.3,
            objectPosition: objectPosition
        };

        settings.customBackgrounds = settings.customBackgrounds || [];
        if (!settings.customBackgrounds.some(b => b.url === url)) {
            settings.customBackgrounds.push(newBg);
        }

        settings.customBackground = newBg;
        saveSettings(settings);
        renderBackgrounds();
        syncBgAdjustments();
        if (window.Notify) Notify.success('Custom Background Added', 'Background saved to your library');
        urlInput.value = '';
    };
}

function renderThemes() {
  const presetsContainer = document.getElementById('themes-grid');
  if (!presetsContainer) return;

  presetsContainer.innerHTML = '';
  const presets = window.SITE_CONFIG?.themePresets || {};
  const customThemes = settings.customThemes || [];

  const currentBg = settings.background?.value || settings.background;
  const currentAccent = settings.accentColor;

  const allThemes = [...Object.entries(presets).map(([k, v]) => ({ ...v, id: k, isCustom: false })), ...customThemes.map((v, i) => ({ ...v, id: 'custom-' + i, isCustom: true }))];

  allThemes.forEach(theme => {
    const themeBg = theme.bg?.value || theme.bg;
    const isActive = themeBg === currentBg && theme.accent === currentAccent;

    const btn = document.createElement('button');
    btn.className = 'theme-card' + (isActive ? ' active' : '');
    btn.style.setProperty('--theme-accent', theme.accent);

    btn.innerHTML = `
      <span class="theme-preview" style="background:${themeBg}">
        <span class="theme-preview-accent" style="background:${theme.accent}"></span>
      </span>
      <span class="theme-name">${theme.name}</span>
    `;

        if (theme.isCustom) {
            const delBtn = document.createElement('span');
            delBtn.className = 'theme-delete-btn';
            delBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
            btn.appendChild(delBtn);
        }

        btn.onclick = (e) => {
            if (e.target.closest('.theme-delete-btn')) {
                e.preventDefault();
                e.stopPropagation();
                settings.customThemes = settings.customThemes.filter(t => t.name !== theme.name);
                saveSettings(settings);
                renderThemes();
                if (window.Notify) Notify.success('Deleted', 'Theme deleted');
                return;
            }

            let bg = theme.bg;
            if (typeof bg === 'string') bg = { type: 'color', value: bg };

            settings.background = bg;
            settings.surfaceColor = theme.surface;
            settings.surfaceHoverColor = theme.surfaceHover || theme.surface;
            settings.surfaceActiveColor = theme.surfaceActive || theme.surface;
            settings.secondaryColor = theme.secondary || theme.bg?.value || '#000';
            settings.borderColor = theme.border || 'transparent';
            settings.borderLightColor = theme.borderLight || 'transparent';
            settings.textColor = theme.text || '#fff';
            settings.textSecondaryColor = theme.textSec || 'rgba(255,255,255,0.7)';
            settings.textDimColor = theme.textDim || 'rgba(255,255,255,0.5)';
            settings.accentColor = theme.accent;
            
            settings.glassOpacity = theme.glassOpacity;
            settings.glowIntensity = theme.glowIntensity;
            settings.glowColor = theme.glowColor;
            settings.borderStyle = theme.borderStyle;

            saveSettings(settings);

            document.getElementById('bg-color').value = bg.value;
            document.getElementById('accent-color').value = theme.accent;
            document.getElementById('surface-color').value = theme.surface;
            document.getElementById('secondary-color').value = theme.secondary;
            document.getElementById('text-color').value = theme.text;
            document.getElementById('text-secondary-color').value = theme.textSec;
            document.getElementById('text-dim-color').value = theme.textDim;
            document.getElementById('surface-hover-color').value = theme.surfaceHover;
            document.getElementById('surface-active-color').value = theme.surfaceActive;
            document.getElementById('border-color').value = theme.border;
            document.getElementById('border-light-color').value = theme.borderLight;
            syncColorHex();

            if (window.Notify) Notify.success('Theme Applied', `Switched to ${theme.name} theme`);

            renderThemes();
        };

  presetsContainer.appendChild(btn);
});
}
renderThemes();

const saveThemeBtn = document.getElementById('save-theme-btn');
if (saveThemeBtn) {
    saveThemeBtn.onclick = () => {
        const name = prompt('Enter a name for your theme:');
        if (!name) return;

        const newTheme = {
            name: name,
            bg: { value: document.getElementById('bg-color').value, type: 'color' },
            accent: document.getElementById('accent-color').value,
            surface: document.getElementById('surface-color').value,
            secondary: document.getElementById('secondary-color').value,
            text: document.getElementById('text-color').value,
            textSec: document.getElementById('text-secondary-color').value,
            textDim: document.getElementById('text-dim-color').value,
            surfaceHover: document.getElementById('surface-hover-color').value,
            surfaceActive: document.getElementById('surface-active-color').value,
            border: document.getElementById('border-color').value,
            borderLight: document.getElementById('border-light-color').value
        };

        settings.customThemes = settings.customThemes || [];
        settings.customThemes.push(newTheme);
        saveSettings(settings);
        renderThemes();
        if (window.Notify) Notify.success('Theme Saved', `${name} added to presets`);
    };
}

const mods = settings.panicModifiers || window.SITE_CONFIG?.defaults?.panicModifiers || ['ctrl', 'shift'];
const key = settings.panicKey || window.SITE_CONFIG?.defaults?.panicKey || 'x';
document.getElementById('panic-key').textContent = mods.map(m => m.charAt(0).toUpperCase() + m.slice(1)).join(' + ') + ' + ' + key;

if (settings.discordWidget !== false) document.getElementById('discord-toggle').classList.add('active');
else document.getElementById('discord-toggle').classList.remove('active');
if (settings.miniplayer !== false) document.getElementById('miniplayer-toggle').classList.add('active');
else document.getElementById('miniplayer-toggle').classList.remove('active');
const musicRelayToggle = document.getElementById('music-relay-fallback-toggle');
if (musicRelayToggle) {
    const fallbackAvailable = settings.musicRelayFallbackAvailable !== false;
    musicRelayToggle.classList.toggle('active', settings.musicRelayFallback === true && fallbackAvailable);
    musicRelayToggle.classList.toggle('disabled', !fallbackAvailable);
    musicRelayToggle.style.pointerEvents = fallbackAvailable ? '' : 'none';
    musicRelayToggle.style.opacity = fallbackAvailable ? '' : '0.4';
}


if (settings.themeRotation) document.getElementById('theme-rotation-toggle').classList.add('active');
else document.getElementById('theme-rotation-toggle').classList.remove('active');
if (settings.backgroundRotation) document.getElementById('background-rotation-toggle').classList.add('active');
else document.getElementById('background-rotation-toggle').classList.remove('active');
if (settings.autoSwitchProviders !== false) document.getElementById('autoswitch-toggle').classList.add('active');
else document.getElementById('autoswitch-toggle').classList.remove('active');
if (settings.historyEnabled !== false) document.getElementById('history-toggle').classList.add('active');
else document.getElementById('history-toggle').classList.remove('active');
if (settings.offlineMode !== false) document.getElementById('offline-mode-toggle').classList.add('active');
else document.getElementById('offline-mode-toggle').classList.remove('active');
if (settings.ambianceByDefault !== false) document.getElementById('ambiance-setting-toggle').classList.add('active');
else document.getElementById('ambiance-setting-toggle').classList.remove('active');

if (settings.newsEnabled !== false) document.getElementById('news-toggle').classList.add('active');
else document.getElementById('news-toggle').classList.remove('active');

const announcementSourceSelect = document.getElementById('announcement-source-select');
if (announcementSourceSelect) announcementSourceSelect.value = settings.announcementSource || 'cdn';

if (settings.rotateCloaks) {
    document.getElementById('rotate-toggle').classList.add('active');
    document.getElementById('rotate-interval-row').style.display = 'flex';
}
document.getElementById('rotate-interval').value = settings.rotateInterval || 5;

document.getElementById('cloak-mode').onchange = e => { settings.cloakMode = e.target.value; saveSettings(settings); };

document.getElementById('bg-color').oninput = e => {
    settings.background = { type: 'color', value: e.target.value };
    saveSettings(settings);
};

const aiContextSlider = document.getElementById('ai-context-slider');
const aiContextValue = document.getElementById('ai-context-value');
if (aiContextSlider && aiContextValue) {
    const initialVal = settings.aiContextWindow || 10;
    aiContextSlider.value = initialVal;
    aiContextValue.textContent = initialVal;
    
    aiContextSlider.oninput = (e) => {
        const val = parseInt(e.target.value);
        aiContextValue.textContent = val;
        settings.aiContextWindow = val;
        saveSettings(settings);
    };
}

document.getElementById('panic-url').oninput = e => { settings.panicUrl = e.target.value; saveSettings(settings); };
document.getElementById('accent-color').oninput = e => { settings.accentColor = e.target.value; saveSettings(settings); };
document.getElementById('surface-color').oninput = e => { settings.surfaceColor = e.target.value; saveSettings(settings); };
document.getElementById('secondary-color').oninput = e => { settings.secondaryColor = e.target.value; saveSettings(settings); };
document.getElementById('text-color').oninput = e => { settings.textColor = e.target.value; saveSettings(settings); };
document.getElementById('text-secondary-color').oninput = e => { settings.textSecondaryColor = e.target.value; saveSettings(settings); };
document.getElementById('text-dim-color').oninput = e => { settings.textDimColor = e.target.value; saveSettings(settings); };
document.getElementById('surface-hover-color').oninput = e => { settings.surfaceHoverColor = e.target.value; saveSettings(settings); };
document.getElementById('surface-active-color').oninput = e => { settings.surfaceActiveColor = e.target.value; saveSettings(settings); };
document.getElementById('border-color').oninput = e => { settings.borderColor = e.target.value; saveSettings(settings); };
document.getElementById('border-light-color').oninput = e => { settings.borderLightColor = e.target.value; saveSettings(settings); };
document.getElementById('max-rating').onchange = e => { settings.maxMovieRating = e.target.value; saveSettings(settings); };
document.getElementById('discord-toggle').onclick = function () { this.classList.toggle('active'); settings.discordWidget = this.classList.contains('active'); saveSettings(settings); };
document.getElementById('miniplayer-toggle').onclick = function () { this.classList.toggle('active'); settings.miniplayer = this.classList.contains('active'); saveSettings(settings); };
if (musicRelayToggle) {
    musicRelayToggle.onclick = function () {
        if (settings.musicRelayFallbackAvailable === false) return;
        this.classList.toggle('active');
        settings.musicRelayFallback = this.classList.contains('active');
        saveSettings(settings);
    };
}


document.getElementById('theme-rotation-toggle').onclick = function () { this.classList.toggle('active'); settings.themeRotation = this.classList.contains('active'); saveSettings(settings); };
document.getElementById('autoswitch-toggle').onclick = function () { this.classList.toggle('active'); settings.autoSwitchProviders = this.classList.contains('active'); saveSettings(settings); };
document.getElementById('history-toggle').onclick = function () { this.classList.toggle('active'); settings.historyEnabled = this.classList.contains('active'); saveSettings(settings); };
document.getElementById('news-toggle').onclick = function () { this.classList.toggle('active'); settings.newsEnabled = this.classList.contains('active'); saveSettings(settings); };

const autoSearchToggle = document.getElementById('ai-search-toggle');
if (autoSearchToggle) {
    if (settings.autoSwitchSearch !== false) autoSearchToggle.classList.add('active');
    else autoSearchToggle.classList.remove('active');
    autoSearchToggle.onclick = function () { this.classList.toggle('active'); settings.autoSwitchSearch = this.classList.contains('active'); saveSettings(settings); };
}

const aiPromptInput = document.getElementById('ai-prompt-input');
const resetAiPromptBtn = document.getElementById('reset-ai-prompt');
if (aiPromptInput) {
    aiPromptInput.value = settings.aiPrompt || window.SITE_CONFIG?.ai?.defaultSystemPrompt || '';
    aiPromptInput.oninput = (e) => {
        settings.aiPrompt = e.target.value;
        saveSettings(settings);
    }
}
if (resetAiPromptBtn && aiPromptInput) {
    resetAiPromptBtn.onclick = () => {
        const defaultPrompt = window.SITE_CONFIG?.ai?.defaultSystemPrompt || '';
        aiPromptInput.value = defaultPrompt;
        settings.aiPrompt = defaultPrompt;
        saveSettings(settings);
        if (window.Notify) Notify.success('Reset', 'AI Personality reset to default');
    }
}

document.getElementById('background-rotation-toggle').onclick = function () { this.classList.toggle('active'); settings.backgroundRotation = this.classList.contains('active'); saveSettings(settings); };
document.getElementById('offline-mode-toggle').onclick = function () {
    this.classList.toggle('active');
    const enabled = this.classList.contains('active');
    settings.offlineMode = enabled;
    saveSettings(settings);

    if (!enabled && 'serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then(regs => {
            for (const reg of regs) {
                if (reg.active && reg.active.scriptURL.endsWith('/sw.js') && !reg.active.scriptURL.includes('/discover/')) {
                    reg.unregister();
                }
            }
        });
    } else if (enabled) {
        window.PhantomSW?.register();
    }

    if (window.Notify) Notify.success('Saved', 'Offline Mode ' + (enabled ? 'enabled (Requires refresh)' : 'disabled'));
};

document.getElementById('ambiance-setting-toggle').onclick = function () {
    this.classList.toggle('active');
    const enabled = this.classList.contains('active');
    settings.ambianceByDefault = enabled;
    saveSettings(settings);
    if (window.Notify) Notify.success('Saved', 'Ambiance on by Default ' + (enabled ? 'enabled' : 'disabled'));
};

if (announcementSourceSelect) {
    announcementSourceSelect.onchange = (e) => {
        settings.announcementSource = e.target.value;
        saveSettings(settings);
        if (window.Notify) Notify.success('Saved', 'Announcement source updated');
    };
}

document.getElementById('rotate-toggle').onclick = function () {
    this.classList.toggle('active');
    settings.rotateCloaks = this.classList.contains('active');
    document.getElementById('rotate-interval-row').style.display = settings.rotateCloaks ? 'flex' : 'none';
    saveSettings(settings);
};
document.getElementById('rotate-interval').onchange = e => {
    let val = parseFloat(e.target.value);
    if (val < 0.1) val = 0.1;
    if (val > 30) val = 30;
    settings.rotateInterval = val;
    saveSettings(settings);
};

let capturing = false;
const panicKeyBtn = document.getElementById('panic-key');
panicKeyBtn.onclick = () => { capturing = true; panicKeyBtn.classList.add('capturing'); panicKeyBtn.textContent = 'Press keys...'; };
document.addEventListener('keydown', e => {
    if (!capturing) return;
    e.preventDefault();
    const m = [];
    if (e.ctrlKey) m.push('ctrl');
    if (e.shiftKey) m.push('shift');
    if (e.altKey) m.push('alt');
    const k = e.key;
    if (!['Control', 'Shift', 'Alt', 'Meta'].includes(k)) {
        capturing = false;
        panicKeyBtn.classList.remove('capturing');
        panicKeyBtn.textContent = m.map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(' + ') + (m.length ? ' + ' : '') + k;
        settings.panicKey = k;
        settings.panicModifiers = m;
        saveSettings(settings);
    }
});

function renderIdentity() {
    const value = document.getElementById('identity-user-id');
    const status = document.getElementById('identity-status');
    if (!value || !status) return;
    const uid = localStorage.getItem('phantom_user_id') || '';
    if (/^\d+$/.test(uid)) {
        value.textContent = '#' + uid;
        status.textContent = 'Active on this browser';
        status.className = 'identity-status is-ready';
    } else {
        value.textContent = 'Syncing...';
        status.textContent = navigator.onLine ? 'Requesting a numeric ID...' : 'Connect to the internet to finish setup.';
        status.className = 'identity-status';
    }
}

window.addEventListener('phantom-identity-changed', renderIdentity);
window.addEventListener('storage', (event) => {
    if (event.key === 'phantom_user_id') renderIdentity();
});
renderIdentity();

let isResettingIdentity = false;
document.getElementById('reset-user-id').onclick = async (event) => {
    if (isResettingIdentity) return;
    const currentUid = localStorage.getItem('phantom_user_id') || '';
    const sid = localStorage.getItem('phantom_session_id') || '';
    if (!/^\d+$/.test(currentUid) || !sid) {
        if (window.Notify) Notify.error('Not ready', 'Wait for your user ID to finish syncing.');
        return;
    }
    if (!confirm('Get a new Phantom user ID? Your old direct messages will stay with the old ID.')) return;

    isResettingIdentity = true;
    const button = event.currentTarget;
    const originalHtml = button.innerHTML;
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Resetting...';

    try {
        const response = await fetch('https://xternal.leelive2021.workers.dev/identity/reset', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                sid,
                uid: currentUid,
                origin: window.location.hostname
            })
        });
        const data = await response.json();
        if (!response.ok || !/^\d+$/.test(String(data.assigned_uid || ''))) {
            throw new Error(data.error || 'Identity reset failed');
        }

        const nextUid = String(data.assigned_uid);
        localStorage.setItem('phantom_user_id', nextUid);
        localStorage.removeItem('phantom_sync_cache');
        if (data.identity_generation) {
            localStorage.setItem('phantom_identity_generation', String(data.identity_generation));
        }
        try {
            const chatUser = JSON.parse(localStorage.getItem('phantom_chat_user') || '{}');
            chatUser.uid = nextUid;
            localStorage.setItem('phantom_chat_user', JSON.stringify(chatUser));
        } catch {}
        window.dispatchEvent(new CustomEvent('phantom-identity-changed', {
            detail: { uid: nextUid, previousUid: currentUid, generation: data.identity_generation }
        }));
        renderIdentity();
        if (window.Notify) Notify.success('Identity reset', 'Your new user ID is #' + nextUid);
    } catch (error) {
        if (window.Notify) Notify.error('Reset failed', error.message);
        else alert(error.message);
    } finally {
        isResettingIdentity = false;
        button.disabled = false;
        button.innerHTML = originalHtml;
    }
};

let isClearing = false;
document.getElementById('clear-cache').onclick = async (e) => {
    if (isClearing) return;
    if (!confirm('Clear all cached data? This will unregister service workers and clear secondary storage.')) return;

    isClearing = true;
    const btn = e.currentTarget;
    btn.disabled = true;
    const originalHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Clearing...';

    if ('caches' in window) {
        try {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
        } catch (e) { console.error('Cache clear error:', e); }
    }

    if ('indexedDB' in window) {
        try {
            if (indexedDB.databases) {
                const dbs = await indexedDB.databases();
                for (const db of dbs) {
                    if (db.name) indexedDB.deleteDatabase(db.name);
                }
            } else {
                ['scramjet-data', 'scrambase', 'ScramjetData', 'uv-data'].forEach(name => indexedDB.deleteDatabase(name));
            }
        } catch (e) { console.error('IDB clear error:', e); }
    }

    if ('serviceWorker' in navigator) {
        try {
            const regs = await navigator.serviceWorker.getRegistrations();
            for (const reg of regs) {
                await reg.unregister();
            }
        } catch (e) { console.error('SW unregister error:', e); }
    }

    localStorage.removeItem('phantom_config_v');
    localStorage.removeItem('phantom_server_config');
    localStorage.removeItem('phantom_cache_v');
    localStorage.removeItem('phantom_settings');
    localStorage.removeItem('phantom_session_id');
    window.__phantomNoPlayerSave = true;
    ['phantom_player_state', 'mp_dismissed_track', 'mp_position'].forEach(k => localStorage.removeItem(k));

    if (window.Notify) Notify.success('Success', 'Cache cleared! Reloading...');
    else alert('Cache cleared successfully! Reloading...');

    setTimeout(() => location.reload(), 1000);
};

let isResetting = false;
document.getElementById('reset-settings').onclick = (e) => {
    if (isResetting) return;
    if (!confirm('Reset all settings?')) return;
    
    isResetting = true;
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Resetting...';

    localStorage.removeItem('phantom_settings');
    localStorage.removeItem('phantom_config_v');
    localStorage.removeItem('phantom_server_config');
    localStorage.removeItem('phantom_cache_v');
    window.__phantomNoPlayerSave = true;
    ['phantom_player_state', 'mp_dismissed_track', 'mp_position'].forEach(k => localStorage.removeItem(k));
    
    if (window.Notify) Notify.success('Success', 'Settings reset! Reloading...');
    setTimeout(() => location.reload(), 1000);
};

const perfSliderInput = document.getElementById('perf-slider-input');
const perfDesc = document.getElementById('perf-description');
const perfAutoNotice = document.getElementById('perf-auto-notice');

const perfDescriptions = {
    full: 'Full blur, motion and glow',
    balanced: 'Less blur and motion, with transitions',
    lite: 'No blur, animations or glow'
};

const modeMap = { 0: 'lite', 1: 'balanced', 2: 'full' };
const reverseModeMap = { 'lite': 0, 'balanced': 1, 'full': 2 };

function updatePerfUI(mode, isAuto = false, reason = '') {
    if (!perfSliderInput) return;
    perfSliderInput.value = reverseModeMap[mode];
    document.querySelectorAll('.perf-option').forEach(opt => {
        const on = Number(opt.dataset.level) === reverseModeMap[mode];
        opt.classList.toggle('active', on);
        opt.setAttribute('aria-checked', on);
    });
    if (perfDesc) perfDesc.textContent = perfDescriptions[mode];
    
    if (perfAutoNotice) perfAutoNotice.hidden = !isAuto;
}

if (perfSliderInput) {
    const userMode = window.Settings?.get('performanceMode');
    const autoResult = window.Settings?.detectOptimalPerformance ? window.Settings.detectOptimalPerformance() : { mode: 'full', reason: 'system hardware' };
    const activePerfMode = userMode || autoResult.mode;
    
    updatePerfUI(activePerfMode, !userMode, autoResult.reason);
    
    perfSliderInput.addEventListener('input', (e) => {
        const mode = modeMap[e.target.value];
        settings.performanceMode = mode;
        saveSettings(settings);
        updatePerfUI(mode, false);
    });

    document.querySelectorAll('.perf-option').forEach(opt => {
        opt.addEventListener('click', () => {
            perfSliderInput.value = opt.dataset.level;
            perfSliderInput.dispatchEvent(new Event('input'));
        });
    });
}

function syncColorHex() {
    document.querySelectorAll('.color-row').forEach(swatch => {
        const input = swatch.querySelector('input');
        const hex = swatch.querySelector('.color-hex');
        if (input && hex) hex.textContent = input.value;
    });
}
document.querySelectorAll('.color-row input').forEach(input => input.addEventListener('input', syncColorHex));
syncColorHex();

document.querySelectorAll('.settings-page .toggle').forEach(toggle => {
    toggle.setAttribute('role', 'switch');
    toggle.tabIndex = 0;
    const label = toggle.closest('.setting-row')?.querySelector('.setting-label')?.textContent.trim();
    if (label) toggle.setAttribute('aria-label', label);
    const sync = () => toggle.setAttribute('aria-checked', toggle.classList.contains('active'));
    sync();
    new MutationObserver(sync).observe(toggle, { attributes: true, attributeFilter: ['class'] });
    toggle.addEventListener('keydown', e => {
        if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            toggle.click();
        }
    });
});

const settingsSearch = document.getElementById('settings-search');
if (settingsSearch) {
    const container = document.querySelector('.settings-container');
    const emptyState = document.getElementById('settings-search-empty');
    settingsSearch.addEventListener('input', () => {
        const q = settingsSearch.value.trim().toLowerCase();
        container.classList.toggle('is-searching', !!q);
        let hits = 0;
        document.querySelectorAll('.settings-section').forEach(section => {
            const title = section.closest('.settings-panel').querySelector('.panel-title').textContent;
            const match = !q || `${title} ${section.textContent}`.toLowerCase().includes(q);
            section.classList.toggle('search-hidden', !match);
            if (q && match) hits++;
        });
        document.querySelectorAll('.settings-panel').forEach(panel => {
            panel.classList.toggle('search-empty', !!q && !panel.querySelector('.settings-section:not(.search-hidden)'));
        });
        if (emptyState) emptyState.hidden = !q || hits > 0;
    });
}
