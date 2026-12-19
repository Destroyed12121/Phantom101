// Playback chain per track: YouTube embed (up to MAX_CANDIDATES search hits) -> Fern relay
// (only if a Fern Wisp is configured) -> 30s preview MP3 from the musicsearch worker.
const AUDIO_ENGINE_CFG = {
    ytSearch: 'https://ytsearch.leelive2021.workers.dev/',
    musicSearch: 'https://musicsearch.leelive2021.workers.dev/',
    idCacheKey: 'phantom_yt_ids',
    maxCandidates: 5,
    stallMs: 12000
};

class AudioEngine {
    constructor() {
        this.player = null;
        this.playerReady = false;
        this.ytUnavailable = false;
        this.queue = [];
        this.audio = null;
        this.relayFrame = null;
        this.relayFrameController = null;
        this.relayFrameScriptPromise = null;
        this.pendingVideoId = null;
        this.directStartTimer = null;
        this.candidates = [];
        this.candidateIdx = 0;
        this.searchedTrack = false;
        this.playToken = 0;
        this.resumeAt = 0;
        this.rootPrefix = this._detectRootPrefix();
        this.state = {
            isPlaying: false,
            currentTime: 0,
            duration: 0,
            volume: parseInt(localStorage.getItem('phantom_last_volume') || '100'),
            source: 'youtube',
            currentTrack: null,
            playlist: [],
            originalPlaylist: [],
            index: -1,
            radioMode: true,
            shuffleMode: false,
            repeatMode: false,
            isReady: false,
            timestamp: Date.now()
        };

        this.storageKey = 'phantom_player_state';
    }

    init() {
        this._loadState();
        this._normalizeSource();
        this.state.isReady = true;
        this._bindEvents();
        this._checkAutoResume();
        this._notifyUI();
        window.dispatchEvent(new CustomEvent('phantom-audio-ready'));
    }

    _detectRootPrefix() {
        if (typeof window.PHANTOM_ROOT === 'string') return window.PHANTOM_ROOT;
        const scripts = Array.from(document.getElementsByTagName('script'));
        const own = scripts.find(s => (s.getAttribute('src') || '').includes('scripts/media/audio-engine.js'));
        if (!own) return '';
        return own.getAttribute('src').split('scripts/media/audio-engine.js')[0] || '';
    }

    _bindEvents() {
        window.addEventListener('pagehide', () => this.saveState());

        window.addEventListener('phantom-music-control', (e) => {
            const { action, track, playlist } = e.detail || {};
            if (action === 'play') this.play(track, playlist);
            if (action === 'pause') this.pause();
            if (action === 'next') this.next();
            if (action === 'prev') this.prev();
            if (action === 'toggle-radio') this.toggleRadio();
            if (action === 'toggle-shuffle') this.toggleShuffle();
            if (action === 'toggle-repeat') this.toggleRepeat();
        });
    }

    _waitFor(cond, ms) {
        return new Promise(resolve => {
            if (cond()) return resolve(true);
            const started = Date.now();
            const interval = setInterval(() => {
                if (cond()) { clearInterval(interval); resolve(true); }
                else if (Date.now() - started > ms) { clearInterval(interval); resolve(false); }
            }, 100);
        });
    }

    _ensurePlayer() {
        if (this._playerPromise) return this._playerPromise;
        this._playerPromise = (async () => {
            if (!document.getElementById('audio-engine-container')) {
                const div = document.createElement('div');
                div.id = 'audio-engine-container';
                div.style.cssText = 'position:fixed; top:-9999px; left:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;';
                document.body.appendChild(div);
            }
            if (window.YouTubeHelper?.ensureApi) {
                window.YouTubeHelper.ensureApi();
            } else if (!window.YT && !document.querySelector('script[src*="youtube.com/iframe_api"]')) {
                const tag = document.createElement('script');
                tag.src = 'https://www.youtube.com/iframe_api';
                document.head.appendChild(tag);
            }
            await this._waitFor(() => window.YT && window.YT.Player, 10000);
            this._initPlayer();
            if (!(await this._waitFor(() => this.playerReady, 10000))) this._onYouTubeUnavailable();
        })();
        return this._playerPromise;
    }

