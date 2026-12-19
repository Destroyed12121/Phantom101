
const LRC_LYRIC_EP = "https://musicsearch.leelive2021.workers.dev/lyrics";
const SEARCH_EP = "https://musicsearch.leelive2021.workers.dev/?term=";

let isPlaying = false;
let currentTrack = null;
let currentPlaylist = [];
let originalPlaylist = [];
let currentIndex = -1;
let isShuffled = false;
let isRadioMode = (window.Settings ? window.Settings.get('radioMode') : localStorage.getItem('phantom_radio_mode')) === 'true';
let isRepeat = false;

let playlists = JSON.parse(localStorage.getItem('phantom_playlists')) || [];
if (!playlists.some(p => p.name === 'Favorites')) {
    playlists.unshift({ name: 'Favorites', songs: [] });
}
let searchTimeout;
let isMuted = false;
let lastVolume = (window.Settings ? window.Settings.get('volume') : parseInt(localStorage.getItem('phantom_last_volume'))) || 100;
let syncTimer = null;
let recentlyPlayed = JSON.parse(localStorage.getItem('phantom_music_recent')) || [];
let lastLyricInteraction = 0;
let nextTrackReady = false;
let nextTrackData = null;
let lastActiveLine = null;

const $ = id => document.getElementById(id);
const searchInput = $('searchInput');
const searchResults = $('searchResults');
const trackTitle = $('trackTitle');
const trackArtist = $('trackArtist');
const albumCover = $('albumCover');
const albumPlaceholder = $('albumPlaceholder');
const playPauseBtn = $('playPauseBtn');
const progressBar = $('progressBar');
const progressFill = $('progressFill');
const currentTimeEl = $('currentTime');
const totalTimeEl = $('totalTime');
const volumeBar = $('volumeBar');
const volumeFill = $('volumeFill');
const volumeBtn = $('volumeBtn');
const shuffleBtn = $('shuffleBtn');
const repeatBtn = $('repeatBtn');
const likeBtn = $('likeBtn');
const radioBtn = $('radioBtn');
const radioBadge = $('radioBadge');
const lyricsContent = $('lyricsContent');
const sidebar = $('sidebar');
const mobileMenuBtn = $('mobileMenuBtn');
const closeSidebar = $('closeSidebar');
const likedCount = $('likedCount');
const recentCount = $('recentCount');

const esc = s => window.PhantomUtils?.escapeHtml?.(s)
    ?? String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const formatTime = s => window.PhantomUtils?.formatTime(s) || (isNaN(s) ? '0:00' : `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`);
const notify = (type, title, msg) => {
    if (typeof Notify !== 'undefined' && Notify[type]) {
        Notify[type](title, msg);
    } else {
        console.log(`[${type}] ${title}: ${msg}`);
    }
};

