const state = {
   files: new Map(),
    activeFile: 'index.html',
    editor: null,
    activePanel: 'terminal'
};

state.files.set('index.html', {
    content: `<!DOCTYPE html>
<html>
<head>
  <title>My Page</title>
  <style>
      body {
          font-family: Arial, sans-serif;
          text-align: center;
          background-color: #f0f0f0;
      }
      h1 {
          color: #333;
      }
  </style>
</head>
<body>
  <h1>Welcome to My Page</h1>
  <p>This is a simple HTML example.</p>
</body>
</html>`,
    language: 'html'
});

if (typeof JSZip === 'undefined') {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    script.crossOrigin = 'anonymous';
    document.head.appendChild(script);
}

function maskCodeStrings(code) {
    const out = code.split('');
    let q = null, line = false, block = false, tplExpr = 0;
    for (let i = 0; i < code.length; i++) {
        const c = code[i], n = code[i + 1];
        if (line) { if (c === '\n') line = false; else out[i] = '\u0000'; continue; }
        if (block) { if (c === '*' && n === '/') { out[i] = out[i + 1] = '\u0000'; i++; block = false; } else if (c !== '\n') out[i] = '\u0000'; continue; }
        if (q) {
            out[i] = c === '\n' ? '\n' : '\u0000';
            if (c === '\\' && n !== undefined) { if (n !== '\n') out[i + 1] = '\u0000'; i++; continue; }
            if (q === '`' && c === '$' && n === '{') { tplExpr++; q = null; out[i] = out[i + 1] = '\u0000'; i++; continue; }
            if (c === q) q = null;
            continue;
        }
        if (tplExpr > 0) {
            if (c === '{') tplExpr++;
            else if (c === '}') { tplExpr--; if (tplExpr === 0) { q = '`'; out[i] = '\u0000'; continue; } }
        }
        if (c === '/' && n === '/') { line = true; out[i] = out[i + 1] = '\u0000'; i++; continue; }
        if (c === '/' && n === '*') { block = true; out[i] = out[i + 1] = '\u0000'; i++; continue; }
        if (c === '"' || c === "'" || c === '`') { q = c; out[i] = '\u0000'; continue; }
    }
    return out.join('');
}

function lintCode(code, language) {
    const problems = [];
    if (language !== 'javascript' && language !== 'typescript') return problems;

    const lines = code.split('\n');
    lines.forEach((line, i) => {
        const num = i + 1;

        if (/\bvar\s+/.test(line)) {
            problems.push({ type: 'warning', line: num, col: line.indexOf('var') + 1, msg: 'Use let/const instead of var' });
        }
        if (/[^=!]==[^=]/.test(line)) {
            problems.push({ type: 'warning', line: num, col: line.indexOf('==') + 1, msg: 'Use === instead of ==' });
        }
        if (/debugger/.test(line)) {
            problems.push({ type: 'error', line: num, col: line.indexOf('debugger') + 1, msg: 'Remove debugger' });
        }
        if (/catch\s*\([^)]*\)\s*\{\s*\}/.test(line)) {
            problems.push({ type: 'error', line: num, col: 1, msg: 'Empty catch block' });
        }

        if (/\bconsole\.log\b/.test(line) && !/\/\//.test(line.split('console.log')[0])) {
            problems.push({ type: 'info', line: num, col: line.indexOf('console.log') + 1, msg: 'Consider removing console.log' });
        }
    });

    return problems;
}

function showProblems(problems) {
    const el = document.getElementById('problems-content');
    const errBadge = document.getElementById('error-count');
    const warnBadge = document.getElementById('warning-count');

    const errors = problems.filter(p => p.type === 'error').length;
    const warnings = problems.filter(p => p.type === 'warning').length;

    errBadge.textContent = errors + ' error' + (errors !== 1 ? 's' : '');
    errBadge.style.display = errors > 0 ? 'inline' : 'none';
    warnBadge.textContent = warnings + ' warning' + (warnings !== 1 ? 's' : '');
    warnBadge.style.display = warnings > 0 ? 'inline' : 'none';

    if (problems.length === 0) {
        el.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-muted)">✓ No problems</div>';
    } else {
        el.innerHTML = problems.map(p => `
            <div class="problem-item ${p.type}" onclick="jumpToLine(${p.line})">
                <span style="color:${p.type === 'error' ? '#ef4444' : p.type === 'warning' ? '#f59e0b' : '#3b82f6'}">●</span>
                <span>${p.msg}</span>
                <span style="color:var(--text-dim);margin-left:auto">Ln ${p.line}</span>
            </div>
        `).join('');
    }

    if (state.editor && window.monaco) {
        const markers = problems.map(p => ({
            severity: p.type === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
            startLineNumber: p.line,
            startColumn: p.col,
            endLineNumber: p.line,
            endColumn: p.col + 10,
            message: p.msg
        }));
        monaco.editor.setModelMarkers(state.editor.getModel(), 'lint', markers);
    }
}