    _initPlayer() {
        if (this.player || !window.YT || !window.YT.Player || !document.getElementById('audio-engine-container')) return;
        try {
            this.player = new YT.Player('audio-engine-container', {
                height: '1',
                width: '1',
                videoId: '',
                playerVars: { autoplay: 1, controls: 0, disablekb: 1, origin: window.location.origin },
                events: {
                    onReady: () => {
                        this.playerReady = true;
                        this.player.setVolume(this.state.volume);
                        this._processQueue();
                        this._notifyUI();
                    },
                    onStateChange: (e) => this._onYTStateChange(e),
                    onError: (e) => this._onYTError(e)
                }
            });
        } catch (e) {
            console.error('[AudioEngine] Player init failed', e);
        }
    }

    _onYouTubeUnavailable() {
        console.warn('[AudioEngine] YouTube player unavailable on this network');
        this.ytUnavailable = true;
        this.queue = [];
        if (this.state.currentTrack && this.state.source === 'youtube') this._fallbackFromDirect('YouTube unavailable');
    }

    _processQueue() {
        while (this.queue.length > 0) {
            try { this.queue.shift()(); } catch (e) { console.warn('[AudioEngine] Queue failed', e); }
        }
    }

    _onYTStateChange(event) {
        if (this.state.source !== 'youtube') {
            if (event.data === YT.PlayerState.PLAYING) this._pauseDirectPlayer();
            return;
        }
        if (event.data === YT.PlayerState.PLAYING) {
            this._clearDirectStartTimer();
            this.state.isPlaying = true;
            const track = this.state.currentTrack;
            if (track && this.pendingVideoId) {
                track.videoId = this.pendingVideoId;
                this._rememberId(this._queryFor(track), this.pendingVideoId);
            }
            this._startTimer();
        } else if (event.data === YT.PlayerState.PAUSED) {
            this.state.isPlaying = false;
            this._stopTimer();
        } else if (event.data === YT.PlayerState.ENDED) {
            this._clearDirectStartTimer();
            this._stopTimer();
            this.state.isPlaying = false;
            this._onTrackEnd();
        }
        this._notifyUI();
    }

    _onYTError(event) {
        if (this.state.source !== 'youtube') return;
        this._onDirectFailure('YouTube error ' + event.data, this.pendingVideoId);
    }

    _startTimer() {
        if (this._timer) clearInterval(this._timer);
        this._timer = setInterval(() => {
            try {
                if (this.state.source === 'youtube' && this.player && typeof this.player.getCurrentTime === 'function') {
                    this.state.currentTime = this.player.getCurrentTime() || 0;
                    this.state.duration = this.player.getDuration() || 0;
                } else if (this.state.source === 'preview' && this.audio) {
                    this.state.currentTime = this.audio.currentTime || 0;
                    this.state.duration = isFinite(this.audio.duration) ? this.audio.duration : 0;
                }
            } catch (e) { }
            if (!document.hidden) this._notifyUI();
            else this._syncSaveTimer();
        }, 250);
    }

    _onTrackEnd() {
        const { repeatMode, radioMode, playlist, index, currentTrack } = this.state;
        const atEnd = index >= playlist.length - 1;
        if (repeatMode && playlist.length <= 1 && currentTrack) {
            this.play(currentTrack);
        } else if (atEnd && radioMode && !repeatMode) {
            this._startRadio(true);
        } else if (atEnd && !repeatMode) {
            this.state.isPlaying = false;
            this._notifyUI();
        } else if (playlist.length > 0) {
            this.next();
        }
    }

    play(track, playlist = []) {
        if (!track) {
            const current = this.state.currentTrack;
            if (!current) return;
            const source = this.state.source;
            const ytState = this.player?.getPlayerState?.();
            if (source === 'preview' && this.audio?.getAttribute('src')) {
                this.audio.play().catch(() => { });
            } else if (source === 'youtube-relay' && current.videoId) {
                this._loadRelayVideo(current.videoId);
            } else if (source === 'youtube' && this.pendingVideoId && [-1, 1, 2, 3, 5].includes(ytState)) {
                this.player.playVideo();
            } else {
                this._playCurrentTrack();
            }
            this.state.isPlaying = true;
            this._notifyUI();
            return;
        }

        const isSameTrack = this.state.currentTrack &&
            this.state.currentTrack.trackName === track.trackName &&
            this.state.currentTrack.artistName === track.artistName;

        if (isSameTrack) {
            if (!this.state.isPlaying) this.play();
            return;
        }

        if (playlist.length > 0) {
            this.state.originalPlaylist = [...playlist];
            this.state.playlist = this.state.shuffleMode ? this._shuffleArray([...playlist]) : [...playlist];
            this.state.index = this.state.playlist.findIndex(t => t.trackName === track.trackName && t.artistName === track.artistName);
        } else if (this.state.playlist.length <= 1) {
            this.state.playlist = [track];
            this.state.originalPlaylist = [track];
            this.state.index = 0;
        }

        this.state.currentTrack = track;
        this.state.currentTime = 0;
        this.state.duration = 0;
        this.state.isPlaying = false;
        this.resumeAt = 0;
        this._clearDirectStartTimer();
        this._stopRelayFrame();
        this.audio?.pause();
        this._startTimer();
        this._playCurrentTrack();
        this.saveState();
    }