document.addEventListener('DOMContentLoaded', () => {
    updateRadioUI();
    loadPlaylists();
    renderRecentSongs();

    searchInput.addEventListener('input', handleSearchInput);
    searchInput.addEventListener('blur', () => {
        setTimeout(() => searchResults.classList.remove('show'), 250);
    });
    searchInput.addEventListener('focus', () => {
        if (searchInput.value.trim().length >= 2) {
            searchResults.classList.add('show');
        }
    });

    playPauseBtn.addEventListener('click', togglePlayback);
    $('nextBtn').addEventListener('click', () => window.AudioEngine?.next?.());
    $('prevBtn').addEventListener('click', () => window.AudioEngine?.prev?.());
    shuffleBtn.addEventListener('click', toggleShuffle);
    repeatBtn.addEventListener('click', toggleRepeat);
    radioBtn.addEventListener('click', toggleRadioMode);
    likeBtn.addEventListener('click', () => { if (currentTrack) toggleFavorite(currentTrack); });

    volumeBar.addEventListener('click', handleVolumeClick);
    volumeBtn.addEventListener('click', toggleMute);
    progressBar.addEventListener('click', handleSeek);

    $('likedPlaylist')?.addEventListener('click', () => {
        const songs = $('likedSongs');
        if (songs) {
            songs.classList.toggle('show');
            const icon = $('likedPlaylist').querySelector('.playlist-expand');
            if (icon) icon.classList.toggle('expanded', songs.classList.contains('show'));
        }
    });
    $('recentPlaylist')?.addEventListener('click', () => {
        const songs = $('recentSongs');
        if (songs) {
            songs.classList.toggle('show');
            const icon = $('recentPlaylist').querySelector('.playlist-expand');
            if (icon) icon.classList.toggle('expanded', songs.classList.contains('show'));
        }
    });


    $('addToPlaylistBtn')?.addEventListener('click', (e) => {
        if (currentTrack) {
            showAddToPlaylistMenu(e.currentTarget);
        }
    });

    mobileMenuBtn?.addEventListener('click', () => sidebar.classList.add('mobile-open'));
    closeSidebar?.addEventListener('click', () => sidebar.classList.remove('mobile-open'));

    setVolumeUI(lastVolume);

    lyricsContent?.addEventListener('wheel', () => lastLyricInteraction = Date.now(), { passive: true });
    lyricsContent?.addEventListener('touchstart', () => lastLyricInteraction = Date.now(), { passive: true });
    lyricsContent?.addEventListener('mousedown', () => lastLyricInteraction = Date.now());
    $('addPlaylistBtn')?.addEventListener('click', showNewPlaylistPrompt);
    $('cancelPlaylist')?.addEventListener('click', () => $('playlistModal')?.classList.remove('show'));
    $('cancelPlaylistIcon')?.addEventListener('click', () => $('playlistModal')?.classList.remove('show'));
    $('confirmPlaylist')?.addEventListener('click', createNewPlaylist);


    startSyncTimer();

    const syncWithAE = () => {
        if (window.AudioEngine) {
            const data = window.AudioEngine.state;
            if (data) {
                isPlaying = data.isPlaying;
                isRadioMode = !!data.radioMode;
                isShuffled = !!data.shuffleMode;
                isRepeat = !!data.repeatMode;
                if (data.currentTrack) {
                    currentTrack = {
                        title: data.currentTrack.trackName,
                        artist: data.currentTrack.artistName,
                        artwork: data.currentTrack.artworkUrl100,
                        genre: data.currentTrack.genre,
                        previewUrl: data.currentTrack.previewUrl
                    };
                    updateTrackUI();
                }
                updatePlayBtn();
                updateRadioUI();
                shuffleBtn?.classList.toggle('active', isShuffled);
                repeatBtn?.classList.toggle('active', isRepeat);
                updateProgressLocal(data.currentTime, data.duration);
            }
        }
    };

    window.addEventListener('phantom-audio-update', (e) => {
        const data = e.detail;
        if (!data) return;
        isPlaying = data.isPlaying;
        isRadioMode = !!data.radioMode;
        isShuffled = !!data.shuffleMode;
        isRepeat = !!data.repeatMode;
        if (data.currentTrack) {
            if (!currentTrack || currentTrack.title !== data.currentTrack.trackName) {
                currentTrack = {
                    title: data.currentTrack.trackName,
                    artist: data.currentTrack.artistName,
                    artwork: data.currentTrack.artworkUrl100,
                    genre: data.currentTrack.genre,
                    previewUrl: data.currentTrack.previewUrl
                };
                updateTrackUI();
            }
        }

        updatePlayBtn();
        updateRadioUI();
        shuffleBtn?.classList.toggle('active', isShuffled);
        repeatBtn?.classList.toggle('active', isRepeat);
        updateProgressLocal(data.currentTime, data.duration);

    });

    window.addEventListener('phantom-audio-ready', syncWithAE);
    syncWithAE();

    if (window.YouTubeHelper && window.YouTubeHelper.ensureApi) {
        window.YouTubeHelper.ensureApi();
    } else if (!window.YT) {
        const tag = document.createElement('script');
        tag.src = "https://www.youtube.com/iframe_api";
        const firstScriptTag = document.getElementsByTagName('script')[0];
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
    }
});

function showNewPlaylistPrompt() {
    const modal = $('playlistModal');
    if (modal) {
        modal.classList.add('show');
        const input = $('playlistNameInput');
        if (input) {
            input.value = '';
            input.focus();
        }
    } else {
        showInlineNameModal('New playlist', '', (name) => {
            if (!name || getPlaylist(name)) {
                if (name) notify('warning', 'Playlist', 'Already exists');
                return;
            }
            playlists.push({ name, songs: [] });
            savePlaylists();
            loadPlaylists();
            notify('success', 'Playlist', `Created "${name}"`);
        });
    }
}