window.jumpToLine = (line) => {
    if (state.editor) {
        state.editor.revealLineInCenter(line);
        state.editor.setPosition({ lineNumber: line, column: 1 });
        state.editor.focus();
    }
};

async function ensureMonaco() {
    return new Promise((resolve) => {
        if (window.require && window.require.config) return resolve();
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.53.0/min/vs/loader.js';
        s.onload = () => {
            require.config({ paths: { vs: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.53.0/min/vs' } });
            resolve();
        };
        document.head.appendChild(s);
    });
}

async function initEditor() {
    await ensureMonaco();

    require(['vs/editor/editor.main'], function () {
        initMonacoEditor();
    });
}

function initMonacoEditor() {
        monaco.editor.defineTheme('phantom', {
            base: 'vs-dark',
            inherit: true,
            rules: [
                { token: 'comment', foreground: '6a737d', fontStyle: 'italic' },
                { token: 'keyword', foreground: 'c084fc' },
                { token: 'string', foreground: '22c55e' },
                { token: 'number', foreground: 'f59e0b' }
            ],
            colors: {
                'editor.background': '#00000000',
                'editorGutter.background': '#00000000',
                'editor.foreground': '#e4e4e7',
                'editor.lineHighlightBackground': '#151515',
                'editor.selectionBackground': '#3b82f640',
                'editorLineNumber.foreground': '#52525b'
            }
        });

        const loadingEl = document.querySelector('.editor-loading');
        if (loadingEl) loadingEl.remove();

        state.editor = monaco.editor.create(document.getElementById('monaco-container'), {
            value: state.files.get('index.html').content,
            language: 'html',
            theme: 'phantom',
            fontSize: 14,
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: 'on',
            lineNumbers: 'on',
            bracketPairColorization: { enabled: true }
        });

        state.editor.onDidChangeModelContent(() => {
            if (state.activeFile && state.files.has(state.activeFile)) {
                state.files.get(state.activeFile).content = state.editor.getValue();
                scheduleDraftPersist();
            }
        });

        restoreDraftsFromIDB().finally(() => {
            log('Editor ready (v0.53.0)', 'info');
        });
}

// localStorage is too small for multi-file drafts, so debounce them to IndexedDB.
const DRAFT_DB = 'phantom-code-drafts';
const DRAFT_STORE = 'drafts';
let draftTimer = null;

function openDraftDB() {
    return new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) return reject(new Error('no-idb'));
        const req = indexedDB.open(DRAFT_DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(DRAFT_STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function scheduleDraftPersist() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(persistDraftsToIDB, 800);
}

async function persistDraftsToIDB() {
    try {
        const db = await openDraftDB();
        const tx = db.transaction(DRAFT_STORE, 'readwrite');
        const store = tx.objectStore(DRAFT_STORE);
        const snapshot = {};
        state.files.forEach((data, name) => { snapshot[name] = data; });
        store.put({ updatedAt: Date.now(), activeFile: state.activeFile, files: snapshot }, 'current');
        await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
        db.close();
    } catch (e) {}
}

async function restoreDraftsFromIDB() {
    try {
        const db = await openDraftDB();
        const tx = db.transaction(DRAFT_STORE, 'readonly');
        const req = tx.objectStore(DRAFT_STORE).get('current');
        const saved = await new Promise((resolve) => { req.onsuccess = () => resolve(req.result); req.onerror = () => resolve(null); });
        db.close();
        if (saved && saved.files && Object.keys(saved.files).length) {
            state.files.clear();
            for (const [name, data] of Object.entries(saved.files)) state.files.set(name, data);
            if (saved.activeFile && state.files.has(saved.activeFile)) state.activeFile = saved.activeFile;
            else state.activeFile = state.files.keys().next().value;
            const data = state.files.get(state.activeFile);
            if (data) {
                state.editor.setValue(data.content || '');
                try { monaco.editor.setModelLanguage(state.editor.getModel(), data.language); } catch (e) {}
            }
            renderFiles();
            renderTabs();
            log('Restored drafts from last session', 'info');
        }
    } catch (e) {}
}

initEditor();

const fileTree = document.getElementById('file-tree');
const editorTabs = document.getElementById('editor-tabs');

function getFileIcon(name) {
    const ext = name.split('.').pop().toLowerCase();
    const icons = {
        js: 'fa-brands fa-js', ts: 'fa-brands fa-js',
        html: 'fa-solid fa-code', css: 'fa-brands fa-css3-alt',
        json: 'fa-solid fa-brackets-curly', md: 'fa-solid fa-file-lines'
    };
    return icons[ext] || 'fa-solid fa-file';
}

function getLanguage(name) {
    const ext = name.split('.').pop().toLowerCase();
    const langs = { js: 'javascript', ts: 'typescript', html: 'html', css: 'css', json: 'json', md: 'markdown', py: 'python' };
    return langs[ext] || 'plaintext';
}

function escFileName(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function renderFiles() {
    if (state.files.size === 0) {
        fileTree.innerHTML = '<div class="file-tree-empty"><i class="fa-solid fa-folder-open"></i><span>Drop files here</span></div>';
        return;
    }

    let html = '';
    state.files.forEach((data, name) => {
        const active = name === state.activeFile ? 'active' : '';
        html += `
            <div class="tree-item ${active}" data-file="${name}">
                <i class="${getFileIcon(name)}"></i>
                <span class="tree-item-name">${escFileName(name)}</span>
                <div class="tree-item-actions">
                    <button class="tree-item-rename" data-rename="${name}" title="Rename file"><i class="fa-solid fa-pen"></i></button>
                    <button class="tree-item-delete" data-delete="${name}" title="Delete file">×</button>
                </div>
            </div>
        `;
    });
    fileTree.innerHTML = html;

    fileTree.querySelectorAll('.tree-item').forEach(el => {
        el.onclick = (e) => {
            if (e.target.closest('.tree-item-delete')) {
                deleteFile(e.target.closest('.tree-item-delete').dataset.delete);
            } else if (e.target.closest('.tree-item-rename')) {
                renameFile(e.target.closest('.tree-item-rename').dataset.rename);
            } else {
                openFile(el.dataset.file);
            }
        };
    });
}

function renderTabs() {
    let html = '';
    state.files.forEach((data, name) => {
        const active = name === state.activeFile ? 'active' : '';
        html += `
            <button class="editor-tab ${active}" data-file="${name}">
                <i class="${getFileIcon(name)}"></i>
                ${escFileName(name)}
                <span class="close-tab" data-close="${escFileName(name)}">×</span>
            </button>
        `;
    });
    editorTabs.innerHTML = html;

    editorTabs.querySelectorAll('.editor-tab').forEach(tab => {
        tab.onclick = (e) => {
            if (e.target.classList.contains('close-tab')) {
                deleteFile(e.target.dataset.close);
            } else {
                openFile(tab.dataset.file);
            }
        };
    });
}

function openFile(name) {
    if (!state.files.has(name)) return;
    state.activeFile = name;
    const data = state.files.get(name);

    if (state.editor && window.monaco) {
        monaco.editor.setModelLanguage(state.editor.getModel(), data.language);
        state.editor.setValue(data.content);
    }

    document.getElementById('language-select').value = data.language;
    renderFiles();
    renderTabs();
}

function deleteFile(name) {
    if (state.files.size <= 1) {
        if (window.Notify) window.Notify.warning('Cannot delete', 'Keep at least one file');
        return;
    }

    state.files.delete(name);
    log('Deleted: ' + name, 'warning');

    if (state.activeFile === name) {
        state.activeFile = state.files.keys().next().value;
        openFile(state.activeFile);
    } else {
        renderFiles();
        renderTabs();
    }
}

function addFile(name, content = '') {
    state.files.set(name, { content, language: getLanguage(name) });
    openFile(name);
    log('Added: ' + name, 'info');
}

function renameFile(oldName) {
    showCodeNameModal('Rename file', oldName, (newName) => {
        if (!newName || newName === oldName) return;

        if (state.files.has(newName)) {
            if (window.Notify) window.Notify.error('Error', 'File already exists');
            return;
        }

        const fileData = state.files.get(oldName);
        state.files.delete(oldName);
        state.files.set(newName, {
            ...fileData,
            language: getLanguage(newName)
        });

        if (state.activeFile === oldName) {
            state.activeFile = newName;
        }

        log(`Renamed ${oldName} to ${newName}`, 'info');
        renderFiles();
        renderTabs();
        scheduleDraftPersist();
    });
}

fileTree.addEventListener('dragover', e => { e.preventDefault(); fileTree.classList.add('drag-over'); });
fileTree.addEventListener('dragleave', () => fileTree.classList.remove('drag-over'));
fileTree.addEventListener('drop', async e => {
    e.preventDefault();
    fileTree.classList.remove('drag-over');

    for (const item of e.dataTransfer.items) {
        if (item.kind === 'file') {
            const entry = item.webkitGetAsEntry?.();
            if (entry) await processEntry(entry);
            else {
                const file = item.getAsFile();
                if (file) addFile(file.name, await file.text());
            }
        }
    }
});

async function processEntry(entry, path = '') {
    if (entry.isFile) {
        entry.file(async file => {
            const name = path ? path + '/' + file.name : file.name;
            addFile(name, await file.text());
        });
    } else if (entry.isDirectory) {
        // readEntries() returns partial pages: loop until an empty batch.
        const reader = entry.createReader();
        for (;;) {
            const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
            if (!batch || !batch.length) break;
            for (const e of batch) {
                await processEntry(e, path ? path + '/' + entry.name : entry.name);
            }
        }
    }
}

const terminalPanel = document.getElementById('terminal-panel');
const terminalContent = document.getElementById('terminal-content');

function log(msg, type = '') {
    const line = document.createElement('div');
    line.className = 'terminal-line ' + type;
    line.textContent = '> ' + msg;
    terminalContent.appendChild(line);
    terminalContent.scrollTop = terminalContent.scrollHeight;
}

document.getElementById('terminal-header').onclick = (e) => {
    if (e.target.closest('.terminal-tab')) return;
    terminalPanel.classList.toggle('collapsed');
};

document.querySelectorAll('.terminal-tab').forEach(tab => {
    tab.onclick = (e) => {
        e.stopPropagation();
        document.querySelectorAll('.terminal-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');

        const panel = tab.dataset.panel;
        document.getElementById('terminal-content').style.display = panel === 'terminal' ? 'block' : 'none';
        document.getElementById('problems-content').style.display = panel === 'problems' ? 'block' : 'none';
    };
});

let resizing = false;
document.getElementById('terminal-resize').addEventListener('mousedown', () => { resizing = true; });
document.addEventListener('mousemove', e => {
    if (!resizing) return;
    const h = document.querySelector('.editor-main').getBoundingClientRect().bottom - e.clientY;
    if (h >= 80 && h <= 400) terminalPanel.style.height = h + 'px';
});
document.addEventListener('mouseup', () => { resizing = false; });


document.getElementById('new-file-btn').onclick = () => {
    showCodeNameModal('New file', 'new.html', (name) => {
        if (name) { addFile(name.trim()); scheduleDraftPersist(); }
    });
};

function showCodeNameModal(title, initialValue, onConfirm) {
    if (!document.body) {
        const fallback = typeof prompt === 'function' ? prompt(`${title}:`, initialValue || '') : '';
        onConfirm((fallback || '').trim());
        return;
    }
    let overlay = document.getElementById('codeNameModal');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'codeNameModal';
        overlay.className = 'modal-overlay';
        overlay.innerHTML = `
            <div class="modal" role="dialog" aria-modal="true" aria-labelledby="codeNameTitle">
                <div class="modal-header">
                    <div class="modal-title" id="codeNameTitle">Name</div>
                    <button class="modal-close" id="codeNameCancelIcon" type="button" aria-label="Cancel"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="modal-body">
                    <input type="text" class="input" id="codeNameInput" maxlength="120" style="width:100%;">
                </div>
                <div class="modal-footer">
                    <button class="btn" id="codeNameCancel" type="button">Cancel</button>
                    <button class="btn btn-primary" id="codeNameConfirm" type="button">Save</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);
    }
    overlay.querySelector('#codeNameTitle').textContent = title || 'Name';
    const input = overlay.querySelector('#codeNameInput');
    input.value = initialValue || '';
    const close = () => overlay.classList.remove('show');
    overlay.querySelector('#codeNameCancel').onclick = close;
    overlay.querySelector('#codeNameCancelIcon').onclick = close;
    overlay.onclick = (e) => { if (e.target === overlay) close(); };
    overlay.querySelector('#codeNameConfirm').onclick = () => {
        const value = (input.value || '').trim();
        close();
        onConfirm(value);
    };
    overlay.classList.add('show');
    setTimeout(() => input.focus(), 50);
}

document.getElementById('language-select').onchange = e => {
    if (state.editor && state.activeFile) {
        const lang = e.target.value;
        state.files.get(state.activeFile).language = lang;
        monaco.editor.setModelLanguage(state.editor.getModel(), lang);
    }
};

document.getElementById('fix-code-btn').onclick = async () => {
    if (!state.editor) return;

    const btn = document.getElementById('fix-code-btn');
    const original = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Fixing...';
    btn.disabled = true;

    try {
        await state.editor.getAction('editor.action.formatDocument').run();

        const lang = state.files.get(state.activeFile)?.language || 'javascript';
        let code = state.editor.getValue();
        let fixCount = 0;

        if (lang === 'javascript' || lang === 'typescript' || lang === 'html') {
            const originalCode = code;

            if (lang !== 'html') {
                const masked = maskCodeStrings(code);
                const applyMasked = (regex, replacer) => {
                    let count = 0;
                    code = code.replace(regex, (...args) => {
                        const offset = args[args.length - 2];
                        if (masked[offset] === '\u0000') return args[0];
                        count++;
                        return typeof replacer === 'function' ? replacer(...args) : replacer;
                    });
                    fixCount += count;
                };
                applyMasked(/\bvar\s+([a-zA-Z0-9_$]+)\s*=\s*/g, 'let $1 = ');
                applyMasked(/([^=!])==([^=])/g, '$1===$2');
                applyMasked(/([^!])!=([^=])/g, '$1!==$2');

                const logRegex = /console\.log\s*\(\s*(?:[^()]|\([^()]*\))*\s*\);?\s*\n?/g;
                let logM;
                let logCount = 0;
                while ((logM = logRegex.exec(masked)) !== null) logCount++;
                code = code.replace(logRegex, (...args) => {
                    const offset = args[args.length - 2];
                    if (masked[offset] === '\u0000') return args[0];
                    return '';
                });
                fixCount += logCount;

                 const missingSemi = code.split('\n').map(l => {
                    const t = l.trim();
                    if (t.length > 3 && !t.endsWith(';') && !t.endsWith('{') && !t.endsWith('}') && !t.endsWith(',') && !t.includes('//')) {
                        fixCount++;
                        return l + ';';
                    }
                    return l;
                }).join('\n');
                code = missingSemi;
            }

            code = code.split('\n').map(l => l.trimEnd()).join('\n');

            if (code.length > 0 && !code.endsWith('\n')) {
                code += '\n';
                fixCount++;
            }

            if (code !== state.editor.getValue()) {
                const model = state.editor.getModel();
                state.editor.executeEdits('fix-code', [{
                    range: model.getFullModelRange(),
                    text: code,
                    forceMoveMarkers: true
                }]);

                await state.editor.getAction('editor.action.formatDocument').run();
            }
        }

        log('Applied ' + fixCount + ' smart fixes  (Ctrl+Z to undo)', 'info');
        if (window.Notify) window.Notify.success('Code Optimized', `${fixCount} improvements applied`);

    } catch (err) {
        log('Fix failed: ' + err.message, 'error');
    } finally {
        btn.innerHTML = original;
        btn.disabled = false;
        showProblems(lintCode(state.editor.getValue(), state.files.get(state.activeFile)?.language));
    }
};


document.getElementById('open-tab-btn').onclick = async () => {
    if (!state.activeFile || !state.files.has(state.activeFile)) return;

    const btn = document.getElementById('open-tab-btn');
    const original = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Running...';

    try {
        const data = state.files.get(state.activeFile);
        let content = data.content;
        const lang = data.language;

        const escapeRegExp = (string) => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        if (lang === 'html') {
            state.files.forEach((otherData, otherName) => {
                const ext = otherName.split('.').pop().toLowerCase();
                const escapedName = escapeRegExp(otherName);

                const patterns = [escapedName, `./${escapedName}`];

                patterns.forEach(p => {
                    const escapedP = escapeRegExp(p);
                    if (ext === 'css') {
                        const regex = new RegExp(`<link[^>]*href\\s*=\\s*(["']?)${escapedP}\\1[^>]*>`, 'gi');
                        content = content.replace(regex, `<style data-source="${otherName}">\n${otherData.content}\n</style>`);
                    } else if (ext === 'js') {
                        const regex = new RegExp(`<script[^>]*src\\s*=\\s*(["']?)${escapedP}\\1[^>]*><\\/script>`, 'gi');
                        content = content.replace(regex, `<script data-source="${otherName}">\n${otherData.content.replace(/<\/script>/g, '<\\/script>')}\n<\/script>`);
                    }
                });
            });
        } else if (lang === 'javascript') {
            const safeCode = content.replace(/<\/script>/g, '<\\/script>');
            content = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Preview: ${state.activeFile}</title>
    <style>
        body { background: #000; color: #fff; margin: 0; min-height: 100vh; font-family: system-ui, -apple-system, sans-serif; }
        #phantom-runtime-error { background: #1a0505; border: 1px solid #450a0a; color: #ef4444; padding: 20px; margin: 20px; border-radius: 8px; font-family: monospace; white-space: pre-wrap; }
    </style>
</head>
<body>
    <div id="root"></div>
    <script>
        window.onerror = function(msg, url, line, col, error) {
            const el = document.createElement('div');
            el.id = 'phantom-runtime-error';
            el.innerHTML = '<strong>Runtime Error:</strong>\\n' + (error?.stack || msg);
            document.body.appendChild(el);
            return false;
        };
        try {
            ${safeCode}
        } catch (err) {
            window.onerror(err.message, '', 0, 0, err);
        }
    <\/script>
</body>
</html>`;
        } else if (lang === 'css') {
            content = `<!DOCTYPE html><html><head><style>${content}</style></head><body style="background:#0a0a0a;color:#e4e4e7;font-family:sans-serif;padding:40px;text-align:center;">
                <h1 style="color:var(--accent, #c084fc)">CSS Live Preview</h1>
                <p style="color:#71717a">Reviewing: ${state.activeFile}</p>
                <div style="margin-top:40px;padding:30px;border:1px solid #333;border-radius:12px;background:#111;max-width:600px;margin-inline:auto;">
                    <h2>Sample Header</h2>
                    <p>This is a sample paragraph to see how your fonts and colors look.</p>
                    <button style="padding:10px 20px;border-radius:6px;background:#c084fc;color:white;border:none;cursor:pointer;margin-top:10px;">Sample Button</button>
                    <div style="margin-top:20px;display:flex;gap:10px;justify-content:center;">
                        <div style="width:40px;height:40px;background:#3b82f6;border-radius:4px;"></div>
                        <div style="width:40px;height:40px;background:#10b981;border-radius:4px;"></div>
                        <div style="width:40px;height:40px;background:#f59e0b;border-radius:4px;"></div>
                    </div>
                </div>
            </body></html>`;
        } else {
            content = `<!DOCTYPE html><html><head><title>${state.activeFile}</title><style>body{background:#0a0a0a;color:#e4e4e7;font-family:monospace;padding:24px;line-height:1.5;white-space:pre-wrap;}</style></head><body>${content.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</body></html>`;
        }

        // Preview blob opens through Cloaking so it never inherits the editor origin.
        const cspTag = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data: blob:;">';
        const sandboxed = content.includes('<head>') ? content.replace('<head>', '<head>' + cspTag) : cspTag + content;
        const blob = new Blob([sandboxed], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const previewHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Preview: ${state.activeFile.replace(/</g, '&lt;')}</title></head><body style="margin:0;height:100vh;"><iframe src="${url}" sandbox="allow-scripts" style="width:100%;height:100%;border:0;"></iframe></body></html>`;
        const previewBlob = new Blob([previewHtml], { type: 'text/html' });
        const previewUrl = URL.createObjectURL(previewBlob);
        let win = null;
        if (window.Cloaking && typeof window.Cloaking.tryPopup === 'function') {
            win = window.Cloaking.tryPopup(previewUrl);
        } else {
            win = window.open(previewUrl, '_blank', 'noopener');
        }
        setTimeout(() => { URL.revokeObjectURL(url); URL.revokeObjectURL(previewUrl); }, 30000);

        if (!win) {
            throw new Error('Popup blocked! Please allow popups to see the preview.');
        }

        log('Project preview successfully launched', 'info');
        if (window.Notify) window.Notify.success('Success', 'Preview opened in new tab');
    } catch (err) {
        log('Run failed: ' + err.message, 'error');
        if (window.Notify) window.Notify.error('Preview Failed', err.message);
    } finally {
        btn.innerHTML = original;
    }
};

document.getElementById('save-btn').onclick = () => {
    if (!state.activeFile) return;

    const content = state.files.get(state.activeFile).content;
    const blob = new Blob([content], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = state.activeFile;
    a.click();

    log('Downloaded: ' + state.activeFile, 'info');
    if (window.Notify) window.Notify.success('Saved', state.activeFile + ' downloaded');
};

document.getElementById('export-btn').onclick = async () => {
    if (typeof JSZip === 'undefined') {
        if (window.Notify) window.Notify.error('Error', 'JSZip not loaded');
        return;
    }

    const zip = new JSZip();
    state.files.forEach((data, name) => zip.file(name, data.content));

    try {
        const blob = await zip.generateAsync({ type: 'blob' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'project.zip';
        a.click();
        log('Exported project.zip', 'info');
        if (window.Notify) window.Notify.success('Exported', 'Project downloaded');
    } catch (err) {
        log('Export failed: ' + err.message, 'error');
    }
};

document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        document.getElementById('save-btn').click();
    }
    if (e.ctrlKey && e.shiftKey && e.key === 'F') {
        e.preventDefault();
        document.getElementById('fix-code-btn').click();
    }
});

document.getElementById('data-url-btn').onclick = () => {
    if (!state.editor || !state.activeFile) return;
    const content = state.editor.getValue();
    if (content.startsWith('data:')) { log('Content is already a Data URL', 'warning'); return; }
    const lang = state.files.get(state.activeFile)?.language || 'plaintext';
    const mimes = { html: 'text/html', css: 'text/css', javascript: 'application/javascript', json: 'application/json' };
    const mime = mimes[lang] || 'text/html';
    
    try {
        const dataUrl = `data:${mime};base64,${btoa(unescape(encodeURIComponent(content)))}`;
        const model = state.editor.getModel();
        state.editor.executeEdits('data-url-gen', [{
            range: model.getFullModelRange(),
            text: dataUrl + '\n',
            forceMoveMarkers: true
        }]);
        state.editor.setSelection({ startLineNumber: 2, startColumn: 1, endLineNumber: 2, endColumn: 1 });
        state.editor.focus();
        
        log('Generated Data URL (Ctrl+Z to undo)', 'warning');
        if (window.Notify) window.Notify.success('Data URL Generated', 'Code converted to base64');
    } catch (err) {
        log('Data URL generation failed', 'error');
    }
};

document.getElementById('revert-url-btn').onclick = () => {
    if (!state.editor || !state.activeFile) return;
    const content = state.editor.getValue();
    
    if (content.startsWith('data:')) {
        try {
            const base64 = content.split(',')[1].trim();
            const decoded = decodeURIComponent(escape(atob(base64)));
            
            const model = state.editor.getModel();
            state.editor.executeEdits('data-url-revert', [{
                range: model.getFullModelRange(),
                text: decoded,
                forceMoveMarkers: true
            }]);
            state.editor.setSelection({ startLineNumber: 2, startColumn: 1, endLineNumber: 2, endColumn: 1 });
            state.editor.focus();
            
            log('Reverted Data URL to code', 'info');
            if (window.Notify) window.Notify.success('Reverted', 'Decoded Data URL back to code');
        } catch (err) {
            log('Revert failed: Invalid Data URL format', 'error');
        }
    } else {
        log('Content is not a Data URL', 'warning');
    }
};

renderFiles();
renderTabs();
if (window.Settings) Settings.apply();