    _playCurrentTrack() {
        const track = this.state.currentTrack;
        if (!track) return;
        const token = ++this.playToken;
        this.candidates = [];
        this.candidateIdx = 0;
        this.searchedTrack = false;

        if (track.ytFailed || (this.ytUnavailable && !this._relayAllowed())) {
            this._playPreview();
            return;
        }

        this.state.source = 'youtube';
        this._notifyUI();

        if (track.videoId) {
            this.candidates = [track.videoId];
            if (this._preferRelay()) this._loadRelayVideo(track.videoId);
            else this._loadVideo(track.videoId, token);
            return;
        }
        this._searchCandidates(token);
    }

    async _searchCandidates(token) {
        const track = this.state.currentTrack;
        if (!track) return;
        this.searchedTrack = true;
        let ids = [];
        try {
            ids = await this._lookupIds(this._queryFor(track));
        } catch (e) {
            console.warn('[AudioEngine] YouTube lookup failed', e);
        }
        if (token !== this.playToken) return;

        const tried = new Set(this.candidates);
        const fresh = ids.filter(id => !tried.has(id));
        if (!fresh.length) {
            this._onDirectFailure('no YouTube results');
            return;
        }
        this.candidateIdx = this.candidates.length;
        this.candidates.push(...fresh);
        const id = this.candidates[this.candidateIdx];
        if (this._preferRelay()) this._loadRelayVideo(id);
        else this._loadVideo(id, token);
    }

    _onDirectFailure(reason, badId) {
        const track = this.state.currentTrack;
        if (!track) return;
        console.warn('[AudioEngine]', reason);
        this._clearDirectStartTimer();
        if (badId) {
            this._forgetId(this._queryFor(track), badId);
            if (track.videoId === badId) delete track.videoId;
        }
        const limit = Math.min(this.candidates.length, AUDIO_ENGINE_CFG.maxCandidates);
        if (this.candidateIdx + 1 < limit) {
            this.candidateIdx++;
            this._loadVideo(this.candidates[this.candidateIdx], this.playToken);
            return;
        }
        if (!this.searchedTrack) {
            this._searchCandidates(this.playToken);
            return;
        }
        track.ytFailed = true;
        this._fallbackFromDirect(reason);
    }

    _fallbackFromDirect(reason) {
        if (!this._tryRelayFallback(reason)) this._playPreview();
    }

    pause() {
        this._haltPlayback();
        this.saveState();
        this._notifyUI();
    }

    // Closing the miniplayer forgets the song, so it can't come back after a reload or cache clear.
    stop() {
        this._haltPlayback();
        this._forgetTrack();
    }

    _haltPlayback() {
        this.state.isPlaying = false;
        this._stopTimer();
        this._clearDirectStartTimer();
        if (this.state.source === 'youtube-relay') this._stopRelayFrame();
        else if (this.state.source === 'preview') this.audio?.pause();
        else this._pauseDirectPlayer();
    }

    _forgetTrack() {
        Object.assign(this.state, { isPlaying: false, currentTime: 0, duration: 0, currentTrack: null, playlist: [], originalPlaylist: [], index: -1 });
        this._hasSaved = false;
        try { localStorage.removeItem(this.storageKey); } catch (e) { }
        this._notifyUI();
    }

    next() {
        const { playlist, index, radioMode, repeatMode } = this.state;
        if (!playlist.length) return;
        if (index >= playlist.length - 1 && radioMode && !repeatMode) {
            this._startRadio(true);
            return;
        }
        this.state.index = (index + 1) % playlist.length;
        this.play(playlist[this.state.index]);
    }