function ensureInlineNameModal() {
    let overlay = $('inlineNameModal');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'inlineNameModal';
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="inlineNameTitle">
            <div class="modal-header">
                <div class="modal-title" id="inlineNameTitle">Name</div>
                <button class="modal-close" id="inlineNameCancelIcon" type="button" aria-label="Cancel"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="modal-body">
                <input type="text" class="input" id="inlineNameInput" placeholder="Name" maxlength="60">
            </div>
            <div class="modal-footer">
                <button class="btn" id="inlineNameCancel" type="button">Cancel</button>
                <button class="btn btn-primary" id="inlineNameConfirm" type="button">Save</button>
            </div>
        </div>`;
    document.body.appendChild(overlay);
    return overlay;
}

function showInlineNameModal(title, initialValue, onConfirm, options = {}) {
    const overlay = ensureInlineNameModal();
    const titleEl = overlay.querySelector('#inlineNameTitle');
    const input = overlay.querySelector('#inlineNameInput');
    if (titleEl) titleEl.textContent = title || 'Name';
    if (input) {
        input.value = initialValue || '';
        input.placeholder = options.placeholder || 'Name';
    }
    const close = () => overlay.classList.remove('show');
    overlay.querySelector('#inlineNameCancel').onclick = close;
    overlay.querySelector('#inlineNameCancelIcon').onclick = close;
    overlay.onclick = (e) => { if (e.target === overlay) close(); };
    overlay.querySelector('#inlineNameConfirm').onclick = () => {
        const value = (input?.value || '').trim();
        close();
        onConfirm(value);
    };
    overlay.classList.add('show');
    setTimeout(() => input?.focus(), 50);
}


function handleSearchInput() {
    clearTimeout(searchTimeout);
    const query = searchInput.value.trim();

    if (query.length < 2) {
        searchResults.classList.remove('show');
        return;
    }

    searchResults.innerHTML = '<div class="loading-text"><i class="fa-solid fa-spinner fa-spin"></i> Searching...</div>';
    searchResults.classList.add('show');

    searchTimeout = setTimeout(() => {
        const url = `${SEARCH_EP}${encodeURIComponent(query)}&media=music&limit=20`;
        fetch(url)
            .then(res => res.json())
            .then(data => {
                if (data.error && !(data.results || []).length) {
                    searchResults.innerHTML = '<div class="loading-text">Search is unavailable right now. Try again in a moment.</div>';
                    return;
                }
                displayResults(data.results || []);
            })
            .catch(err => {
                console.error("Search failed:", err);
                searchResults.innerHTML = '<div class="loading-text">Search failed.</div>';
            });
    }, 400);
}

function displayResults(results) {
    if (!results.length) {
        searchResults.innerHTML = '<div class="loading-text">No results found.</div>';
        return;
    }

    const favs = getPlaylist('Favorites')?.songs || [];
    const isFav = (item) => favs.some(f =>
        f.trackName?.toLowerCase() === item.trackName?.toLowerCase() &&
        f.artistName?.toLowerCase() === item.artistName?.toLowerCase()
    );

    searchResults.innerHTML = results.map((item, idx) => {
        const art = item.artworkUrl100?.replace('100x100', '300x300') || '';
        const liked = isFav(item);

        return `
            <div class="result-item" data-idx="${idx}">
                <img class="result-img" src="${art}" loading="lazy" decoding="async" onerror="this.style.display='none'">
                <div class="result-info" onclick="handleResultClick(${idx})">
                    <div class="result-title">${esc(item.trackName)}</div>
                    <div class="result-artist">${esc(item.artistName)}</div>
                </div>
                <div class="result-actions">
                    <button class="result-action" onclick="event.stopPropagation(); addSearchResultToPlaylist(${idx})"><i class="fa-solid fa-plus"></i></button>
                    <button class="result-action" onclick="event.stopPropagation(); toggleSearchFavorite(${idx})">
                        <i class="fa-${liked ? 'solid' : 'regular'} fa-heart ${liked ? 'liked' : ''}"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');

    window._searchResults = results;
}

window.handleResultClick = (idx) => {
    const results = window._searchResults || [];
    if (results[idx]) {
        const item = results[idx];
        const song = {
            trackName: item.trackName,
            artistName: item.artistName,
            artworkUrl100: item.artworkUrl100,
            genre: item.primaryGenreName || '',
            previewUrl: item.previewUrl || ''
        };
        playSongWithContext(song, [song], 0);
        searchResults.classList.remove('show');
        searchInput.value = '';
    }
};

