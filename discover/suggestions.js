window.SuggestionsHelper = {
    init(input, box, submit, options = {}) {
        const listId = box.id || `sg-${Math.random().toString(36).slice(2)}`;
        let items = [];
        let selected = -1;
        let typed = '';
        let timer = null;
        let requestId = 0;

        box.id = listId;
        box.setAttribute('role', 'listbox');
        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-expanded', 'false');
        input.setAttribute('aria-controls', listId);

        const historyEnabled = () => {
            try {
                const settings = JSON.parse(localStorage.getItem('phantom_settings') || '{}');
                if (typeof settings.browsingHistoryEnabled === 'boolean') return settings.browsingHistoryEnabled;
            } catch { }
            return localStorage.getItem('browsing_history_enabled') !== 'false';
        };

        const stripScheme = url => String(url).replace(/^https?:\/\/(www\.)?/i, '');

        const historyMatches = query => {
            if (!options.history || !historyEnabled()) return [];
            let list = [];
            try {
                list = JSON.parse(localStorage.getItem('browsing_history') || '[]');
            } catch { }
            if (!Array.isArray(list)) return [];
            const q = query.toLowerCase();
            return list
                .filter(entry => entry?.url && (stripScheme(entry.url).toLowerCase().includes(q) || String(entry.title || '').toLowerCase().includes(q)))
                .sort((a, b) => Number(stripScheme(b.url).toLowerCase().startsWith(q)) - Number(stripScheme(a.url).toLowerCase().startsWith(q)))
                .slice(0, 3)
                .map(entry => ({ kind: 'history', value: entry.url, title: entry.title || stripScheme(entry.url), url: entry.url }));
        };

        const close = () => {
            box.classList.remove('active');
            input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
            selected = -1;
        };

        const render = () => {
            if (!items.length) {
                box.replaceChildren();
                close();
                return;
            }
            const q = typed.trim().toLowerCase();
            box.replaceChildren(...items.map((item, index) => {
                const row = document.createElement('div');
                row.className = `suggestion-item${item.kind === 'history' ? ' is-history' : ''}`;
                row.id = `${listId}-${index}`;
                row.dataset.i = String(index);
                row.setAttribute('role', 'option');
                row.setAttribute('aria-selected', 'false');

                const icon = document.createElement('i');
                const looksLikeUrl = /^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(item.value);
                icon.className = item.kind === 'history'
                    ? 'fa-solid fa-clock-rotate-left'
                    : looksLikeUrl ? 'fa-solid fa-globe' : 'fa-solid fa-magnifying-glass';
                icon.setAttribute('aria-hidden', 'true');

                const text = document.createElement('span');
                text.className = 'suggestion-text';
                if (item.kind === 'history') {
                    const title = document.createElement('span');
                    title.className = 'suggestion-title';
                    title.textContent = item.title;
                    const url = document.createElement('span');
                    url.className = 'suggestion-url';
                    url.textContent = stripScheme(item.url);
                    text.append(title, url);
                } else if (q && item.value.toLowerCase().startsWith(q)) {
                    const rest = document.createElement('b');
                    rest.textContent = item.value.slice(q.length);
                    text.append(document.createTextNode(item.value.slice(0, q.length)), rest);
                } else {
                    text.textContent = item.value;
                }

                row.append(icon, text);
                return row;
            }));
            selected = -1;
            box.classList.add('active');
            input.setAttribute('aria-expanded', 'true');
        };

        const select = index => {
            const rows = box.querySelectorAll('.suggestion-item');
            selected = index;
            rows.forEach((row, i) => {
                row.classList.toggle('selected', i === index);
                row.setAttribute('aria-selected', String(i === index));
            });
            if (index >= 0 && rows[index]) {
                input.setAttribute('aria-activedescendant', rows[index].id);
                input.value = items[index].value;
            } else {
                input.removeAttribute('aria-activedescendant');
                input.value = typed;
            }
        };

        const choose = index => {
            const item = items[index];
            if (!item) return;
            input.value = item.value;
            close();
            submit(item);
        };

        const fetchSuggestions = query => {
            const id = ++requestId;
            const callback = `gcb_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
            const script = document.createElement('script');
            const cleanup = () => {
                delete window[callback];
                script.remove();
            };
            window[callback] = response => {
                cleanup();
                if (id !== requestId || query !== input.value.trim() || document.activeElement !== input) return;
                const local = historyMatches(query);
                const remote = (Array.isArray(response?.[1]) ? response[1] : [])
                    .filter(value => typeof value === 'string' && value.toLowerCase() !== query.toLowerCase())
                    .slice(0, Math.max(0, 6 - local.length))
                    .map(value => ({ kind: 'search', value }));
                items = [...local, ...remote];
                render();
            };
            script.onerror = cleanup;
            script.src = `https://suggestqueries.google.com/complete/search?client=chrome&q=${encodeURIComponent(query)}&callback=${callback}`;
            document.head.appendChild(script);
        };

        const update = () => {
            typed = input.value;
            const query = typed.trim();
            clearTimeout(timer);
            if (!query || /^[a-z][\w+.-]*:\/\//i.test(query)) {
                requestId++;
                items = [];
                close();
                return;
            }
            items = historyMatches(query);
            render();
            timer = setTimeout(() => fetchSuggestions(query), 80);
        };

        input.addEventListener('input', update);
        input.addEventListener('focus', () => {
            if (items.length && input.value === typed && typed.trim()) render();
        });
        input.addEventListener('blur', () => setTimeout(close, 120));
        input.addEventListener('keydown', e => {
            const visible = box.classList.contains('active');
            if (e.key === 'Enter') {
                if (e.isComposing) return;
                e.preventDefault();
                if (visible && selected >= 0) choose(selected);
                else {
                    close();
                    submit(null);
                }
                return;
            }
            if (e.key === 'Escape') {
                if (visible) {
                    e.preventDefault();
                    select(-1);
                    close();
                } else {
                    options.onEscape?.();
                }
                return;
            }
            if (!visible || !items.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
            e.preventDefault();
            const slots = items.length + 1;
            const position = selected + 1;
            const next = e.key === 'ArrowDown' ? (position + 1) % slots : (position + slots - 1) % slots;
            select(next - 1);
        });

        box.addEventListener('mousedown', e => e.preventDefault());
        box.addEventListener('click', e => {
            const row = e.target.closest('.suggestion-item');
            if (row) choose(Number(row.dataset.i));
        });
    }
};
