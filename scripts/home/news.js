(function () {
    const SHARED_KEY = 'phantom_news_shared';

    const News = {
        init() {
            this.container = document.getElementById('news-inline');
            if (!this.container) return;
            this.clearLegacyCache();
            this.load();
        },

        clearLegacyCache() {
            try {
                if (localStorage.getItem('phantom_news_legacy_cleared')) return;
                ['phantom_news_day', 'phantom_news_model', 'phantom_news_time'].forEach(k => localStorage.removeItem(k));
                for (let i = localStorage.length - 1; i >= 0; i--) {
                    const key = localStorage.key(i);
                    if (key && key.startsWith('phantom_news_cache')) localStorage.removeItem(key);
                }
                localStorage.setItem('phantom_news_legacy_cleared', '1');
            } catch (e) {}
        },

        isEnabled() {
            const config = window.SITE_CONFIG?.news;
            const userShowNews = (window.Settings && typeof window.Settings.get === 'function')
                ? window.Settings.get('newsEnabled') !== false
                : true;
            return !!config && config.enabled !== false && userShowNews;
        },

        load(shared) {
            if (!this.container) return;
            if (!this.isEnabled()) return this.setVisible(false);
            this.updateTitle();
            if (!shared) {
                try { shared = JSON.parse(localStorage.getItem(SHARED_KEY) || 'null'); } catch (e) { shared = null; }
            }
            const items = shared && Array.isArray(shared.items) ? shared.items : [];
            const key = JSON.stringify(items);
            if (key === this.renderedKey && document.getElementById('news-line')?.hidden === false) return;
            this.renderedKey = key;
            this.render(items);
        },

        updateTitle() {
            const config = window.SITE_CONFIG.news || { title: 'News', icon: 'fa-newspaper' };
            const titleEl = document.getElementById('news-section-title');
            if (titleEl) titleEl.textContent = config.title || 'News';
        },

        setVisible(on) {
            const line = document.getElementById('news-line');
            if (line) line.hidden = !on;
        },

        renderError() {
            clearInterval(this.rotateTimer);
            this.setVisible(false);
        },

        render(news) {
            if (!news.length || !this.container) return this.renderError();
            this.newsItems = news;
            this.newsIndex = 0;
            const show = () => {
                const n = this.newsItems[this.newsIndex % this.newsItems.length];
                const item = document.createElement('div'), b = document.createElement('b');
                item.className = 'news-item';
                b.textContent = n.title || '';
                item.append(b, n.summary ? ` — ${n.summary}` : '');
                this.container.replaceChildren(item);
                this.newsIndex++;
            };
            const line = document.getElementById('news-line');
            clearInterval(this.rotateTimer);
            show();
            if (news.length > 1) this.rotateTimer = setInterval(show, 8000);
            this.setVisible(true);
            if (line && !line.dataset.hoverBound) {
                line.dataset.hoverBound = 'true';
                const pause = () => clearInterval(this.rotateTimer);
                const resume = () => {
                    clearInterval(this.rotateTimer);
                    if (this.newsItems?.length > 1) this.rotateTimer = setInterval(show, 8000);
                };
                line.addEventListener('mouseenter', pause);
                line.addEventListener('focusin', pause);
                line.addEventListener('mouseleave', resume);
                line.addEventListener('focusout', resume);
            }
        }
    };

    window.NewsWidget = News;
    document.addEventListener('DOMContentLoaded', () => News.init());
    window.addEventListener('phantom-news-update', (e) => News.load(e.detail));
    window.addEventListener('storage', (e) => {
        if (e.key !== SHARED_KEY || !e.newValue) return;
        try { News.load(JSON.parse(e.newValue)); } catch (err) {}
    });

    window.addEventListener('message', (e) => {
        if (e.origin !== window.location.origin) return;
        if (e.data && e.data.type === 'settings-update') {
            News.renderedKey = null;
            News.load();
        }
    });
})();