window.toggleSearchFavorite = (idx) => {
    const results = window._searchResults || [];
    if (results[idx]) {
        const item = results[idx];
        toggleFavorite({
            trackName: item.trackName,
            artistName: item.artistName,
            artworkUrl100: item.artworkUrl100,
            genre: item.primaryGenreName || '',
            previewUrl: item.previewUrl || ''
        });
        displayResults(results);
    }
};

window.addSearchResultToPlaylist = (idx) => {
    const results = window._searchResults || [];
    if (results[idx]) {
        const item = results[idx];
        const song = {
            trackName: item.trackName,
            artistName: item.artistName,
            artworkUrl100: item.artworkUrl100,
            genre: item.primaryGenreName || '',
            previewUrl: item.previewUrl || ''
        };

        const customPlaylists = playlists.filter(p => p.name !== 'Favorites');
        if (customPlaylists.length === 0) {
            notify('info', 'Playlists', 'Create a playlist first');
            return;
        }

        const names = customPlaylists.map(p => p.name).join(', ');
        showInlineNameModal('Add to playlist', '', (plName) => {
            if (!plName) return;
            const pl = getPlaylist(plName);
            if (pl) {
                if (!pl.songs.some(s => s.trackName?.toLowerCase() === song.trackName?.toLowerCase())) {
                    pl.songs.push(song);
                    savePlaylists();
                    loadPlaylists();
                    notify('success', 'Added', `Added to ${plName}`);
                } else {
                    notify('warning', 'Exists', 'Song already in playlist');
                }
            } else {
                notify('error', 'Not Found', `No playlist named "${plName}". Available: ${names}`);
            }
        }, { placeholder: `Playlist name (${names})` });
    }
};

function playSongWithContext(song, playlist, index) {
    currentPlaylist = [...playlist];
    originalPlaylist = [...playlist];
    playSong(song.trackName, song.artistName, song.artworkUrl100, song.genre, song.previewUrl, index);
}

function playSong(title, artist, artwork, genre = '', previewUrl = '', index = -1) {
    console.log('Playing:', title, 'by', artist);

    currentTrack = { title, artist, artwork, genre, previewUrl };
    updateTrackUI();
    addToRecentlyPlayed({ trackName: title, artistName: artist, artworkUrl100: artwork, genre, previewUrl });

    if (index !== -1) currentIndex = index;

    isPlaying = true;
    updatePlayBtn();

    if (window.AudioEngine) {
        window.AudioEngine.play({
            trackName: title,
            artistName: artist,
            artworkUrl100: artwork,
            genre: genre,
            previewUrl: previewUrl
        }, currentPlaylist);
    }
}

function updateTrackUI() {
    if (!currentTrack) return;
    const { title, artist, artwork } = currentTrack;
    trackTitle.textContent = title;
    trackArtist.textContent = artist;

    albumCover.src = '';
    if (artwork) {
        albumCover.src = artwork.replace('100x100', '600x600');
        albumCover.style.display = 'block';
        albumPlaceholder.style.display = 'none';
    } else {
        albumCover.style.display = 'none';
        albumPlaceholder.style.display = 'block';
    }

    updateLikeBtn();
    fetchLyrics(artist, title);
    
    nextTrackReady = false;
    nextTrackData = null;
}

function togglePlayback() {
    if (!currentTrack) return;

    if (window.AudioEngine) {
        const aeIsPlaying = window.AudioEngine.state.isPlaying;
        if (aeIsPlaying) window.AudioEngine.pause();
        else window.AudioEngine.play();
    }
}


let radioFetching = false;
async function startRadio() {
    if (currentPlaylist.length > 0 && currentIndex >= currentPlaylist.length - 1) {
        isPlaying = false;
        updatePlayBtn();
    }
}

function toggleRadioMode() {
    if (window.AudioEngine) {
        window.AudioEngine.toggleRadio();
        return;
    }
    isRadioMode = !isRadioMode;
    if (window.Settings) {
        window.Settings.set('radioMode', isRadioMode.toString());
    } else {
        localStorage.setItem('phantom_radio_mode', isRadioMode.toString());
    }
    updateRadioUI();
    notify('info', 'Radio', isRadioMode ? 'Enabled' : 'Disabled');
    if (isRadioMode) startRadio();
}