    prev() {
        if (this.state.playlist.length > 0) {
            this.state.index = (this.state.index - 1 + this.state.playlist.length) % this.state.playlist.length;
            this.play(this.state.playlist[this.state.index]);
        }
    }

    seek(time) {
        this.state.currentTime = time;
        if (this.state.source === 'youtube' && this.player && this.player.seekTo) {
            this.player.seekTo(time, true);
        } else if (this.state.source === 'preview' && this.audio) {
            this.audio.currentTime = time;
        }
        this._notifyUI();
    }

    setVolume(vol) {
        vol = Math.max(0, Math.min(100, Math.round(Number(vol) || 0)));
        this.state.volume = vol;
        localStorage.setItem('phantom_last_volume', vol);
        if (this.player && typeof this.player.setVolume === 'function') {
            this.player.setVolume(vol);
            if (vol > 0) this.player.unMute?.();
            else this.player.mute?.();
        }
        if (this.audio) this.audio.volume = vol / 100;
        this._notifyUI();
    }

    toggleRadio() {
        this.state.radioMode = !this.state.radioMode;
        window.Notify?.info('Radio Mode', this.state.radioMode ? 'Radio mode enabled' : 'Radio mode disabled');
        if (this.state.radioMode && this.state.currentTrack && this.state.index >= this.state.playlist.length - 1) this._startRadio(false);
        this.saveState();
        this._notifyUI();
    }

    toggleShuffle() {
        this.state.shuffleMode = !this.state.shuffleMode;
        if (this.state.shuffleMode && this.state.playlist.length > 1) {
            const current = this.state.playlist[this.state.index];
            this.state.playlist = this._shuffleArray([...this.state.playlist]);
            this.state.index = this.state.playlist.findIndex(t => t.trackName === current.trackName && t.artistName === current.artistName);
        } else if (!this.state.shuffleMode && this.state.originalPlaylist.length > 0) {
            const current = this.state.playlist[this.state.index];
            this.state.playlist = [...this.state.originalPlaylist];
            this.state.index = this.state.playlist.findIndex(t => t.trackName === current.trackName && t.artistName === current.artistName);
        }
        window.Notify?.info('Shuffle', this.state.shuffleMode ? 'Shuffle enabled' : 'Shuffle disabled');
        this.saveState();
        this._notifyUI();
    }

    toggleRepeat() {
        this.state.repeatMode = !this.state.repeatMode;
        window.Notify?.info('Repeat', this.state.repeatMode ? 'Repeat enabled' : 'Repeat disabled');
        this.saveState();
        this._notifyUI();
    }

