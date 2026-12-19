(function () {
    const style = document.createElement('style');
    style.textContent = `
        .notify-container { position: fixed; bottom: 24px; left: 50%; width: min(400px, calc(100vw - 24px)); transform: translateX(-50%); z-index: 2147483647; display: flex; flex-direction: column; gap: 8px; pointer-events: none; font-family: var(--font-family, 'Inter', sans-serif); align-items: center; }
        .notify-toast { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: rgba(15, 15, 15, 0.95); backdrop-filter: blur(10px); border: 1px solid var(--border, #1f1f1f); border-radius: 8px; color: #e4e4e7; font-size: 13px; max-width: 100%; width: 100%; box-sizing: border-box; box-shadow: 0 8px 16px rgba(0, 0, 0, 0.4); pointer-events: auto; transform: translateY(20px); opacity: 0; transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s ease; }
        .notify-toast.show { transform: translateY(0); opacity: 1; }
        .notify-toast.hiding { transform: translateY(20px); opacity: 0; }
        .notify-icon { width: 16px; height: 16px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .notify-icon svg { width: 100%; height: 100%; }
        .notify-content { flex: 1; display: flex; align-items: center; gap: 6px; overflow: hidden; white-space: nowrap; min-width: 0; }
        .notify-title { font-weight: 500; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex-shrink: 0; }
        .notify-separator { color: #52525b; font-weight: 700; flex-shrink: 0; }
        .notify-message { color: #a1a1aa; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
        .notify-close { background: none; border: none; color: #52525b; cursor: pointer; padding: 2px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-left: 4px; }
        .notify-close:hover { color: #fff; }
        .notify-close svg { width: 14px; height: 14px; }
        .notify-toast.success .notify-icon { color: #22c55e; }
        .notify-toast.error .notify-icon { color: #ef4444; }
        .notify-toast.warning .notify-icon { color: #f59e0b; }
        .notify-toast.info .notify-icon { color: #3b82f6; }
    `;
    document.head.appendChild(style);

    let container = null;
    const getContainer = () => container || (container = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'notify-container' })));

    const icons = {
        success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
        error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>',
        warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>',
        close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>'
    };

    let activeToasts = [];

    function notify(type, title, msg = '', dur = 4000) {
        const now = Date.now();
        const existing = activeToasts.find(t => t.type === type && (now - t.time) < 2000);
        
        if (existing && existing.element.parentNode) {
            existing.element.querySelector('.notify-title').textContent = title;
            if (msg) {
                let msgEl = existing.element.querySelector('.notify-message');
                if (!msgEl) {
                    const sep = document.createElement('div');
                    sep.className = 'notify-separator';
                    sep.textContent = '·';
                    msgEl = document.createElement('div');
                    msgEl.className = 'notify-message';
                    const content = existing.element.querySelector('.notify-content');
                    content.appendChild(sep);
                    content.appendChild(msgEl);
                }
                msgEl.textContent = msg;
            } else {
                const msgEl = existing.element.querySelector('.notify-message');
                const sep = existing.element.querySelector('.notify-separator');
                if (msgEl) msgEl.remove();
                if (sep) sep.remove();
            }
            existing.time = now;
            clearTimeout(existing.timer);
            existing.timer = setTimeout(existing.dismiss, dur);
            return;
        }

        const t = document.createElement('div');
        t.className = `notify-toast ${type}`;
        
        const contentHtml = msg 
            ? `<div class="notify-title"></div><div class="notify-separator">·</div><div class="notify-message"></div>`
            : `<div class="notify-title"></div>`;

        t.innerHTML = `
            <div class="notify-icon">${icons[type]}</div>
            <div class="notify-content">${contentHtml}</div>
            <button class="notify-close">${icons.close}</button>
        `;

        t.querySelector('.notify-title').textContent = title;
        if (msg) t.querySelector('.notify-message').textContent = msg;

        const dismiss = () => {
            t.classList.add('hiding');
            t.classList.remove('show');
            setTimeout(() => {
                t.remove();
                activeToasts = activeToasts.filter(x => x.element !== t);
            }, 300);
        };

        t.querySelector('.notify-close').onclick = dismiss;
        
        let timer = setTimeout(dismiss, dur);
        
        const toastObj = { type, time: now, element: t, dismiss, timer };
        activeToasts.push(toastObj);

        const cont = getContainer();
        cont.appendChild(t);
        
        const visible = Array.from(cont.children).filter(c => !c.classList.contains('hiding'));
        if (visible.length > 3) {
            const toRemove = visible.slice(0, visible.length - 3);
            toRemove.forEach(c => {
                const tr = activeToasts.find(x => x.element === c);
                if (tr) {
                    clearTimeout(tr.timer);
                    tr.dismiss();
                }
            });
        }

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                t.classList.add('show');
            });
        });
    }

    window.Notify = {
        success: (a, b, c) => notify('success', a, b, c),
        error: (a, b, c) => notify('error', a, b, c),
        warning: (a, b, c) => notify('warning', a, b, c),
        info: (a, b, c) => notify('info', a, b, c)
    };
})();