function updateRadioUI() {
    radioBtn?.classList.toggle('active', isRadioMode);
    radioBadge?.classList.toggle('show', isRadioMode);
}

async function preFetchNext() {
    if (nextTrackReady || currentIndex >= currentPlaylist.length - 1) return;
    
    const nextIdx = currentIndex + 1;
    const next = currentPlaylist[nextIdx];
    if (!next) return;
    
    console.log('[Buffering] Pre-fetching:', next.trackName);

    const source = window.AudioEngine?.state.source || 'youtube';
    if ((source === 'youtube' || source === 'youtube-relay') && window.YouTubeHelper) {
        try {
            const videoId = await window.YouTubeHelper.lookupId(`${next.trackName} ${next.artistName} audio`);
            if (videoId) console.log('[Buffering] YT ID resolved:', videoId);
        } catch (e) { console.warn('[Buffering] YT Pre-fetch failed', e); }
    }
    
    nextTrackReady = true;
}

function fetchLyrics(artist, title) {
    lyricsContent.innerHTML = '<div class="lyrics-line">Loading...</div>';

    const cacheKey = `lyrics_v1_${artist}_${title}`.toLowerCase();
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
        try {
            renderLyrics(JSON.parse(cached));
            return;
        } catch (e) { localStorage.removeItem(cacheKey); }
    }

    const url = `${LRC_LYRIC_EP}?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(title)}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    fetch(url, { signal: controller.signal })
        .then(r => r.json())
        .then(data => {
            clearTimeout(timeoutId);
            if (data.syncedLyrics) {
                const parsed = parseLRC(data.syncedLyrics);
                localStorage.setItem(cacheKey, JSON.stringify(parsed));
                renderLyrics(parsed);
            } else if (data.plainLyrics) {
                lyricsContent.innerHTML = data.plainLyrics.replace(/\n/g, '<br>');
            } else {
                lyricsContent.innerHTML = '<div class="lyrics-line">Lyrics not found</div>';
            }
        })
        .catch(() => {
            clearTimeout(timeoutId);
            lyricsContent.innerHTML = '<div class="lyrics-line">Lyrics not found</div>';
        });
}

function parseLRC(lrc) {
    const lines = [];
    const rx = /\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)/g;
    let m;
    while ((m = rx.exec(lrc)) !== null) {
        const time = parseInt(m[1]) * 60 + parseInt(m[2]) + parseInt(m[3].padEnd(3, '0')) / 1000;
        lines.push({ time, text: m[4].trim() });
    }
    return lines;
}

function renderLyrics(lines) {
    lyricsContent.innerHTML = lines.map((l, i) =>
        `<div class="lyrics-line" data-time="${l.time}" onclick="seekTo(${l.time})">${esc(l.text)}</div>`
    ).join('');
    lastActiveLine = null;
    lyricsContent.scrollTo({ top: 0 });
}

window.seekTo = (time) => {
    try {
        if (window.AudioEngine) {
            window.AudioEngine.seek(time);
        }
    } catch (e) { }
};

function startSyncTimer() {
    if (syncTimer) clearInterval(syncTimer);
    syncTimer = setInterval(updateProgress, 100);
}

function updateProgress() {
    if (window.AudioEngine && window.AudioEngine.state.currentTrack) return;
}

function updateProgressLocal(curr, dur) {
    if (dur > 0 && !isNaN(dur)) {
        progressFill.style.width = `${(curr / dur) * 100}%`;
        currentTimeEl.textContent = formatTime(curr);
        totalTimeEl.textContent = formatTime(dur);

        if (dur - curr < 20) {
            preFetchNext();
        }
        
        if (isRadioMode && (currentPlaylist.length - currentIndex < 3)) {
            startRadio();
        }

        const lines = document.querySelectorAll('.lyrics-line[data-time]');
        let activeIdx = -1;

        for (let i = 0; i < lines.length; i++) {
            const t = parseFloat(lines[i].dataset.time);
            if (curr >= t) {
                activeIdx = i;
            } else {
                break;
            }
        }

        if (activeIdx !== -1) {
            const activeLine = lines[activeIdx];

            if (activeLine !== lastActiveLine) {
                lines.forEach((l, i) => {
                    l.classList.remove('active');
                    if (i < activeIdx) {
                        l.classList.add('past');
                    } else {
                        l.classList.remove('past');
                    }
                });

                activeLine.classList.add('active');
                activeLine.classList.remove('past');
                lastActiveLine = activeLine;

                const now = Date.now();
                const allowAutoScroll = (now - lastLyricInteraction > 3000);

                if (allowAutoScroll) {
                    const containerRect = lyricsContent.getBoundingClientRect();
                    const lineRect = activeLine.getBoundingClientRect();
                    const relativeTop = lineRect.top - containerRect.top;
                    const containerMidpoint = lyricsContent.offsetHeight / 2;
                    const lineMidpoint = activeLine.offsetHeight / 2;
                    const currentScroll = lyricsContent.scrollTop;
                    const targetScroll = currentScroll + relativeTop - containerMidpoint + lineMidpoint;

                    lyricsContent.scrollTo({ top: targetScroll, behavior: 'smooth' });
                }
            }
        } else if (lastActiveLine !== null) {
            lines.forEach(l => l.classList.remove('active', 'past'));
            lastActiveLine = null;
            const now = Date.now();
            if (curr < 1 && (now - lastLyricInteraction > 10000)) {
                lyricsContent.scrollTo({ top: 0, behavior: 'smooth' });
            }
        }
    }
}

function toggleShuffle() {
    if (window.AudioEngine) {
        window.AudioEngine.toggleShuffle();
        return;
    }
}

function toggleRepeat() {
    if (window.AudioEngine) {
        window.AudioEngine.toggleRepeat();
        return;
    }
}

function handleSeek(e) {
    const rect = progressBar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));

    try {
        if (window.AudioEngine && window.AudioEngine.state.duration > 0) {
            const seekTime = pct * window.AudioEngine.state.duration;
            window.AudioEngine.seek(seekTime);
            return;
        }

    } catch (e) { }
}

function toggleMute() {
    isMuted = !isMuted;
    const vol = isMuted ? 0 : lastVolume;

    window.AudioEngine?.setVolume?.(vol);

    setVolumeUI(vol);
}

function handleVolumeClick(e) {
    const rect = volumeBar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const vol = Math.round(pct * 100);

    if (vol > 0) {
        lastVolume = vol;
        isMuted = false;
    } else {
        isMuted = true;
    }

    if (window.Settings) {
        window.Settings.set('volume', lastVolume);
    } else {
        localStorage.setItem('phantom_last_volume', lastVolume);
    }
    setVolumeUI(vol);

    window.AudioEngine?.setVolume?.(vol);
}

function setVolumeUI(vol) {
    volumeFill.style.width = `${vol}%`;
    const icon = vol === 0 ? 'fa-volume-xmark' : vol < 50 ? 'fa-volume-low' : 'fa-volume-high';
    volumeBtn.querySelector('i').className = `fa-solid ${icon}`;
}

function updatePlayBtn() {
    playPauseBtn.querySelector('i').className = isPlaying ? 'fa-solid fa-pause' : 'fa-solid fa-play';
}

function getPlaylist(name) {
    return playlists.find(p => p.name === name);
}

function loadPlaylists() {
    const fav = getPlaylist('Favorites');

    if (fav && $('likedSongs')) {
        $('likedSongs').innerHTML = fav.songs.slice(0, 50).map((s, i) => renderMiniSong(s, 'Favorites', i)).join('');
        if (likedCount) likedCount.textContent = `${fav.songs.length} songs`;
    }

    const customContainer = $('customPlaylists');
    if (customContainer) {
        const custom = playlists.filter(p => p.name !== 'Favorites');
        customContainer.innerHTML = custom.map(p => `
            <div class="playlist-item" onclick="toggleCustomPlaylist(${JSON.stringify(p.name).replace(/</g, '\\u003c')})">
                <div class="playlist-icon"><i class="fa-solid fa-list"></i></div>
                <div class="playlist-info">
                    <div class="playlist-name">${esc(p.name)} <i class="fa-solid fa-chevron-down playlist-expand"></i></div>
                    <div class="playlist-count">${p.songs.length} songs</div>
                </div>
                <i class="fa-solid fa-trash" style="margin-left:auto; opacity:0.5; cursor:pointer; font-size:12px;" onclick="event.stopPropagation(); deletePlaylist(${JSON.stringify(p.name).replace(/</g, '\\u003c')})"></i>
            </div>
            <div class="playlist-songs" id="pl-${esc(p.name)}">
                ${p.songs.map((s, i) => renderMiniSong(s, p.name, i)).join('')}
            </div>
        `).join('');
    }
}

window.toggleCustomPlaylist = (name) => {
    const el = document.getElementById(`pl-${name}`);
    if (el) {
        el.classList.toggle('show');
    }
};

window.deletePlaylist = (name) => {
    showInlineConfirmModal(`Delete "${name}"?`, 'Playlists are removed locally only.', () => {
        playlists = playlists.filter(p => p.name !== name);
        savePlaylists();
        loadPlaylists();
        notify('info', 'Deleted', name);
    });
};

function ensureInlineConfirmModal() {
    let overlay = $('inlineConfirmModal');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'inlineConfirmModal';
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="inlineConfirmTitle">
            <div class="modal-header">
                <div class="modal-title" id="inlineConfirmTitle">Confirm</div>
                <button class="modal-close" id="inlineConfirmCancelIcon" type="button" aria-label="Cancel"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="modal-body"><p id="inlineConfirmText" style="margin:0;color:var(--text-secondary,#a1a1aa);"></p></div>
            <div class="modal-footer">
                <button class="btn" id="inlineConfirmCancel" type="button">Cancel</button>
                <button class="btn btn-primary" id="inlineConfirmOk" type="button">Delete</button>
            </div>
        </div>`;
    document.body.appendChild(overlay);
    return overlay;
}

