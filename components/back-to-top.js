(function () {
    'use strict';

    const BUTTON_ID = 'back-to-top';

    function ensureButton() {
        let button = document.getElementById(BUTTON_ID);
        if (button) return button;
        button = document.createElement('button');
        button.id = BUTTON_ID;
        button.title = 'Back to Top';
        button.innerHTML = '<i class="fa-solid fa-chevron-up"></i>';
        document.body.appendChild(button);
        return button;
    }

    function initBackToTop() {
        const button = ensureButton();
        window.addEventListener('scroll', () => {
            button.classList.toggle('visible', window.scrollY > 300);
        }, { passive: true });
        button.addEventListener('click', () => {
            const start = window.pageYOffset;
            const startTime = performance.now();
            const duration = 600;
            function step(now) {
                const t = Math.min((now - startTime) / duration, 1);
                const ease = t < 0.5 ? 8 * Math.pow(t, 4) : 1 - Math.pow(-2 * t + 2, 4) / 2;
                window.scrollTo(0, start * (1 - ease));
                if (t < 1) requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initBackToTop);
    else initBackToTop();
})();
