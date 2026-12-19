class AudioEngine {
    constructor() {
        this.player = null;
        this.playerReady = false;
        this.queue = [];
        this.relayFrame = null;
        this.relayFrameController = null;
        this.relayFrameScriptPromise = null;
        this.pendingVideoId = null;
        this.directStartTimer = null;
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

    _ensurePlayer() {
        if (this._playerPromise) return this._playerPromise;
        this._playerPromise = (async () => {
            if (!document.getElementById('audio-engine-container')) {
                const div = document.createElement('div');
                div.id = 'audio-engine-container';
                div.style.cssText = 'position:fixed; top:-9999px; left:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;';
                document.body.appendChild(div);
            }
            if (window.YouTubeHelper && window.YouTubeHelper.ensureApi) {
                await window.YouTubeHelper.ensureApi();
            } else {
                const oldYTReady = window.onYouTubeIframeAPIReady;
                window.onYouTubeIframeAPIReady = () => {
                    if (oldYTReady) oldYTReady();
                    this._initPlayer();
                };
                if (!window.YT && !document.querySelector('script[src*="youtube.com/iframe_api"]')) {
                    const tag = document.createElement('script');
                    tag.src = 'https://www.youtube.com/iframe_api';
                    document.head.appendChild(tag);
                }
            }
            await this._waitForYT();
            this._initPlayer();
        })();
        return this._playerPromise;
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

    _waitForYT() {
        return new Promise(resolve => {
            if (window.YT && window.YT.Player) return resolve();
            let attempts = 0;
            const interval = setInterval(() => {
                attempts++;
                if ((window.YT && window.YT.Player) || attempts > 100) {
                    clearInterval(interval);
                    resolve();
                }
            }, 100);
        });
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
                        this.state.isReady = true;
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

    _processQueue() {
        while (this.queue.length > 0) {
            try { this.queue.shift()(); } catch (e) { console.warn('[AudioEngine] Queue failed', e); }
        }
    }

    _onYTStateChange(event) {
        if (event.data === YT.PlayerState.PLAYING) {
            this._clearDirectStartTimer();
            this.state.isPlaying = true;
            this.state.source = 'youtube';
            this.state.isReady = true;
            this._stopRelayFrame();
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
        console.warn('[AudioEngine] YT Error', event.data);
        this._tryRelayFallback('YouTube error ' + event.data);
    }

    _startTimer() {
        if (this._timer) clearInterval(this._timer);
        this._timer = setInterval(() => {
            try {
                if (this.state.source === 'youtube' && this.player && typeof this.player.getCurrentTime === 'function') {
                    this.state.currentTime = this.player.getCurrentTime() || 0;
                    this.state.duration = this.player.getDuration() || 0;
                }
            } catch (e) { }
            if (!document.hidden) this._notifyUI();
            else this._syncSaveTimer();
        }, 250);
    }

    _onTrackEnd() {
        if (this.state.repeatMode && this.state.playlist.length <= 1 && this.state.currentTrack) {
            this.play(this.state.currentTrack);
        } else if (this.state.radioMode && this.state.index >= this.state.playlist.length - 1) {
            this._startRadio();
        } else if (!this.state.repeatMode && this.state.index >= this.state.playlist.length - 1) {
            this.state.isPlaying = false;
            this._notifyUI();
        } else if (this.state.playlist.length > 0) {
            this.next();
        }
    }

    play(track, playlist = []) {
        if (!track) {
            if (!this.state.currentTrack) return;
            if (this.state.source === 'youtube-relay') {
                this._loadRelayVideo(this.state.currentTrack.videoId);
            } else if (!this.player) {
                this._playCurrentTrack();
            } else {
                const ytState = this.player.getPlayerState ? this.player.getPlayerState() : undefined;
                if (ytState === -1 || ytState === 5 || ytState === 0 || ytState === undefined) {
                    this._playCurrentTrack();
                } else {
                    this.player.playVideo();
                }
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
        this.state.isReady = this.playerReady;
        this._stopRelayFrame();
        this._pauseDirectPlayer();
        this._startTimer();
        this._playCurrentTrack();
        this.saveState();
    }

    _playCurrentTrack() {
        const track = this.state.currentTrack;
        if (!track) return;
        const useRelay = this._getRelayFallbackPreference() === true;
        this.state.source = useRelay ? 'youtube-relay' : 'youtube';
        this.state.isReady = useRelay || this.playerReady;
        this._notifyUI();

        if (track.videoId) {
            if (useRelay) this._loadRelayVideo(track.videoId);
            else this._loadVideo(track.videoId);
            return;
        }

        this._searchAndPlay(`${track.trackName} ${track.artistName} audio`);
    }

    pause() {
        this.state.isPlaying = false;
        this._stopTimer();
        if (this.state.source === 'youtube-relay') this._stopRelayFrame(false);
        else this._pauseDirectPlayer();
        this.saveState();
        this._notifyUI();
    }

    next() {
        if (this.state.playlist.length > 0) {
            this.state.index = (this.state.index + 1) % this.state.playlist.length;
            this.play(this.state.playlist[this.state.index]);
        }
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
        this._notifyUI();
    }

    toggleRadio() {
        this.state.radioMode = !this.state.radioMode;
        window.Notify?.info('Radio Mode', this.state.radioMode ? 'Radio mode enabled' : 'Radio mode disabled');
        if (this.state.radioMode && this.state.playlist.length <= 1 && this.state.currentTrack) this._startRadio();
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

    async _startRadio() {
        this.state.isPlaying = false;
        this._notifyUI();
    }

    async _searchAndPlay(query) {
        if (window.YouTubeHelper && window.YouTubeHelper.lookupId) {
            try {
                const id = await window.YouTubeHelper.lookupId(query);
                if (id) {
                    if (this.state.currentTrack) this.state.currentTrack.videoId = id;
                    if (this._getRelayFallbackPreference() === true) this._loadRelayVideo(id);
                    else this._loadVideo(id);
                } else {
                    console.warn('[AudioEngine] YT Search returned no items');
                }
            } catch (e) {
                console.error('[AudioEngine] YT Search failed', e);
            }
            return;
        }
        const cache = JSON.parse(localStorage.getItem('phantom_video_cache') || '{}');
        if (cache[query]) {
            if (this._getRelayFallbackPreference() === true) return this._loadRelayVideo(cache[query]);
            return this._loadVideo(cache[query]);
        }

        try {
            const res = await fetch(`https://ytsearch.leelive2021.workers.dev/?q=${encodeURIComponent(query)}`);
            const data = await res.json();
            const id = data?.data?.items?.[0]?.id?.videoId;
            if (id) {
                cache[query] = id;
                localStorage.setItem('phantom_video_cache', JSON.stringify(cache));
                if (this.state.currentTrack) this.state.currentTrack.videoId = id;
                if (this._getRelayFallbackPreference() === true) this._loadRelayVideo(id);
                else this._loadVideo(id);
            } else {
                console.warn('[AudioEngine] YT Search returned no items');
            }
        } catch (e) {
            console.error('[AudioEngine] YT Search failed', e);
        }
    }

    _loadVideo(id) {
        if (!id) return;
        this.pendingVideoId = id;
        this.state.source = 'youtube';
        this.state.isReady = this.playerReady;
        if (this.state.currentTrack) {
            this.state.currentTrack.videoId = id;
            this.saveState();
        }

        const start = () => {
            this._stopRelayFrame();
            this.player.loadVideoById(id);
            this._armDirectStartTimer(id);
        };

        if (this.playerReady && this.player?.loadVideoById) start();
        else {
            this.queue.push(start);
            this._ensurePlayer();
        }
        this._notifyUI();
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
        if (!id || !this._canUseRelayFallback()) return;
        const fern = this._getFernWisp();
        if (!fern) {
            console.warn('[AudioEngine] Music relay fallback requires a Wisp server named Fern.');
            window.Notify?.warning?.('Music Relay', 'A Fern Wisp server is required for music fallback.');
            return;
        }

        this._setRelayFallbackPreference(true);
        this._selectFernWisp(fern);
        window.RelayFrame?.resetConnection?.();
        this._pauseDirectPlayer();
        this._clearDirectStartTimer();

        const ytUrl = `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&enablejsapi=1&rel=0`;
        try {
            await this._ensureRelayFrame();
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
            console.error('[AudioEngine] Music relay fallback failed:', err);
            window.Notify?.error?.('Music Relay', 'Relay fallback failed to initialize.');
            return;
        }

        this.state.source = 'youtube-relay';
        this.state.isPlaying = true;
        this.state.isReady = true;
        this.state.duration = 0;
        this.state.currentTime = 0;
        if (this.state.currentTrack) {
            this.state.currentTrack.videoId = id;
            this.saveState();
        }
        this._notifyUI();
    }

    _tryRelayFallback(reason) {
        if (!this.pendingVideoId || this.state.source === 'youtube-relay') return false;
        if (!this._canUseRelayFallback()) return false;
        if (this._getRelayFallbackPreference() === false) return false;
        console.warn('[AudioEngine] Switching music to relay fallback:', reason);
        window.Notify?.info?.('Music Relay', 'Direct YouTube failed. Trying relay fallback.');
        this._loadRelayVideo(this.pendingVideoId);
        return true;
    }

    _armDirectStartTimer(id) {
        this._clearDirectStartTimer();
        this.directStartTimer = setTimeout(() => {
            const state = this.player?.getPlayerState?.();
            if (this.pendingVideoId === id && state !== YT.PlayerState.PLAYING) {
                this._tryRelayFallback('direct playback timeout');
            }
        }, 8000);
    }

    _clearDirectStartTimer() {
        if (this.directStartTimer) clearTimeout(this.directStartTimer);
        this.directStartTimer = null;
    }

    _pauseDirectPlayer() {
        try { this.player?.pauseVideo?.(); } catch (e) { }
    }

    _stopRelayFrame(clear = true) {
        if (this.relayFrame && clear) {
            this.relayFrame.remove();
            this.relayFrame = null;
            this.relayFrameController = null;
        }
    }

    _canUseRelayFallback() {
        return !window.Settings || window.Settings.get('musicRelayFallbackAvailable') !== false;
    }

    _getRelayFallbackPreference() {
        try {
            const stored = JSON.parse(localStorage.getItem('phantom_settings') || '{}');
            return typeof stored.musicRelayFallback === 'boolean' ? stored.musicRelayFallback : undefined;
        } catch (e) {
            return undefined;
        }
    }

    _setRelayFallbackPreference(value) {
        if (window.Settings) {
            window.Settings.set('musicRelayFallback', !!value);
            return;
        }
        const stored = JSON.parse(localStorage.getItem('phantom_settings') || '{}');
        stored.musicRelayFallback = !!value;
        localStorage.setItem('phantom_settings', JSON.stringify(stored));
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
            const now = Date.now();
            if (now - (parsed.timestamp || 0) > 2 * 60 * 60 * 1000) {
                console.log('[AudioEngine] Stale state ignored');
                return;
            }
            Object.assign(this.state, parsed);
            this._normalizeSource();
        } catch (e) { }
    }

    _normalizeSource() {
        if (this.state.source !== 'youtube' && this.state.source !== 'youtube-relay') {
            this.state.source = 'youtube';
        }
    }

    saveState() {
        if (window.__phantomNoPlayerSave) return;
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
        localStorage.setItem(this.storageKey, JSON.stringify(save));
    }

    _checkAutoResume() {
        const now = Date.now();
        const wasPlaying = this.state.isPlaying;
        this.state.isPlaying = false;

        if (wasPlaying && (now - (this.state.timestamp || 0) < 15000) && this.state.currentTrack) {
            console.log('[AudioEngine] Resuming playback...');
            if (this._getRelayFallbackPreference() !== true) this._ensurePlayer();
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