function showInlineConfirmModal(title, detail, onConfirm) {
    const overlay = ensureInlineConfirmModal();
    overlay.querySelector('#inlineConfirmTitle').textContent = title || 'Confirm';
    overlay.querySelector('#inlineConfirmText').textContent = detail || '';
    const close = () => overlay.classList.remove('show');
    overlay.querySelector('#inlineConfirmCancel').onclick = close;
    overlay.querySelector('#inlineConfirmCancelIcon').onclick = close;
    overlay.onclick = (e) => { if (e.target === overlay) close(); };
    overlay.querySelector('#inlineConfirmOk').onclick = () => { close(); onConfirm(); };
    overlay.classList.add('show');
}

function renderMiniSong(s, playlistName, index) {
    if (window.SongRow) {
        return window.SongRow.render(s, `playPlaylistSong("${String(playlistName).replace(/"/g, '&quot;')}", ${index})`);
    }
    return `
        <div class="playlist-song" onclick='playPlaylistSong("${esc(playlistName)}", ${index})'>
            <img src="${s.artworkUrl100 || ''}" onerror="this.style.display='none'">
            <div class="playlist-song-info">
                <div class="playlist-song-title">${esc(s.trackName || '')}</div>
                <div class="playlist-song-artist">${esc(s.artistName || '')}</div>
            </div>
        </div>
    `;
}

