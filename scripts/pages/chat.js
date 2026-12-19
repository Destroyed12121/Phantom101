class PhantomChat {
    readAiCfg() {
        // Admin config reaches SITE_CONFIG via dashboard -> xternal site_config -> footer merge; a missing per-model flag means enabled.
        const ai = (window.SITE_CONFIG && window.SITE_CONFIG.ai) || {};
        const text = Array.isArray(ai.textModels) && ai.textModels.length ? ai.textModels.slice()
            : ['groq/openai/gpt-oss-120b', 'deepseek/deepseek-v4-flash', 'openai/gpt-5.4-nano', 'openai/gpt-5-nano', 'minimax/minimax-m3', 'x-ai/grok-4.20', 'openai'];
        const GROQ_DEFAULT = 'groq/openai/gpt-oss-120b';
        if (!text.includes(GROQ_DEFAULT)) text.unshift(GROQ_DEFAULT);
        const image = Array.isArray(ai.imageModels) && ai.imageModels.length ? ai.imageModels.slice()
            : ['flux', 'turbo'];
        const tOn = (ai.textModelsEnabled && typeof ai.textModelsEnabled === 'object' && !Array.isArray(ai.textModelsEnabled)) ? ai.textModelsEnabled : {};
        const iOn = (ai.imageModelsEnabled && typeof ai.imageModelsEnabled === 'object' && !Array.isArray(ai.imageModelsEnabled)) ? ai.imageModelsEnabled : {};
        const enabledText = text.filter(m => tOn[m] !== false);
        const enabledImage = image.filter(m => iOn[m] !== false);
        return {
            text: (enabledText.length ? enabledText : text.slice(0, 1)),
            image: (enabledImage.length ? enabledImage : image.slice(0, 1)),
            defaultText: (ai.defaultTextModel && ai.defaultTextModel.startsWith('groq/'))
                ? ai.defaultTextModel
                : (enabledText.includes(GROQ_DEFAULT) ? GROQ_DEFAULT : ai.defaultTextModel || (enabledText[0] || text[0])),
            defaultImage: ai.defaultImageModel || (enabledImage[0] || image[0])
        };
    }

    isGroqModel(m) {
        return typeof m === 'string' && m.startsWith('groq/');
    }

    needsSearch(text) {
        if (!text || typeof text !== 'string') return false;
        const searchRegex = /\b(today|tonight|yesterday|last night|this morning|this afternoon|weather|forecast|news|latest|current|currently|who won|score|scores|price|stock|how many|happened|this week|right now|recent|recently|breaking|trending|happening|election|announced|released|live score|live scores|live event|live events|live game|live news)\b/i;
        if (searchRegex.test(text)) return true;
        return text.includes('?') && /\b(who|what|where|when|why|how)\b/i.test(text) && /\b(is|was|did|do|does|will)\b/i.test(text);
    }

    refreshAiCfg(reason) {
        const cfg = this.readAiCfg();
        this.workingTextModels = cfg.text.slice();
        this.workingImageModels = cfg.image.slice();
        if (!this.workingTextModels.includes(this.state.config.textModel)) {
            this.state.config.textModel = this.workingTextModels.includes(cfg.defaultText)
                ? cfg.defaultText : this.workingTextModels[0];
        }
        if (!this.workingImageModels.includes(this.state.config.imageModel)) {
            this.state.config.imageModel = this.workingImageModels.includes(cfg.defaultImage)
                ? cfg.defaultImage : this.workingImageModels[0];
        }
        if (!this.state.models.text.length || reason === 'remote') {
            this.state.models.text = this.workingTextModels.slice();
        } else {
            this.state.models.text = this.state.models.text.filter(m => this.workingTextModels.includes(m));
            if (!this.state.models.text.length) this.state.models.text = this.workingTextModels.slice();
        }
        if (!this.state.models.image.length || reason === 'remote') {
            this.state.models.image = this.workingImageModels.slice();
        } else {
            this.state.models.image = this.state.models.image.filter(m => this.workingImageModels.includes(m));
            if (!this.state.models.image.length) this.state.models.image = this.workingImageModels.slice();
        }
        if (this.dom && this.dom.modelSelect) this.updateModelSelect();
    }

    constructor() {
        // Verified 2026-09-26: only these text models answer OK; search and community models are forbidden.
        const aiCfg = this.readAiCfg();
        this.workingTextModels = aiCfg.text;
        this.workingImageModels = aiCfg.image;
        this.state = {
            conversations: [],
            currentId: null,
            models: { text: [], image: [] },
            config: {
                textModel: aiCfg.defaultText,
                imageModel: aiCfg.defaultImage,
                mode: 'text',
                autoSave: true
            }
        };

        this.placeholders = [
            "what's the weather today?",
            "help me with my homework",
            "what happened in the last nba game?",
            "help me finish the worksheet in this picture",
            "write a poem about the stars"
        ];

        this.dom = {};
        this.storageKey = 'phantom_ai_data';
        this.apiKey = 'sk_j66iDfX2lPbTZ2Otb9MI7xje7kRZQUyE';
        this.baseTextUrl = 'https://gen.pollinations.ai/v1/chat/completions';
        this.groqProxyUrl = 'https://chat.leelive2021.workers.dev/ai';
        this.baseImageUrl = 'https://gen.pollinations.ai/image/';
        this.currentAttachments = [];

        this.init();
    }

    init() {
        this.cacheDOM();
        this.loadState();
        this.bindEvents();
        window.addEventListener('settings-changed', () => this.refreshAiCfg());
        window.addEventListener('phantom-server-config', () => this.refreshAiCfg('remote'));
        this.fetchModels();
        this.render();
        this.startPlaceholderAnimation();

        this.dom.input.focus();
        setTimeout(() => this.dom.input.focus(), 50);
        setTimeout(() => this.dom.input.focus(), 500);
    }

    cacheDOM() {
        this.dom = {
            app: document.getElementById('chatApp'),
            sidebar: document.getElementById('chatSidebar'),
            sidebarOverlay: document.getElementById('sidebarOverlay'),
            chatBody: document.getElementById('chatBody'),
            input: document.getElementById('chatInput'),
            sendBtn: document.getElementById('sendBtn'),
            stopBtn: document.getElementById('stopBtn'),
            modelSelect: document.getElementById('modelSelector'),
            hero: document.getElementById('heroSection'),
            convList: document.getElementById('conversationsList'),
            title: document.getElementById('chatTitle'),
            attachBtn: document.getElementById('attachBtn'),
            attachMenu: document.getElementById('attachMenu'),
            uploadFileBtn: document.getElementById('uploadFileBtn'),
            takePhotoBtn: document.getElementById('takePhotoBtn'),
            screenshotBtn: document.getElementById('screenshotBtn'),
            fileInput: document.getElementById('fileInput'),
            cameraInput: document.getElementById('cameraInput'),
            attachmentPreview: document.getElementById('attachmentPreview'),
            inputContainer: document.getElementById('inputContainer'),
            mainContent: document.getElementById('mainContent')
        };
    }

    bindEvents() {
        document.addEventListener('click', (e) => {
            const target = e.target;

            if (target.closest('#menuToggle') || target.closest('#sidebarToggle')) {
                this.toggleSidebar();
            }
            if (target.closest('#newChatBtn')) {
                this.createConversation();
            }
            if (target.closest('.mode-btn') && !target.closest('#attachBtn')) {
                this.setMode(target.closest('.mode-btn').dataset.mode);
            }
            if (target.id === 'sidebarOverlay') {
                this.toggleSidebar(false);
            }
            if (this.dom.attachMenu && this.dom.attachMenu.classList.contains('active')) {
                if (!target.closest('.attach-dropdown-container')) {
                    this.dom.attachMenu.classList.remove('active');
                }
            }
        });

        this.dom.input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
            if (e.ctrlKey && e.shiftKey && e.key === 'S') {
                e.preventDefault();
                this.takeScreenshot();
            }
        });

        if (this.dom.stopBtn) {
            this.dom.stopBtn.addEventListener('click', () => {
                if (this.abortController) {
                    this.abortController.abort();
                }
            });
        }

        this.dom.input.addEventListener('input', () => {
            this.autoResizeInput();
            this.updateSendButton();
        });

        this.dom.input.addEventListener('paste', (e) => {
            const items = (e.clipboardData || e.originalEvent.clipboardData).items;
            const files = [];
            for (const item of items) {
                if (item.kind === 'file') {
                    files.push(item.getAsFile());
                }
            }
            if (files.length > 0) {
                this.handleFiles(files);
            }
        });

        if (this.dom.attachBtn) {
            this.dom.attachBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.dom.attachMenu.classList.toggle('active');
            });
        }

        if (this.dom.uploadFileBtn) {
            this.dom.uploadFileBtn.addEventListener('click', () => {
                this.dom.attachMenu.classList.remove('active');
                this.dom.fileInput.click();
            });
        }
        if (this.dom.takePhotoBtn) {
            this.dom.takePhotoBtn.addEventListener('click', () => {
                this.dom.attachMenu.classList.remove('active');
                
                if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
                    navigator.mediaDevices.enumerateDevices().then(devices => {
                        const hasCamera = devices.some(device => device.kind === 'videoinput');
                        if (!hasCamera) {
                            if (window.Notify) window.Notify.warning('No Camera Found', 'A camera is required to take a photo.');
                        }
                    });
                }
                
                this.dom.cameraInput.click();
            });
        }

        if (this.dom.screenshotBtn) {
            this.dom.screenshotBtn.addEventListener('click', () => {
                this.dom.attachMenu.classList.remove('active');
                this.takeScreenshot();
            });
        }

        if (this.dom.fileInput) {
            this.dom.fileInput.addEventListener('change', (e) => {
                const files = Array.from(e.target.files);
                this.handleFiles(files);
                e.target.value = ''; 
            });
        }

        if (this.dom.cameraInput) {
            this.dom.cameraInput.addEventListener('change', (e) => {
                const files = Array.from(e.target.files);
                this.handleFiles(files);
                e.target.value = ''; 
            });
        }

        if (this.dom.inputContainer) {
            this.dom.inputContainer.addEventListener('dragover', (e) => {
                e.preventDefault();
                this.dom.inputContainer.classList.add('dragover');
            });
            this.dom.inputContainer.addEventListener('dragleave', (e) => {
                e.preventDefault();
                this.dom.inputContainer.classList.remove('dragover');
            });
            this.dom.inputContainer.addEventListener('drop', (e) => {
                e.preventDefault();
                this.dom.inputContainer.classList.remove('dragover');
                if (e.dataTransfer.files) {
                    const files = Array.from(e.dataTransfer.files);
                    this.handleFiles(files);
                }
            });
        }

        this.dom.modelSelect.addEventListener('change', (e) => {
            const key = this.state.config.mode === 'text' ? 'textModel' : 'imageModel';
            this.state.config[key] = e.target.value;
            this.saveState();
        });

        this.dom.sendBtn.addEventListener('click', () => this.sendMessage());
    }

    updateSendButton() {
        const hasText = this.dom.input.value.trim().length > 0;
        const hasAttachments = this.currentAttachments.length > 0;
        this.dom.sendBtn.disabled = !hasText && !hasAttachments;
    }

    async handleFiles(files) {
        const remainingSpace = 3 - this.currentAttachments.length;
        if (remainingSpace <= 0) {
            if (window.Notify) window.Notify.error('Limit Reached', 'Maximum 3 attachments are currently allowed');
            return;
        }

        if (files.length > remainingSpace) {
            if (window.Notify) window.Notify.warning('Limit Reached', `Only ${remainingSpace} attachment(s) will be added to stay under the 3 file limit`);
        }

        const filesToAdd = files.slice(0, remainingSpace);

        for (const file of filesToAdd) {
            if (file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const next = [...this.currentAttachments, { type: 'image', data: e.target.result }];
                    if (!this.checkAttachmentsSize(next)) return;
                    this.currentAttachments = next;
                    this.renderAttachments();
                    this.updateSendButton();
                };
                reader.readAsDataURL(file);
            } else {
                const reader = new FileReader();
                reader.onload = (e) => {
                    let textData = e.target.result;
                    const MAX_CHARS = 15000;
                    if (textData.length > MAX_CHARS) {
                        textData = textData.substring(0, MAX_CHARS) + "\n\n... (File truncated for length) ...";
                        if (window.Notify) window.Notify.warning('File Truncated', `The file "${file.name}" was truncated to 15,000 characters to fit memory limits.`);
                    }
                    const next = [...this.currentAttachments, { type: 'file', name: file.name, data: textData }];
                    if (!this.checkAttachmentsSize(next)) return;
                    this.currentAttachments = next;
                    this.renderAttachments();
                    this.updateSendButton();
                };
                reader.readAsText(file);
            }
        }
    }

    // Images are base64 dataURLs, so measure encoded bytes (~4/3) against the 5MB cap.
    attachmentsByteSize(list) {
        let bytes = 0;
        for (const a of (list || this.currentAttachments)) {
            if (typeof a?.data === 'string') bytes += Math.ceil(a.data.length * 3 / 4);
        }
        return bytes;
    }

    checkAttachmentsSize(next) {
        const MAX_BYTES = 5 * 1024 * 1024;
        const bytes = this.attachmentsByteSize(next);
        if (bytes <= MAX_BYTES) return true;
        const mb = (bytes / 1048576).toFixed(1);
        if (window.Notify) window.Notify.error('Attachments too large', `${mb}MB attached — 5MB cap. Remove one or use a smaller image (large sets spill to IndexedDB).`);
        return false;
    }

    async takeScreenshot() {
        try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
                if (window.Notify) window.Notify.error('Feature Unavailable', 'Screen capture is not supported in this browser.');
                return;
            }

            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: { cursor: "always" },
                audio: false
            });

            const video = document.createElement('video');
            video.srcObject = stream;
            
            await new Promise((resolve) => {
                video.onloadedmetadata = () => {
                    video.play().then(resolve);
                };
            });

            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

            const dataUrl = canvas.toDataURL('image/png');

            stream.getTracks().forEach(track => track.stop());

            if (this.currentAttachments.length >= 3) {
                 if (window.Notify) window.Notify.error('Limit Reached', 'Maximum 3 attachments allowed. Please remove one first.');
                 return;
            }

            if (!this.checkAttachmentsSize([...this.currentAttachments, { type: 'image', data: dataUrl }])) return;
            this.currentAttachments.push({ type: 'image', data: dataUrl });
            this.renderAttachments();
            this.updateSendButton();

            if (window.Notify) window.Notify.success('Captured', 'Screenshot added to attachments');
            
        } catch (err) {
            console.error('Screenshot error:', err);
            if (err.name !== 'NotAllowedError') { 
                if (window.Notify) window.Notify.error('Capture Failed', 'Could not take screenshot: ' + err.message);
            }
        }
    }

    removeAttachment(index) {
        this.currentAttachments.splice(index, 1);
        this.renderAttachments();
        this.updateSendButton();
    }

    renderAttachments() {
        if (!this.dom.attachmentPreview) return;
        
        if (this.currentAttachments.length === 0) {
            this.dom.attachmentPreview.style.display = 'none';
            this.dom.attachmentPreview.innerHTML = '';
            return;
        }

        this.dom.attachmentPreview.style.display = 'flex';
        this.dom.attachmentPreview.innerHTML = this.currentAttachments.map((item, index) => {
            if (item.type === 'image') {
                return `
                    <div class="attachment-item">
                        <img src="${item.data}" alt="attachment">
                        <button class="attachment-remove" onclick="phantomChat.removeAttachment(${index})">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                `;
            } else {
                return `
                    <div class="attachment-item file-item" title="${item.name}">
                        <i class="fas fa-file-alt"></i>
                        <span class="file-name">${item.name}</span>
                        <button class="attachment-remove" onclick="phantomChat.removeAttachment(${index})">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                `;
            }
        }).join('');
    }

    startPlaceholderAnimation() {
        let index = 0;
        let charIndex = 0;
        let isDeleting = false;
        let speed = 80;

        const type = () => {
            const current = this.placeholders[index];
            if (!this.dom.input) return;

            const cursor = isDeleting || charIndex < current.length ? '|' : '';
            this.dom.input.placeholder = current.substring(0, charIndex) + cursor;

            if (isDeleting) {
                charIndex--;
                speed = Math.max(30, 50 - charIndex);
            } else {
                charIndex++;
                speed = Math.max(40, 80 - charIndex);
            }

            if (!isDeleting && charIndex === current.length + 1) {
                isDeleting = true;
                speed = 6000;
            } else if (isDeleting && charIndex === -1) {
                isDeleting = false;
                index = (index + 1) % this.placeholders.length;
                charIndex = 0;
                speed = 1000;
            }

            this.placeholderTimeout = setTimeout(type, speed);
        };

        this.placeholderTimeout = setTimeout(type, 4000);
        
        this.dom.input.addEventListener('focus', () => {
            clearTimeout(this.placeholderTimeout);
            this.dom.input.placeholder = '';
        });

        this.dom.input.addEventListener('blur', () => {
            if (!this.dom.input.value) {
                clearTimeout(this.placeholderTimeout);
                type();
            }
        });
    }

    autoResizeInput() {
        const el = this.dom.input;
        el.style.height = 'auto';
        el.style.height = Math.min(el.scrollHeight, 200) + 'px';
    }

    toggleSidebar(force) {
        const isDesktop = window.innerWidth > 768;
        const sidebar = this.dom.sidebar;

        if (isDesktop) {
            const isOpen = !sidebar.classList.contains('collapsed');
            const newState = force !== undefined ? force : !isOpen;
            sidebar.classList.toggle('collapsed', !newState);
            this.dom.app.classList.toggle('sidebar-collapsed', !newState);
        } else {
            const isOpen = sidebar.classList.contains('active');
            const newState = force !== undefined ? force : !isOpen;
            sidebar.classList.toggle('active', newState);
            this.dom.sidebarOverlay?.classList.toggle('active', newState);
        }
    }

    scrollToBottom() {
        requestAnimationFrame(() => {
            this.dom.chatBody.scrollTop = this.dom.chatBody.scrollHeight;
        });
    }

    async copyImage(imgElement) {
        try {
            if (!imgElement.complete) {
                await new Promise(resolve => imgElement.onload = resolve);
            }

            const canvas = document.createElement('canvas');
            canvas.width = imgElement.naturalWidth || imgElement.width;
            canvas.height = imgElement.naturalHeight || imgElement.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(imgElement, 0, 0);

            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);

            if (window.Notify) window.Notify.success('Copied', 'Image copied to clipboard');
        } catch (err) {
            console.error('Image copy failed:', err);
            if (window.Notify) window.Notify.error('Failed', 'Could not copy image');
        }
    }


    copyText(text) {
        navigator.clipboard.writeText(text).then(() => {
            if (window.Notify) window.Notify.success('Copied', 'Text copied to clipboard');
        }).catch(() => {
            if (window.Notify) window.Notify.error('Failed', 'Could not copy text');
        });
    }

    async fetchModels() {
        try {
            const headers = { 'Authorization': `Bearer ${this.apiKey}` };
            const [textRes, imageRes] = await Promise.all([
                fetch('https://gen.pollinations.ai/models', { headers }),
                fetch('https://gen.pollinations.ai/image/models', { headers })
            ]);

            const textData = await textRes.json();
            if (Array.isArray(textData) && textData.length && typeof textData[0] === 'object') {
                const live = textData
                    .filter(m => m.output_modalities?.includes('text'))
                    .map(m => m.name)
                    .filter(n => this.workingTextModels.includes(n));
                // Groq models aren't in the Pollinations catalog: keep them first.
                const groqLive = this.workingTextModels.filter(m => this.isGroqModel(m));
                if (live.length) this.state.models.text = groqLive.concat(live.filter(m => !groqLive.includes(m)));
            }

            const imageData = await imageRes.json();
            if (Array.isArray(imageData) && imageData.length && typeof imageData[0] === 'object') {
                const names = imageData
                    .filter(m => m.output_modalities?.includes('image'))
                    .map(m => m.name);
                const live = this.workingImageModels.filter(m => names.includes(m) || ['flux', 'turbo'].includes(m));
                if (live.length) this.state.models.image = live;
            }

            if (!this.state.models.text.length) {
                this.state.models.text = [...this.workingTextModels];
            }
            if (!this.state.models.image.length) {
                this.state.models.image = [...this.workingImageModels];
            }
            if (!this.state.models.text.includes(this.state.config.textModel)) {
                this.state.config.textModel = this.state.models.text[0];
            }
            if (!this.state.models.image.includes(this.state.config.imageModel)) {
                this.state.config.imageModel = this.state.models.image[0];
            }

            this.updateModelSelect();
        } catch {
            this.state.models.text = [...this.workingTextModels];
            this.state.models.image = [...this.workingImageModels];
            this.updateModelSelect();
        }
    }

    updateModelSelect() {
        const models = this.state.models[this.state.config.mode];
        const current = this.state.config.mode === 'text'
            ? this.state.config.textModel
            : this.state.config.imageModel;

        this.dom.modelSelect.innerHTML = models.map(m =>
            `<option value="${m}" ${m === current ? 'selected' : ''}>${this.formatModelName(m)}</option>`
        ).join('');
    }

    setMode(mode) {
        if (mode !== 'text' && mode !== 'image') return;

        this.state.config.mode = mode;
        document.querySelectorAll('.mode-btn').forEach(btn => {
            const on = btn.dataset.mode === mode;
            btn.classList.toggle('active', on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        this.updateModelSelect();
        this.saveState();
    }

    capitalize(str) {
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    formatModelName(model) {
        const name = String(model).split('/').filter(Boolean).pop() || String(model);
        const known = { gpt: 'GPT', oss: 'OSS', openai: 'OpenAI', deepseek: 'DeepSeek', minimax: 'MiniMax', llama: 'Llama', qwen: 'Qwen', grok: 'Grok', glm: 'GLM' };
        const words = name.split('-').map(w => {
            const k = w.toLowerCase();
            if (known[k]) return known[k];
            if (/^[a-z]?\d[\d.]*[a-z]?$/i.test(w)) return w.toUpperCase();
            return this.capitalize(w);
        });
        if (words[0] === 'GPT' && words.length > 1) words.splice(0, 2, 'GPT-' + words[1]);
        return words.join(' ');
    }

    loadState() {
        try {
            const saved = JSON.parse(localStorage.getItem(this.storageKey));
            if (saved) {
                this.state.conversations = saved.conversations || [];
                this.state.currentId = saved.currentId;
                Object.assign(this.state.config, saved.config);
                if (!this.workingTextModels.includes(this.state.config.textModel)) {
                    this.state.config.textModel = this.workingTextModels[0];
                }
                if (!this.workingImageModels.includes(this.state.config.imageModel)) {
                    this.state.config.imageModel = this.workingImageModels[0];
                }
                this.state.config.mode = 'text'; 
            }
        } catch { }

        if (!this.state.conversations.length) {
            this.createConversation();
        } else if (!this.state.currentId) {
            this.state.currentId = this.state.conversations[0].id;
        }
    }

    saveState() {
        if (!this.state.config.autoSave) return;
        localStorage.setItem(this.storageKey, JSON.stringify({
            conversations: this.state.conversations,
            currentId: this.state.currentId,
            config: this.state.config
        }));
    }

    createConversation() {
        let conv = this.state.conversations.find(c => !c.messages.length);
        if (conv) {
            this.state.conversations = [conv, ...this.state.conversations.filter(c => c !== conv)];
        } else {
            conv = { id: Date.now().toString(), title: 'new chat', messages: [], createdAt: Date.now() };
            this.state.conversations.unshift(conv);
        }
        this.state.currentId = conv.id;
        this.setMode('text');
        this.render();
        this.dom.input.focus();
        this.saveState();
    }

    deleteConversation(id) {
        this.state.conversations = this.state.conversations.filter(c => c.id !== id);

        if (this.state.currentId === id) {
            this.state.currentId = this.state.conversations[0]?.id;
            if (!this.state.currentId) this.createConversation();
        }

        this.render();
        this.saveState();
    }

    get currentConversation() {
        return this.state.conversations.find(c => c.id === this.state.currentId);
    }

    loadConversation(id) {
        this.state.currentId = id;
        this.render();
        if (window.innerWidth <= 768) this.toggleSidebar(false);
    }

    async sendMessage() {
        const text = this.dom.input.value.trim();
        const hasAttachments = this.currentAttachments.length > 0;
        if (!text && !hasAttachments) return;

        const attachmentsToSend = [...this.currentAttachments];
        
        this.dom.input.value = '';
        this.currentAttachments = [];
        this.renderAttachments();
        this.autoResizeInput();
        this.updateSendButton();

        const conv = this.currentConversation;
        if (!conv) return;

        const isFirstMessage = !conv.messages.length;
        if (isFirstMessage && this.dom.mainContent.classList.contains('welcome-active')) {
            this.dom.mainContent.classList.add('welcome-exit');
            await new Promise(r => setTimeout(r, 150));
            this.dom.mainContent.classList.remove('welcome-active', 'welcome-exit');
            this.dom.hero.style.display = 'none';
        }

        const msgObj = { role: 'user', content: text, type: 'text' };
        
        const imageAttachments = attachmentsToSend.filter(a => a.type === 'image').map(a => a.data);
        const fileAttachments = attachmentsToSend.filter(a => a.type === 'file');

        if (imageAttachments.length > 0) {
            msgObj.images = imageAttachments;
        }
        if (fileAttachments.length > 0) {
            msgObj.files = fileAttachments;
        }
        
        conv.messages.push(msgObj);
        this.appendMessage(msgObj);

        if (conv.messages.length === 1) {
            conv.title = text.length > 35 ? text.substring(0, 35) + '...' : text;
            this.dom.title.textContent = conv.title;
            this.renderConversationList();
        }

        if (this.state.config.mode === 'image') {
            await this.generateImage(text || "Random image", conv);
        } else {
            await this.generateText(text, conv, attachmentsToSend);
        }

        this.saveState();
    }

    async generateText(input, conv, currentAttachments = []) {
        const thinkingId = 'thinking-' + Date.now();
        const thinkingEl = this.appendMessage({ role: 'ai', id: thinkingId, isThinking: true });

        this.abortController = new AbortController();
        if (this.dom.stopBtn) this.dom.stopBtn.style.display = 'flex';
        if (this.dom.sendBtn) this.dom.sendBtn.style.display = 'none';

        let fullContent = '';
        let messageId = 'msg-' + Date.now();
        let messageEl = null;

        let targetModel = this.workingTextModels.includes(this.state.config.textModel)
            ? this.state.config.textModel
            : this.workingTextModels[0];
        const searchModel = this.workingTextModels.includes('groq/openai/gpt-oss-120b')
            ? 'groq/openai/gpt-oss-120b'
            : (this.workingTextModels.find(m => this.isGroqModel(m)) || this.workingTextModels[0]);
        const wantsSearch = this.needsSearch(input);
        const autoSearchAllowed = !window.Settings || window.Settings.getAll().autoSwitchSearch !== false;

        if (wantsSearch && autoSearchAllowed && targetModel !== searchModel) {
            targetModel = searchModel;
            if (window.Notify) window.Notify.info('Model Switched', 'Switched to ' + this.formatModelName(searchModel) + ' for real-time info. You may disable this in settings.');

            if (this.dom.modelSelect && [...this.dom.modelSelect.options].some(o => o.value === searchModel)) {
                this.dom.modelSelect.value = searchModel;
                this.state.config.textModel = searchModel;
                this.saveState();
            }
        }

        try {
            const contextLimit = (window.Settings && Settings.getAll().aiContextWindow) || 10;
            const userSystemPrompt = (window.Settings && window.Settings.get('aiPrompt')) || window.SITE_CONFIG?.ai?.defaultSystemPrompt || 'You are Phantom AI, a helpful and knowledgeable assistant. Use Markdown formatting. Use KaTeX for mathematical formulas (e.g., use $ for inline and $$ for block math). Be concise but thorough.';
            const messages = [
                { role: 'system', content: userSystemPrompt + (this.isGroqModel(targetModel) ? ' You have a built-in browser_search tool and CAN look up real-time information from the web. Whenever a question involves current events, recent facts, prices, scores, weather, or anything that may have changed recently, use browser search to look it up instead of answering from memory. Never say you cannot browse the internet, access real-time information, or lack access to external data.' : '') },
                ...conv.messages.slice(-contextLimit).map(m => {
                    let messageContent = m.content || "Image description request";
                    
                    if (m.files && m.files.length > 0) {
                        const filesContext = m.files.map(f => `\n\nFile: ${f.name}\n\`\`\`\n${f.data}\n\`\`\``).join('');
                        messageContent += filesContext;
                    }

                    if (m.images && m.images.length > 0) {
                        messageContent = [{ type: 'text', text: messageContent }];
                        m.images.forEach(img => {
                            messageContent.push({ type: 'image_url', image_url: { url: img } });
                        });
                    }
                    
                    return {
                        role: m.role === 'ai' ? 'assistant' : m.role,
                        content: messageContent
                    };
                })
            ];

            const useGroq = this.isGroqModel(targetModel);
            const res = await fetch(useGroq ? this.groqProxyUrl : this.baseTextUrl, {
                method: 'POST',
                headers: useGroq
                    ? { 'Content-Type': 'application/json' }
                    : {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${this.apiKey}`
                    },
                signal: this.abortController.signal,
                body: JSON.stringify({
                    messages,
                    model: targetModel,
                    seed: Math.floor(Math.random() * 1000000),
                    stream: true,
                    browserSearch: useGroq && wantsSearch
                })
            });

            if (!res.ok) throw new Error(`API Error: ${res.status}`);

            thinkingEl?.remove();

            messageEl = this.appendMessage({ role: 'ai', content: '', id: messageId });
            const textContainer = messageEl.querySelector('.message-text');

            const reader = res.body.getReader();
            const decoder = new TextDecoder();

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value);
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const dataStr = line.slice(6);
                        if (dataStr === '[DONE]') break;

                        try {
                            const data = JSON.parse(dataStr);
                            const content = data.choices[0]?.delta?.content || '';
                            if (content) {
                                fullContent += content;

                                if (conv.id === this.state.currentId) {
                                    if (messageEl.parentNode) {
                                        // Stream plain text: marked+highlight+katex per chunk corrupts partial fences/math, so highlight once after the stream closes.
                                        textContainer.textContent = fullContent;
                                        this.scrollToBottom();
                                    }
                                }
                            }
                        } catch (e) {
                        }
                    }
                }
            }
            conv.messages.push({ role: 'ai', content: fullContent, type: 'text' });
            this.saveState();

            if (conv.id === this.state.currentId) {
                if (messageEl.parentNode) {
                    textContainer.innerHTML = this.processMarkdown(fullContent);
                    this.finalizeMessageRendering(messageEl, fullContent, 'text');
                    this.scrollToBottom();
                }
            }

        } catch (err) {
            if (err.name === 'AbortError') {
                const finalContent = fullContent || '*(Generation stopped)*';
                conv.messages.push({ role: 'ai', content: finalContent, type: 'text' });
                this.saveState();

                if (conv.id === this.state.currentId) {
                    const el = document.getElementById(messageId) || document.getElementById(thinkingId);
                    if (el && el.parentNode) {
                        const textContainer = el.querySelector('.message-text');
                        if (textContainer) {
                            textContainer.innerHTML = this.processMarkdown(finalContent);
                            if (fullContent) this.finalizeMessageRendering(el, finalContent, 'text');
                        }
                        this.scrollToBottom();
                        
                        if (el.id === thinkingId) {
                           el.classList.remove('thinking-dots');
                        }
                    } else {
                        this.render();
                    }
                }
            } else {
                const el = document.getElementById(thinkingId);
                if (el && el.parentNode) {
                    el.querySelector('.message-text').innerHTML =
                        `<span style="color: var(--error)">Failed to get response: ${err.message}</span>`;
                } else {
                    this.appendMessage({ role: 'ai', content: `Error: ${err.message}`, type: 'text' });
                }
            }
        } finally {
            this.abortController = null;
            if (this.dom.stopBtn) this.dom.stopBtn.style.display = 'none';
            if (this.dom.sendBtn) this.dom.sendBtn.style.display = 'flex';
        }
    }

    async generateImage(prompt, conv) {
        const seed = Math.floor(Math.random() * 1000000);
        const url = `${this.baseImageUrl}${encodeURIComponent(prompt)}?model=${this.state.config.imageModel}&nologo=true&seed=${seed}&key=${this.apiKey}`;

        conv.messages.push({ role: 'ai', content: url, prompt, type: 'image' });
        this.saveState();
        
        if (conv.id === this.state.currentId) {
            this.appendMessage({ role: 'ai', content: url, prompt, type: 'image' });
            this.scrollToBottom();
        }
    }

    retryLast(index) {
        const conv = this.currentConversation;
        if (!conv || conv.messages.length === 0) return;

        let targetIndex = -1;

        if (index !== undefined) {
            if (conv.messages[index].role === 'user') {
                targetIndex = index;
            } else {
                for (let i = index - 1; i >= 0; i--) {
                    if (conv.messages[i].role === 'user') {
                        targetIndex = i;
                        break;
                    }
                }
            }
        } else {
            for (let i = conv.messages.length - 1; i >= 0; i--) {
                if (conv.messages[i].role === 'user') {
                    targetIndex = i;
                    break;
                }
            }
        }

        if (targetIndex !== -1) {
            const text = conv.messages[targetIndex].content;
            conv.messages = conv.messages.slice(0, targetIndex + 1);
            this.render();
            this.dom.input.value = text;
            this.sendMessage();
        }
    }

    editMessage(index) {
        const conv = this.currentConversation;
        if (!conv || !conv.messages[index]) return;

        const text = conv.messages[index].content;
        conv.messages = conv.messages.slice(0, index);
        this.render();
        this.dom.input.value = text;
        this.dom.input.focus();
        this.autoResizeInput();
    }

    speakText(text, btn) {
        if (!window.speechSynthesis) {
            if (window.Notify) window.Notify.error('Feature Unavailable', 'Speech synthesis not supported');
            return;
        }

        if (window.speechSynthesis.speaking) {
            window.speechSynthesis.cancel();
            this.resetSpeechIcons();
            return;
        }

        this.resetSpeechIcons();
        const icon = btn.querySelector('i');
        if (icon) {
            icon.className = 'fas fa-times'; 
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;

        const voices = window.speechSynthesis.getVoices();
        const preferred = voices.find(v => v.name.includes('Google') || v.name.includes('Natural')) || voices[0];
        if (preferred) utterance.voice = preferred;

        utterance.onend = () => this.resetSpeechIcons();
        utterance.onerror = () => this.resetSpeechIcons();

        window.speechSynthesis.speak(utterance);
    }

    resetSpeechIcons() {
        document.querySelectorAll('.speak-btn i').forEach(i => {
            i.className = 'fas fa-volume-up';
        });
    }

    renderConversationList() {
        const list = this.state.conversations.filter(c => c.messages.length);
        if (!list.length) {
            this.dom.convList.innerHTML = '<p class="conv-empty">nothing here yet.</p>';
            return;
        }
        this.dom.convList.innerHTML = list.map(c => `
            <div class="conversation-item ${c.id === this.state.currentId ? 'active' : ''}">
                <button type="button" class="conversation-title" onclick="phantomChat.loadConversation('${c.id}')">${this.escapeHtml(c.title)}</button>
                <button type="button" class="delete-btn" title="Delete chat" aria-label="Delete chat" onclick="phantomChat.deleteConversation('${c.id}')">
                    <i class="fas fa-trash" aria-hidden="true"></i>
                </button>
            </div>
        `).join('');
    }

    render() {
        const conv = this.currentConversation;
        this.renderConversationList();
        this.dom.chatBody.innerHTML = '';

        if (!conv || !conv.messages.length) {
            this.dom.mainContent.classList.add('welcome-active');
            this.dom.hero.style.display = 'block';
            this.dom.title.textContent = '';
        } else {
            this.dom.mainContent.classList.remove('welcome-active');
            this.dom.hero.style.display = 'none';
            this.dom.title.textContent = conv.title;
            conv.messages.forEach((msg, idx) => this.appendMessage({ ...msg, index: idx }));
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    processMarkdown(content) {
        if (!window.marked || typeof window.marked.parse !== 'function') return this.escapeHtml(content);

        const mathBlocks = [];
        let placeholderCount = 0;

        content = content.replace(/\$\$([\s\S]+?)\$\$/g, (match) => {
            const placeholder = `M_${placeholderCount++}_`;
            mathBlocks.push({ placeholder, content: match });
            return placeholder;
        });

        content = content.replace(/\\begin\{([a-z*]+)\}[\s\S]+?\\end\{\1\}/g, (match) => {
            const placeholder = `M_${placeholderCount++}_`;
            mathBlocks.push({ placeholder, content: match });
            return placeholder;
        });

        content = content.replace(/\\\[([\s\S]+?)\\\]/g, (match) => {
            const placeholder = `M_${placeholderCount++}_`;
            mathBlocks.push({ placeholder, content: match });
            return placeholder;
        });

        content = content.replace(/\\\(([\s\S]+?)\\\)/g, (match) => {
            const placeholder = `M_${placeholderCount++}_`;
            mathBlocks.push({ placeholder, content: match });
            return placeholder;
        });

        content = content.replace(/\$([^\$\n]+?)\$/g, (match) => {
            const placeholder = `M_${placeholderCount++}_`;
            mathBlocks.push({ placeholder, content: match });
            return placeholder;
        });

        let html;
        try {
            html = window.marked.parse(content);
        } catch (e) {
            return this.escapeHtml(content);
        }

        mathBlocks.forEach(({ placeholder, content: original }) => {
            html = html.replace(placeholder, () => original);
        });

        return html;
    }

    appendMessage({ role, content, type = 'text', prompt, id, isThinking, index, images, files, conversationId }) {
        if (conversationId && conversationId !== this.state.currentId) return null;
        
        this.dom.hero.style.display = 'none';

        const div = document.createElement('div');
        div.className = `message ${role}-message`;
        if (id) div.id = id;

        let messageHtml = '';

        if (isThinking) {
            messageHtml = '<span class="thinking-dots">thinking</span>';
        } else if (type === 'image' && role === 'ai') {
            messageHtml = `
                <p class="image-prompt">${this.escapeHtml(prompt)}</p>
                <div class="image-container">
                    <img src="${content}" 
                         class="generated-image" 
                         alt="${this.escapeHtml(prompt)}"
                         crossorigin="anonymous"
                         loading="lazy"
                         onclick="phantomChat.copyImage(this)"
                         onload="this.classList.add('loaded')"
                         onerror="this.parentElement.innerHTML='<div class=\\'image-loader\\'><i class=\\'fas fa-exclamation-triangle\\'></i><p>failed to load</p></div>'">
                    <div class="image-loader">
                        <i class="fas fa-spinner fa-spin"></i>
                        <span>generating</span>
                    </div>
                </div>
            `;
        } else {
            messageHtml = content ? this.processMarkdown(content) : '';
            if (images && images.length > 0) {
                const imgsHtml = `<div class="message-images">` + 
                    images.map(img => `<img src="${img}" class="message-image" alt="User uploaded image">`).join('') + 
                    `</div>`;
                messageHtml += imgsHtml;
            }
            if (files && files.length > 0) {
                const filesHtml = `<div class="message-files">` +
                    files.map((f, i) => {
                        const uniqueId = `file-${Date.now()}-${i}`;
                        return `
                        <div class="message-file-wrapper" id="${uniqueId}">
                            <div class="message-file-attachment" onclick="document.getElementById('${uniqueId}').classList.toggle('expanded')">
                                <i class="fas fa-file-code"></i>
                                <span class="file-name-label">${this.escapeHtml(f.name)}</span>
                                <i class="fas fa-chevron-down toggle-icon"></i>
                            </div>
                            <div class="message-file-content">
                                <pre><code>${this.escapeHtml(f.data)}</code></pre>
                            </div>
                        </div>
                    `}).join('') + `</div>`;
                messageHtml += filesHtml;
            }
        }

        const imgId = (type === 'image' && role === 'ai') ? `img-${Date.now()}` : '';

        div.innerHTML = `
            <div class="message-content">
                <div class="message-text">${messageHtml.replace('class="generated-image"', `class="generated-image" id="${imgId}"`)}</div>
                ${role === 'ai' && !isThinking ? `
                    <div class="message-actions" style="${!content ? 'display: none' : ''}">
                        <button class="btn speak-btn" title="Speak">
                            <i class="fas fa-volume-up"></i>
                        </button>
                        <button class="btn copy-btn" title="Copy">
                            <i class="fas fa-copy"></i>
                        </button>
                        <button class="btn redo-btn" title="Retry">
                            <i class="fas fa-redo"></i>
                        </button>
                    </div>
                ` : ''}
                ${role === 'user' && index !== undefined ? `
                    <div class="message-actions">
                         <button class="btn copy-btn" title="Copy">
                            <i class="fas fa-copy"></i>
                        </button>
                         <button class="btn edit-btn" title="Edit">
                            <i class="fas fa-pen"></i>
                        </button>
                    </div>
                ` : ''}
            </div>
        `;

        this.dom.chatBody.appendChild(div);

        if (!isThinking && content && type === 'text') {
            this.finalizeMessageRendering(div, content, type, false, index);
        } else if (role === 'ai' && !isThinking) {
            this.attachMessageActionListeners(div, content, type, index);
        }

        this.scrollToBottom();
        return div;
    }

    attachMessageActionListeners(div, content, type, index) {
        const speakBtn = div.querySelector('.speak-btn');
        if (speakBtn) speakBtn.onclick = () => this.speakText(content, speakBtn);

        const copyBtn = div.querySelector('.copy-btn');
        if (copyBtn) {
            copyBtn.onclick = () => {
                if (type === 'image') {
                    const img = div.querySelector('.generated-image');
                    if (img) this.copyImage(img);
                } else {
                    this.copyText(content);
                }

                const icon = copyBtn.querySelector('i');
                if (icon) {
                    icon.className = 'fas fa-check';
                    copyBtn.classList.add('copied');
                    setTimeout(() => {
                        icon.className = 'fas fa-copy';
                        copyBtn.classList.remove('copied');
                    }, 1500);
                }
            };
        }

        const redoBtn = div.querySelector('.redo-btn');
        if (redoBtn) {
            redoBtn.onclick = () => this.retryLast(index);
        }

        const editBtn = div.querySelector('.edit-btn');
        if (editBtn) {
            editBtn.onclick = () => this.editMessage(index);
        }
    }

    finalizeMessageRendering(div, content, type, isPartial = false, index) {
        if (type === 'text') {
            if (window.hljs && typeof window.hljs.highlightElement === 'function') {
                try {
                    div.querySelectorAll('pre code').forEach(block => {
                        if (!block.dataset.hlDone) { window.hljs.highlightElement(block); block.dataset.hlDone = '1'; }
                    });
                } catch (e) {}
            }
            
            div.querySelectorAll('pre:not(.code-block-wrapper pre)').forEach(pre => {
                const wrapper = document.createElement('div');
                wrapper.className = 'code-block-wrapper';
                pre.parentNode.insertBefore(wrapper, pre);
                
                const btn = document.createElement('button');
                btn.className = 'code-copy-btn';
                btn.innerHTML = '<i class="fas fa-copy"></i>';
                btn.title = 'Copy code';
                
                btn.onclick = () => {
                    const codeText = pre.innerText;
                    navigator.clipboard.writeText(codeText).then(() => {
                        btn.innerHTML = '<i class="fas fa-check"></i>';
                        btn.classList.add('copied');
                        setTimeout(() => {
                            btn.innerHTML = '<i class="fas fa-copy"></i>';
                            btn.classList.remove('copied');
                        }, 1500);
                    });
                };
                
                wrapper.appendChild(btn);
                wrapper.appendChild(pre);
            });

            if (typeof window.renderMathInElement === 'function' && window.katex) {
                try {
                window.renderMathInElement(div, {
                    delimiters: [
                        { left: '$$', right: '$$', display: true },
                        { left: '$', right: '$', display: false },
                        { left: '\\(', right: '\\)', display: false },
                        { left: '\\begin{equation}', right: '\\end{equation}', display: true },
                        { left: '\\begin{align}', right: '\\end{align}', display: true },
                        { left: '\\begin{alignat}', right: '\\end{alignat}', display: true },
                        { left: '\\begin{gather}', right: '\\end{gather}', display: true },
                        { left: '\\begin{CD}', right: '\\end{CD}', display: true },
                        { left: '\\[', right: '\\]', display: true }
                    ],
                    throwOnError: false,
                    trust: true,
                    strict: false
                });
                } catch (e) {}

                div.querySelectorAll('.katex-display, .katex').forEach(el => {
                    const mathSource = el.querySelector('annotation[encoding="application/x-tex"]');
                    if (!mathSource) return;

                    const tex = mathSource.textContent;
                    const isBlock = el.classList.contains('katex-display');
                    const wrapper = document.createElement('span');
                    wrapper.className = 'math-copyable';
                    wrapper.dataset.tex = isBlock ? `$$${tex}$$` : `$${tex}$`;

                    const copyLayer = document.createElement('span');
                    copyLayer.className = 'math-copy-layer';
                    copyLayer.textContent = wrapper.dataset.tex;

                    el.parentNode.insertBefore(wrapper, el);
                    wrapper.appendChild(copyLayer);
                    wrapper.appendChild(el);
                });
            }
        }

        if (!isPartial) {
            const actions = div.querySelector('.message-actions');
            if (actions) {
                actions.style.display = 'flex';
                this.attachMessageActionListeners(div, content, type, index);
            }
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.phantomChat = new PhantomChat();
});