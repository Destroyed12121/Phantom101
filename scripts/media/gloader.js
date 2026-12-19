const ZONES_1_URL = "https://cdn.jsdelivr.net/gh/Destroyed12121/assets@latest/zones.json";
const HTML_PREFIX_1 = "https://cdn.jsdelivr.net/gh/Destroyed12121/html@main";
const COVER_PREFIX_1 = "https://cdn.jsdelivr.net/gh/Destroyed12121/covers@main";
const UGS_PREFIX = "https://cdn.jsdelivr.net/gh/Destroyed12121/ugs-singlefile/UGS-Files/";
const PETEZAH_PREFIX = "https://cdn.jsdelivr.net/gh/Destroyed12121/Games-lib/";
const GMSHELF_API = "https://gmshelf-api.karsons.workers.dev";
// Library data resolves live from the CDN/GitHub on each load; JSON.parse allowlist only, never eval.

const Gloader = {
    // v10: gnmath records gained tags/featured; v9 caches lack them.
    CACHE_KEY: 'phantom_games_cache_v10',
    EXPIRY_MS: 7 * 24 * 60 * 60 * 1000,

    normalizeLib(lib) {
        if (lib === 'lib1') return 'gnmath';
        if (lib === 'lib2') return 'ugs';
        return lib || 'multi';
    },

    libraryLoaders() {
        return {
            gnmath: () => this.loadGnmath(),
            ugs: () => this.loadUGS(),
            petezah: () => this.loadPeteZah(),
            gmshelf: () => this.loadGmshelf()
        };
    },

    librariesEnabled() {
        const known = Object.keys(this.libraryLoaders());
        const configured = window.SITE_CONFIG?.games?.enabledLibraries;
        if (!Array.isArray(configured)) return known;
        const wanted = configured.map(s => String(s || '').toLowerCase());
        return known.filter(id => wanted.includes(id));
    },

    async load(lib = 'multi') {
        lib = this.normalizeLib(lib);
        const cacheKey = `${this.CACHE_KEY}_${lib}`;
        let cachedData = null;
        try {
            localStorage.removeItem(`phantom_games_cache_v9_${lib}`);
            const raw = localStorage.getItem(cacheKey);
            if (raw) {
                const { timestamp, data } = JSON.parse(raw);
                if (Date.now() - timestamp < this.EXPIRY_MS && Array.isArray(data) && data.length > 0) {
                    cachedData = data;
                }
            }
        } catch (e) {
            console.warn('Cache parse failed', e);
        }
        if (cachedData) {
            if (!this._revalidating) {
                this._revalidating = true;
                const refresh = async () => {
                    try {
                        const fresh = await this.fetchGames(lib);
                        if (fresh.length) {
                            try { localStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), data: fresh })); } catch {}
                        }
                    } catch {} finally { this._revalidating = false; }
                };
                if (window.requestIdleCallback) window.requestIdleCallback(refresh, { timeout: 4000 });
                else setTimeout(refresh, 1500);
            }
            return cachedData;
        }

        const games = await this.fetchGames(lib);
        try {
            localStorage.setItem(cacheKey, JSON.stringify({
                timestamp: Date.now(),
                data: games
            }));
        } catch (e) {
            console.warn('Cache write failed (storage full?)', e);
        }
        return games;
    },

    async fetchGames(lib) {
        lib = this.normalizeLib(lib);
        const loaders = this.libraryLoaders();
        const enabled = this.librariesEnabled().filter(id => loaders[id]);
        if (lib !== 'multi' && loaders[lib] && enabled.includes(lib)) return loaders[lib]();

        const lists = await Promise.all(enabled.map(id => loaders[id]()));

        // First healthy record per name wins; never pair one library's URL with another's image.
        const merged = new Map();
        lists.flat().forEach(game => {
            const key = game.normalized || this.normalize(game.name);
            if (!merged.has(key)) {
                merged.set(key, game);
                return;
            }
            const existing = merged.get(key);
            if (!existing.img && game.img) {
                if (!game.developer && existing.developer) game.developer = existing.developer;
                merged.set(key, game);
            } else if (!existing.developer && game.developer) {
                existing.developer = game.developer;
            }
        });

        return Array.from(merged.values());
    },

    async loadGnmath() {
        try {
            const res = await fetch(ZONES_1_URL);
            if (!res.ok) throw new Error('zones.json HTTP ' + res.status);
            const data = await res.json();
            const fixed = await this.fetchFixedWrappers().catch(() => null);
            return window.PhantomUtils?.normalizeGames(data).map((g, i) => {
                const id = (g.url || '').match(/\/(\d+)\.html(?:[?#]|$)/)?.[1];
                const file = id && fixed?.get(id);
                return {
                    ...g,
                    ...(file ? { url: `${HTML_PREFIX_1}/${file}` } : null),
                    name: this.formatName(g.name),
                    type: 'gnmath',
                    normalized: this.normalize(g.name),
                    developer: data[i].author || data[i].developer || '',
                    developerLink: data[i].authorLink || data[i].developerLink || '',
                    ...(data[i].special?.length ? { tags: [].concat(data[i].special) } : null),
                    ...(data[i].featured ? { featured: true } : null)
                };
            }) || [];
        } catch (e) {
            console.error('Gnmath load failed', e);
            return [];
        }
    },

    // Fixed wrappers (-f, -ff, -fix*) replace the broken plain versions.
    fetchFixedWrappers() {
        if (!this._fixedPromise) {
            this._fixedPromise = (async () => {
                const res = await fetch('https://data.jsdelivr.com/v1/package/gh/Destroyed12121/html@main/flat');
                if (!res.ok) throw new Error('flat listing HTTP ' + res.status);
                const json = await res.json();
                const byId = new Map();
                for (const f of json.files || []) {
                    const m = (f.name || '').match(/^\/(\d+)(-[\w]+)?\.html$/);
                    if (!m) continue;
                    const list = byId.get(m[1]) || [];
                    list.push(m[1] + (m[2] || '') + '.html');
                    byId.set(m[1], list);
                }
                const rank = (n) => n.endsWith('-f.html') ? 0 : n.endsWith('-ff.html') ? 1 : /fix/i.test(n) ? 2 : /-\w+\.html$/.test(n) ? 3 : 4;
                const best = new Map();
                for (const [id, names] of byId) {
                    names.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
                    if (rank(names[0]) < 4) best.set(id, names[0]);
                }
                return best;
            })();
            this._fixedPromise.catch(() => { this._fixedPromise = null; });
        }
        return this._fixedPromise;
    },

    async loadUGS() {
        if (this._ugsPromise) return this._ugsPromise;

        this._ugsPromise = (async () => {
            try {
                const response = await fetch('https://cdn.jsdelivr.net/gh/Destroyed12121/ugs-singlefile@main/games.js');
                if (!response.ok) throw new Error('CDN response not OK');

                const text = await response.text();
                const match = text.match(/(?:const|let|var)\s+files\s*=\s*(\[[\s\S]*?\]);?/);

                if (match && match[1]) {
                    const files = this.parseUgsFilesArray(match[1]);
                    if (!files) throw new Error('Could not parse files array');
                    return files.map(file => {
                        const name = file.replace(/^cl/i, '');
                        return {
                            name: this.formatName(name),
                            url: `${UGS_PREFIX}${encodeURIComponent(file.includes('.') ? file : file + '.html')}`,
                            type: 'ugs',
                            normalized: this.normalize(name)
                        };
                    });
                } else {
                    throw new Error('Could not parse files array');
                }
            } catch (error) {
                console.error('[Gloader] UGS load failed:', error);
                return [];
            }
        })();

        return this._ugsPromise;
    },

    async loadPeteZah() {
        if (this._petezahPromise) return this._petezahPromise;
        this._petezahPromise = (async () => {
            try {
                const [dirs, images] = await Promise.all([this.fetchGamesLibDirs(), this.fetchPeteZahImages()]);
                return dirs.map(dir => ({
                    name: this.formatName(dir),
                    url: `${PETEZAH_PREFIX}${dir}/index.html`,
                    img: this.resolvePeteZahCover(dir, images),
                    type: 'petezah',
                    normalized: this.normalize(dir)
                }));
            } catch (e) {
                console.error('[Gloader] PeteZah load failed:', e);
                return [];
            }
        })();
        return this._petezahPromise;
    },

    async loadGmshelf() {
        if (this._gmshelfPromise) return this._gmshelfPromise;

        this._gmshelfPromise = (async () => {
            try {
                const res = await fetch(`${GMSHELF_API}/api/games?limit=1000`);
                if (!res.ok) throw new Error('Gmshelf HTTP ' + res.status);
                const data = await res.json();
                if (!data || !Array.isArray(data.games) || data.games.length > 2000) throw new Error('Gmshelf bad payload');

                const safeUrl = (value) => {
                    if (typeof value !== 'string' || value.length > 1000 || /[\s"'`]/.test(value)) return '';
                    try {
                        const u = new URL(value);
                        return (u.protocol === 'https:' || u.protocol === 'http:') ? value : '';
                    } catch { return ''; }
                };

                const byName = new Map();
                for (const entry of data.games) {
                    if (!entry || typeof entry.name !== 'string') continue;
                    const rawName = entry.name.trim();
                    if (!rawName || rawName.length > 200 || /["'`<>\\]/.test(rawName)) continue;
                    const url = safeUrl(entry.url);
                    if (!url) continue;
                    const sub = typeof entry.source === 'string' && /^[a-z0-9-]{1,30}$/i.test(entry.source) ? entry.source : '';
                    const game = {
                        name: this.formatName(rawName),
                        url,
                        img: safeUrl(entry.cover),
                        coverFallback: `${GMSHELF_API}/api/cover?name=${encodeURIComponent(rawName)}`,
                        type: 'gmshelf',
                        normalized: this.normalize(rawName),
                        developer: sub ? `gmshelf · ${sub}` : 'gmshelf'
                    };
                    const existing = byName.get(game.normalized);
                    if (!existing || (!existing.img && game.img)) byName.set(game.normalized, game);
                }
                return Array.from(byName.values());
            } catch (e) {
                console.error('[Gloader] Gmshelf load failed:', e);
                return [];
            }
        })();

        return this._gmshelfPromise;
    },

    async fetchGamesLibDirs() {
        try {
            const res = await fetch('https://api.github.com/repos/Destroyed12121/Games-lib/git/trees/main');
            if (!res.ok) return [];
            const data = await res.json();
            if (!data || !Array.isArray(data.tree)) return [];
            const dirs = [];
            for (const node of data.tree) {
                if (!node || node.type !== 'tree' || typeof node.path !== 'string') continue;
                if (node.path.includes('/')) continue;
                if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(node.path)) continue;
                dirs.push(node.path);
            }
            if (dirs.length > 50) return dirs;
        } catch {}
        return [];
    },

    async fetchPeteZahImages() {
        return [];
    },

    resolvePeteZahCover(dir, images) {
        if (!dir || !Array.isArray(images) || !images.length) return '';
        const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const target = norm(dir);
        const baseName = (p) => p.split('/').pop().replace(/\.[a-z0-9]+$/i, '');
        let best = images.find((p) => norm(baseName(p)) === target);
        if (!best) best = images.find((p) => {
            const b = norm(baseName(p));
            return b && (b.startsWith(target) || target.startsWith(b));
        });
        if (!best) return '';
        return `https://cdn.jsdelivr.net/gh/PeteZah-Games/PeteZahGames@main/${best}`;
    },

    formatName(name) {
        return name ? name.replace(/\.html$/i, '')
            .replace(/[-_]/g, ' ')
            .replace(/([a-z])([A-Z])/g, '$1 $2')
            .replace(/\(\d+\)$/, '')
            .replace(/\b\w/g, l => l.toUpperCase())
            .trim() : '';
    },

    normalize(name) {
        return name ? name.toLowerCase().replace(/[^a-z0-9]/g, '').trim() : '';
    },

    // Sandboxed UGS parse: extract only the `files` string array, never eval.
    parseUgsFiles(text) {
        const match = String(text || '').match(/(?:const|let|var)\s+files\s*=\s*(\[[\s\S]*?\]);?/);
        if (!match || !match[1]) return null;
        return this.parseUgsFilesArray(match[1]);
    },

    parseUgsFilesArray(arraySource) {
        const source = String(arraySource || '');
        let parsed = null;
        try {
            parsed = JSON.parse(source);
        } catch {
            parsed = null;
        }
        if (!Array.isArray(parsed)) return null;
        if (!parsed.every((entry) => typeof entry === 'string' && entry.length > 0 && entry.length <= 200)) return null;
        if (parsed.some((entry) => /["'`<>=\\]/.test(entry))) return null;
        return parsed;
    }
};

window.Gloader = Gloader;