window.playPlaylistSong = (plName, index) => {
    const pl = getPlaylist(plName);
    if (pl && pl.songs[index]) {
        playSongWithContext(pl.songs[index], pl.songs, index);
    }
};

function toggleFavorite(song) {
    const fav = getPlaylist('Favorites');
    if (!fav) return;

    const trackName = song.trackName || song.title;
    const artistName = song.artistName || song.artist;

    const idx = fav.songs.findIndex(s =>
        s.trackName?.toLowerCase() === trackName?.toLowerCase() &&
        s.artistName?.toLowerCase() === artistName?.toLowerCase()
    );

    if (idx >= 0) {
        fav.songs.splice(idx, 1);
        notify('info', 'Favorites', 'Removed');
    } else {
        fav.songs.push({
            trackName: trackName,
            artistName: artistName,
            artworkUrl100: song.artworkUrl100 || song.artwork || '',
            genre: song.genre || '',
            previewUrl: song.previewUrl || ''
        });
        notify('success', 'Favorites', 'Added');
    }
    savePlaylists();
    loadPlaylists();
    updateLikeBtn();
}

function showAddToPlaylistMenu(btn) {
    if (!currentTrack) return;

    const custom = playlists.filter(p => p.name !== 'Favorites');
    if (custom.length === 0) {
        notify('info', 'Playlists', 'Create a playlist first');
        return;
    }

    const names = custom.map(p => p.name).join(', ');
    showInlineNameModal('Add to playlist', '', (plName) => {
        if (!plName) return;
        const pl = getPlaylist(plName);
        if (pl) {
            const song = {
                trackName: currentTrack.title,
                artistName: currentTrack.artist,
                artworkUrl100: currentTrack.artwork || '',
                genre: currentTrack.genre || '',
                previewUrl: currentTrack.previewUrl || ''
            };

            if (!pl.songs.some(s => s.trackName?.toLowerCase() === song.trackName?.toLowerCase() && s.artistName?.toLowerCase() === song.artistName?.toLowerCase())) {
                pl.songs.push(song);
                savePlaylists();
                loadPlaylists();
                notify('success', 'Added', `Added to ${plName}`);
            } else {
                notify('warning', 'Exists', 'Song already in playlist');
            }
        } else {
            notify('error', 'Not Found', `No playlist named "${plName}". Available: ${names}`);
        }
    }, { placeholder: `Playlist name (${names})` });
}

