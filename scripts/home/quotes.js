window.Quotes = {
    getData() {
        return (window.SITE_CONFIG && window.SITE_CONFIG.quotes) || [];
    },

    inferContext() {
        const path = window.location.pathname.toLowerCase();
        if (path.endsWith('/') || path.includes('index2.html')) return 'homepage';
        if (path.includes('/games')) return 'games';
        if (path.includes('/player') || path.includes('/watch') || path.includes('/movies')) return 'player';
        if (path.includes('/discover') || path.includes('/nt.html')) return 'browse';
        if (path.includes('/404') || path.includes('/error')) return 'error';
        return 'fallback';
    },

    getRandom(context) {
        const data = this.getData();
        let pool = data;

        if (typeof data === 'object' && !Array.isArray(data)) {
            const contextPool = data[context] || [];
            const fallbackPool = data.fallback || [];

            if (context === 'homepage') {
                pool = contextPool;
            } else if (context !== 'fallback' && fallbackPool.length && Math.random() < 1 / 3) {
                pool = fallbackPool;
            } else {
                pool = contextPool.length ? contextPool : fallbackPool;
            }

            const hour = new Date().getHours();
            if (hour >= 7 && hour < 12) pool = [...pool, "morning session."];
            if (hour >= 22 || hour < 4) pool = [...pool, "late night session.", "shouldn't you be asleep?"];
        }

        if (!pool || !pool.length) return null;

        let quote;
        do {
            quote = pool[Math.floor(Math.random() * pool.length)];
        } while (quote === this.lastQuote && pool.length > 1);

        this.lastQuote = quote;
        return quote;
    },

    init(context, force = false) {
        if (typeof context === 'boolean') {
            force = context;
            context = this.inferContext();
        }

        context = context || this.inferContext();
        const quote = this.getRandom(context);
        if (!quote) return;

        const targets = [
            '#quote',
            '#quote-display',
            '#subtitle',
            '#games-subtitle',
            '#player-quote',
            '.page-subtitle',
            '.games-subtitle',
            '.extra-hero p',
            '.loading-text'
        ];

        targets.forEach(selector => {
            document.querySelectorAll(selector).forEach(el => {
                const text = el.textContent.trim();
                const lowText = text.toLowerCase();
                if (force || !text || lowText.includes('loading') || lowText.includes('phantom')) {
                    el.textContent = quote;
                }
            });
        });
    }
};

window.QUOTES = window.Quotes.getData();

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.Quotes.init());
} else {
    window.Quotes.init();
}