    _shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }

    // Radio queues up to 10 unplayed tracks by the current artist.
    async _startRadio(advance) {
        const seed = this.state.currentTrack;
        if (!seed || this._radioBusy) return;
        this._radioBusy = true;
        try {
            const term = seed.artistName || seed.trackName;
            const res = await fetch(`${AUDIO_ENGINE_CFG.musicSearch}?term=${encodeURIComponent(term)}&media=music&limit=25`);
            const data = await res.json();
            const key = t => `${t.trackName}|${t.artistName}`.toLowerCase();
            const seen = new Set(this.state.playlist.map(key));
            const fresh = [];
            for (const r of data.results || []) {
                if (!r.trackName || seen.has(key(r))) continue;
                seen.add(key(r));
                fresh.push({
                    trackName: r.trackName,
                    artistName: r.artistName || '',
                    artworkUrl100: r.artworkUrl100 || '',
                    genre: r.primaryGenreName || '',
                    previewUrl: r.previewUrl || ''
                });
            }
            const picked = this._shuffleArray(fresh).slice(0, 10);
            if (!picked.length) throw new Error('no new tracks');
            this.state.playlist.push(...picked);
            this.state.originalPlaylist.push(...picked);
            this.saveState();
            if (advance) {
                this.state.index = this.state.playlist.length - picked.length;
                this.play(this.state.playlist[this.state.index]);
            } else {
                this._notifyUI();
            }
        } catch (e) {
            console.warn('[AudioEngine] Radio failed', e);
            if (advance) {
                this.state.isPlaying = false;
                this._notifyUI();
            }
        } finally {
            this._radioBusy = false;
        }
    }

    _queryFor(track) {
        return `${track.trackName || ''} ${track.artistName || ''} audio`.trim();
    }

    _readIdCache() {
        try {
            const parsed = JSON.parse(localStorage.getItem(AUDIO_ENGINE_CFG.idCacheKey) || '{}');
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (e) {
            return {};
        }
    }

    _writeIdCache(cache) {
        try {
            const entries = Object.entries(cache).slice(-150);
            localStorage.setItem(AUDIO_ENGINE_CFG.idCacheKey, JSON.stringify(Object.fromEntries(entries)));
        } catch (e) { }
    }

    async _lookupIds(query) {
        const cache = this._readIdCache();
        if (Array.isArray(cache[query]) && cache[query].length) return cache[query];
        const res = await fetch(`${AUDIO_ENGINE_CFG.ytSearch}?q=${encodeURIComponent(query)}`);
        if (!res.ok) throw new Error(`lookup ${res.status}`);
        const data = await res.json();
        const ids = (data?.data?.items || [])
            .map(i => i?.id?.videoId)
            .filter(Boolean)
            .slice(0, AUDIO_ENGINE_CFG.maxCandidates);
        if (ids.length) {
            cache[query] = ids;
            this._writeIdCache(cache);
        }
        return ids;
    }

    _forgetId(query, id) {
        const cache = this._readIdCache();
        if (!Array.isArray(cache[query])) return;
        cache[query] = cache[query].filter(x => x !== id);
        if (!cache[query].length) delete cache[query];
        this._writeIdCache(cache);
    }

    _rememberId(query, id) {
        const cache = this._readIdCache();
        const list = Array.isArray(cache[query]) ? cache[query] : [];
        if (list[0] === id) return;
        cache[query] = [id, ...list.filter(x => x !== id)];
        this._writeIdCache(cache);
    }

    prefetch(track) {
        if (!track?.trackName || track.videoId || this.ytUnavailable) return;
        this._lookupIds(this._queryFor(track)).catch(() => { });
    }

    _loadVideo(id, token = this.playToken) {
        if (!id) return;
        this.pendingVideoId = id;
        this.state.source = 'youtube';

        const start = () => {
            if (token !== this.playToken) return;
            this._stopRelayFrame();
            this.audio?.pause();
            const startSeconds = this.resumeAt || 0;
            this.resumeAt = 0;
            this.player.loadVideoById({ videoId: id, startSeconds });
            this._armDirectStartTimer(id);
        };

        if (this.playerReady && this.player?.loadVideoById) start();
        else {
            this.queue.push(start);
            this._ensurePlayer();
        }
        this._notifyUI();
    }

    async _playPreview() {
        const track = this.state.currentTrack;
        if (!track) return;
        const token = this.playToken;
        this._clearDirectStartTimer();
        this._pauseDirectPlayer();
        this._stopRelayFrame();
        this.state.source = 'preview';
        this._notifyUI();

        const url = await this._freshPreviewUrl(track);
        if (token !== this.playToken) return;
        if (!url) {
            this.state.isPlaying = false;
            this._notifyUI();
            window.Notify?.error?.('Music', `Couldn't play "${track.trackName}"`);
            return;
        }

        const audio = this._ensureAudio();
        audio.src = url;
        audio.volume = this.state.volume / 100;
        try {
            await audio.play();
            if (!this._previewNotified) {
                this._previewNotified = true;
                window.Notify?.info?.('Music', 'Full song unavailable here, playing a 30s preview');
            }
        } catch (e) {
            this.state.isPlaying = false;
            this._notifyUI();
        }
    }

    // Stored Deezer preview links expire, so look up a fresh one first.
    async _freshPreviewUrl(track) {
        try {
            const term = `${track.trackName || ''} ${track.artistName || ''}`.trim();
            const res = await fetch(`${AUDIO_ENGINE_CFG.musicSearch}?term=${encodeURIComponent(term)}&media=music&limit=5`);
            const data = await res.json();
            const results = (data.results || []).filter(r => r.previewUrl);
            const name = String(track.trackName || '').toLowerCase();
            const hit = results.find(r => String(r.trackName || '').toLowerCase() === name) || results[0];
            if (hit) return hit.previewUrl;
        } catch (e) { }
        return track.previewUrl || '';
    }

    _ensureAudio() {
        if (this.audio) return this.audio;
        const audio = this.audio = new Audio();
        audio.preload = 'auto';
        const active = () => this.state.source === 'preview';
        audio.addEventListener('playing', () => {
            if (!active()) return;
            this.state.isPlaying = true;
            this._startTimer();
            this._notifyUI();
        });
        audio.addEventListener('pause', () => {
            if (!active() || audio.ended) return;
            this.state.isPlaying = false;
            this._stopTimer();
            this._notifyUI();
        });
        audio.addEventListener('ended', () => {
            if (!active()) return;
            this._stopTimer();
            this.state.isPlaying = false;
            this._onTrackEnd();
        });
        audio.addEventListener('error', () => {
            if (!active() || !audio.getAttribute('src')) return;
            this.state.isPlaying = false;
            this._notifyUI();
            window.Notify?.error?.('Music', 'Preview failed to load');
        });
        return audio;
    }

    _ensureRelayFrame() {
        if (window.RelayFrame) return Promise.resolve(window.RelayFrame);
        if (this.relayFrameScriptPromise) return this.relayFrameScriptPromise;

        this.relayFrameScriptPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = `${this.rootPrefix}discover/frame.js`;
            script.onload = () => window.RelayFrame ? resolve(window.RelayFrame) : reject(new Error('RelayFrame did not initialize'));
            script.onerror = () => reject(new Error('Failed to load RelayFrame'));
            document.head.appendChild(script);
        });

        return this.relayFrameScriptPromise;
    }

    async _loadRelayVideo(id) {
        const fern = this._getFernWisp();
        if (!id || !this._canUseRelayFallback() || !fern) {
            this._playPreview();
            return;
        }
        const token = this.playToken;

        this._selectFernWisp(fern);
        window.RelayFrame?.resetConnection?.();
        this._pauseDirectPlayer();
        this._clearDirectStartTimer();
        this.audio?.pause();
        this.state.source = 'youtube-relay';

        const ytUrl = `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&enablejsapi=1&rel=0`;
        try {
            await this._ensureRelayFrame();
            if (token !== this.playToken) return;
            if (!this.relayFrameController?.frame?.isConnected) {
                this.relayFrameController = await window.RelayFrame.createFrame('', document.body, {
                    id: 'audio-engine-relay-frame',
                    allow: 'autoplay; encrypted-media; picture-in-picture'
                });
                this.relayFrame = this.relayFrameController.frame;
                this.relayFrame.style.cssText = 'position:fixed; top:-9999px; left:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;';
            }
            this.relayFrameController.go(ytUrl);
        } catch (err) {
            console.error('[AudioEngine] Music relay failed:', err);
            this._playPreview();
            return;
        }

        this.state.isPlaying = true;
        this.state.duration = 0;
        this.state.currentTime = 0;
        if (this.state.currentTrack) {
            this.state.currentTrack.videoId = id;
            this.saveState();
        }
        this._notifyUI();
    }

    _tryRelayFallback(reason) {
        const id = this.candidates[0];
        if (!id || this.state.source === 'youtube-relay' || !this._relayAllowed()) return false;
        console.warn('[AudioEngine] Switching music to relay:', reason);
        this._loadRelayVideo(id);
        return true;
    }

    // Stalled in BUFFERING usually means the video CDN is blocked. Unstarted usually means autoplay was blocked.
    _armDirectStartTimer(id) {
        this._clearDirectStartTimer();
        this.directStartTimer = setTimeout(() => {
            if (this.pendingVideoId !== id || this.state.source !== 'youtube') return;
            const st = this.player?.getPlayerState?.();
            if (st === YT.PlayerState.PLAYING || st === YT.PlayerState.PAUSED || st === YT.PlayerState.ENDED) return;
            if (st === YT.PlayerState.BUFFERING) {
                this._fallbackFromDirect('direct playback stalled');
                return;
            }
            this.state.isPlaying = false;
            this._notifyUI();
            window.Notify?.info?.('Music', 'Press play to start');
        }, AUDIO_ENGINE_CFG.stallMs);
    }

    _clearDirectStartTimer() {
        if (this.directStartTimer) clearTimeout(this.directStartTimer);
        this.directStartTimer = null;
    }

    _pauseDirectPlayer() {
        try { this.player?.pauseVideo?.(); } catch (e) { }
    }

    _stopRelayFrame() {
        if (!this.relayFrame) return;
        this.relayFrame.remove();
        this.relayFrame = null;
        this.relayFrameController = null;
    }

    _canUseRelayFallback() {
        return !window.Settings || window.Settings.get('musicRelayFallbackAvailable') !== false;
    }

    _relayAllowed() {
        return this._canUseRelayFallback() && this._getRelayFallbackPreference() !== false && !!this._getFernWisp();
    }

    _preferRelay() {
        return (this._getRelayFallbackPreference() === true || this.ytUnavailable) && this._relayAllowed();
    }

    _getRelayFallbackPreference() {
        try {
            const stored = JSON.parse(localStorage.getItem('phantom_settings') || '{}');
            return typeof stored.musicRelayFallback === 'boolean' ? stored.musicRelayFallback : undefined;
        } catch (e) {
            return undefined;
        }
    }

    _getFernWisp() {
        const custom = window.Settings?.get?.('customWisps') || [];
        const servers = [...(window.SITE_CONFIG?.wispServers || []), ...custom];
        return servers.find(server => String(server?.name || '').toLowerCase().includes('fern')) || null;
    }

    _selectFernWisp(server) {
        if (!server?.url) return;
        if (window.Settings) window.Settings.set('proxServer', server.url);
        else {
            const stored = JSON.parse(localStorage.getItem('phantom_settings') || '{}');
            stored.proxServer = server.url;
            localStorage.setItem('phantom_settings', JSON.stringify(stored));
        }
        localStorage.setItem('proxServer', server.url);
    }

    _loadState() {
        const saved = localStorage.getItem(this.storageKey);
        if (!saved) return;
        try {
            const parsed = JSON.parse(saved);
            if (Date.now() - (parsed.timestamp || 0) > 2 * 60 * 60 * 1000) return;
            Object.assign(this.state, parsed);
            this._hasSaved = true;
            this._normalizeSource();
        } catch (e) { }
    }

    _normalizeSource() {
        if (!['youtube', 'youtube-relay', 'preview'].includes(this.state.source)) {
            this.state.source = 'youtube';
        }
    }

    saveState() {
        if (window.__phantomNoPlayerSave) return;
        if (!this.state.currentTrack) {
            if (this._hasSaved) {
                try { localStorage.removeItem(this.storageKey); } catch (e) { }
                this._hasSaved = false;
            }
            return;
        }
        // Saved state vanished while paused: storage was cleared, so don't write the song back.
        let stored = '';
        try { stored = localStorage.getItem(this.storageKey); } catch (e) { }
        if (this._hasSaved && stored === null && !this.state.isPlaying) {
            this._forgetTrack();
            return;
        }
        if (this.state.isPlaying || !this.state.timestamp) this.state.timestamp = Date.now();
        const save = {
            currentTrack: this.state.currentTrack,
            currentTime: this.state.currentTime,
            duration: this.state.duration,
            isPlaying: this.state.isPlaying,
            source: this.state.source,
            playlist: this.state.playlist,
            originalPlaylist: this.state.originalPlaylist,
            index: this.state.index,
            radioMode: this.state.radioMode,
            shuffleMode: this.state.shuffleMode,
            repeatMode: this.state.repeatMode,
            timestamp: this.state.timestamp
        };
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(save));
            this._hasSaved = true;
        } catch (e) { }
    }

    _checkAutoResume() {
        const wasPlaying = this.state.isPlaying;
        this.state.isPlaying = false;

        if (wasPlaying && (Date.now() - (this.state.timestamp || 0) < 15000) && this.state.currentTrack) {
            this.resumeAt = this.state.source === 'youtube' ? (this.state.currentTime || 0) : 0;
            if (!this._preferRelay() && !this.state.currentTrack.ytFailed) this._ensurePlayer();
            setTimeout(() => this.play(this.state.currentTrack), 500);
        }
    }

    _notifyUI() {
        this._syncSaveTimer();
        window.dispatchEvent(new CustomEvent('phantom-audio-update', { detail: this.state }));
    }

    _syncSaveTimer() {
        if (this.state.isPlaying && !this._saveTimer) {
            this._saveTimer = setInterval(() => this.saveState(), 2000);
        } else if (!this.state.isPlaying && this._saveTimer) {
            clearInterval(this._saveTimer);
            this._saveTimer = null;
            this.saveState();
        }
    }

    _stopTimer() {
        if (this._timer) clearInterval(this._timer);
        this._timer = null;
    }
}

window.AudioEngine = new AudioEngine();
window.AudioEngine.init();