function savePlaylists() {
    localStorage.setItem('phantom_playlists', JSON.stringify(playlists));
}

function createNewPlaylist() {
    const input = $('playlistNameInput');
    const name = input?.value?.trim();
    if (name && !getPlaylist(name)) {
        playlists.push({ name, songs: [] });
        savePlaylists();
        loadPlaylists();
        notify('success', 'Created', name);
    }
    $('playlistModal')?.classList.remove('show');
    if (input) input.value = '';
}

function updateLikeBtn() {
    if (!currentTrack) return;
    const fav = getPlaylist('Favorites');
    if (!fav) return;

    const isFav = fav.songs.some(s =>
        s.trackName?.toLowerCase() === currentTrack.title?.toLowerCase() &&
        s.artistName?.toLowerCase() === currentTrack.artist?.toLowerCase()
    );
    likeBtn.querySelector('i').className = `fa-${isFav ? 'solid' : 'regular'} fa-heart`;
    likeBtn.classList.toggle('active', isFav);
}

function addToRecentlyPlayed(song) {
    if (!song || !song.trackName) return;

    recentlyPlayed = recentlyPlayed.filter(s =>
        !(s.trackName?.toLowerCase() === song.trackName?.toLowerCase() &&
            s.artistName?.toLowerCase() === song.artistName?.toLowerCase())
    );

    recentlyPlayed.unshift({
        trackName: song.trackName,
        artistName: song.artistName,
        artworkUrl100: song.artworkUrl100 || '',
        genre: song.genre || '',
        previewUrl: song.previewUrl || ''
    });

    if (recentlyPlayed.length > 50) {
        recentlyPlayed = recentlyPlayed.slice(0, 50);
    }

    localStorage.setItem('phantom_music_recent', JSON.stringify(recentlyPlayed));
    renderRecentSongs();
}

function renderRecentSongs() {
    const container = $('recentSongs');
    if (!container) return;

    if (recentlyPlayed.length === 0) {
        container.innerHTML = '<div class="playlist-song empty" style="opacity:0.5; padding:8px 12px;">No recent tracks</div>';
        if (recentCount) recentCount.textContent = '0 songs';
        return;
    }

    if (window.SongRow) {
        container.innerHTML = '';
        recentlyPlayed.slice(0, 20).forEach((s, i) => {
            const host = document.createElement('div');
            host.innerHTML = window.SongRow.render(s, '');
            const row = host.firstElementChild;
            if (row) {
                row.addEventListener('click', () => window.playRecentSong(i));
                container.appendChild(row);
            }
        });
    } else {
        container.innerHTML = recentlyPlayed.slice(0, 20).map((s, i) => `
            <div class="playlist-song" onclick='playRecentSong(${i})'>
                <img src="${s.artworkUrl100 || ''}" onerror="this.style.display='none'">
                <div class="playlist-song-info">
                    <div class="playlist-song-title">${esc(s.trackName || '')}</div>
                    <div class="playlist-song-artist">${esc(s.artistName || '')}</div>
                </div>
            </div>
        `).join('');
    }

    if (recentCount) recentCount.textContent = `${recentlyPlayed.length} song${recentlyPlayed.length !== 1 ? 's' : ''}`;
}

window.playRecentSong = (index) => {
    if (recentlyPlayed[index]) {
        playSongWithContext(recentlyPlayed[index], recentlyPlayed, index);
    }
};
