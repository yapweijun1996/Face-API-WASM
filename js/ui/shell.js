/**
 * shell.js — shared app shell for the root pages: language, light/dark theme,
 * version/update controls and service worker registration.
 * Load in <head> after i18n.js so the theme applies before first paint.
 */
(function () {
    'use strict';

    const VERSION = '1.10.0';
    const root = document.documentElement;
    const I18N = window.FaceI18n;
    const read = (key) => { try { return localStorage.getItem(key); } catch (_) { return null; } };
    const write = (key, value) => { try { localStorage.setItem(key, value); } catch (_) { /* private mode */ } };

    let lang = I18N.pickLang(read('faceLang'), navigator.languages || [navigator.language]);
    const systemLight = window.matchMedia('(prefers-color-scheme: light)');
    let theme = read('faceTheme'); // null = follow the system
    const effectiveTheme = () => theme || (systemLight.matches ? 'light' : 'dark');

    function applyTheme() {
        root.dataset.theme = effectiveTheme();
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = effectiveTheme() === 'light' ? '#f4f7f6' : '#0a0a0a';
    }
    applyTheme();
    systemLight.addEventListener('change', applyTheme);

    // ---------- Translation ----------
    const sources = new WeakMap(); // node -> { source, shown } per text node or attribute
    const ATTRIBUTES = ['placeholder', 'aria-label', 'title'];

    function translated(holder, key, value) {
        let record = sources.get(holder);
        if (!record) sources.set(holder, (record = {}));
        const known = record[key];
        // A value we did not write ourselves is new English source text from the page.
        const source = known && known.shown === value ? known.source : value;
        const shown = I18N.translate(source, lang);
        record[key] = { source, shown };
        return shown;
    }

    function translateTree(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            const parent = node.parentElement;
            if (!parent || parent.closest('script,style,[translate="no"]')) return;
            const next = translated(node, 'text', node.data);
            if (next !== node.data) node.data = next;
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE || node.closest('script,style,[translate="no"]')) return;
        for (const name of ATTRIBUTES) {
            const value = node.getAttribute(name);
            if (value === null) continue;
            const next = translated(node, name, value);
            if (next !== value) node.setAttribute(name, next);
        }
        node.childNodes.forEach(translateTree);
    }

    const nativeConfirm = window.confirm.bind(window);
    const nativeAlert = window.alert.bind(window);
    window.confirm = (message) => nativeConfirm(I18N.translate(String(message), lang));
    window.alert = (message) => nativeAlert(I18N.translate(String(message), lang));

    function applyLang() {
        root.lang = lang;
        translateTree(document.body);
        const title = document.querySelector('title');
        if (title) title.textContent = translated(title, 'title', title.textContent);
    }

    // ---------- Controls ----------
    function element(tag, attributes, text) {
        const node = document.createElement(tag);
        Object.entries(attributes || {}).forEach(([k, v]) => node.setAttribute(k, v));
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function buildBar() {
        const own = document.querySelector('body > header');
        const bar = own || element('header', { class: 'app-bar' });
        const controls = element('div', { class: 'app-controls' });

        if (!own && !/(\/|home\.html)$/.test(location.pathname)) {
            const home = element('a', { class: 'app-home', href: './home.html' }, 'Home');
            bar.appendChild(home);
        }

        const select = element('select', { 'aria-label': 'Language', translate: 'no' });
        I18N.LANGUAGES.forEach(([code, name]) => select.appendChild(element('option', { value: code }, name)));
        select.value = lang;
        select.addEventListener('change', () => {
            lang = select.value;
            write('faceLang', lang);
            applyLang();
        });

        const themeButton = element('button', { type: 'button', class: 'app-theme' });
        const paintTheme = () => themeButton.textContent = effectiveTheme() === 'light' ? 'Dark' : 'Light';
        themeButton.addEventListener('click', () => {
            theme = effectiveTheme() === 'light' ? 'dark' : 'light';
            write('faceTheme', theme);
            applyTheme();
            paintTheme();
        });
        systemLight.addEventListener('change', paintTheme);
        paintTheme();

        const update = element('button', { type: 'button', class: 'app-update' }, 'Check updates');
        const version = element('span', { class: 'app-version', translate: 'no' }, `v${VERSION}`);

        controls.append(select, themeButton, update, version);
        bar.appendChild(controls);
        if (!own) document.body.prepend(bar);
        setupServiceWorker(update);
    }

    // ---------- PWA ----------
    function setupServiceWorker(button) {
        if (!('serviceWorker' in navigator) || location.protocol === 'file:') {
            button.hidden = true;
            return;
        }
        let registration = null;
        let asked = false;
        const offer = () => {
            button.textContent = 'Update now';
            button.classList.add('ready');
        };
        navigator.serviceWorker.register('./sw.js').then((reg) => {
            registration = reg;
            if (reg.waiting && navigator.serviceWorker.controller) offer();
            reg.addEventListener('updatefound', () => {
                const worker = reg.installing;
                worker.addEventListener('statechange', () => {
                    if (worker.state === 'installed' && navigator.serviceWorker.controller) offer();
                });
            });
        }).catch((error) => console.warn('Service worker registration failed', error));

        // Reload only when the person asked for the update, never in the middle of their work.
        navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });

        button.addEventListener('click', async () => {
            if (!registration) return;
            if (registration.waiting) {
                asked = true;
                registration.waiting.postMessage('SKIP_WAITING');
                return;
            }
            button.textContent = 'Checking...';
            try {
                await registration.update();
                if (!registration.installing && !registration.waiting) button.textContent = 'Up to date';
            } catch (_) {
                button.textContent = 'Offline';
            }
        });
    }

    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

    // ---------- Registered users (verification pages) ----------
    // Built with textContent: IDs and names can come from an imported file.
    function renderUsers(list, users) {
        list.className = users.length ? 'user-list' : 'user-list empty';
        if (!users.length) {
            list.textContent = 'No users loaded. Select a data source above.';
            return;
        }
        const div = (name, text) => element('div', { class: name }, text);
        list.replaceChildren(...users.map((u) => {
            const item = div('user-item');
            item.dataset.userId = u.id;
            const info = div('info');
            info.append(div('name', u.name || 'Unknown'), div('id', u.id));
            item.append(div('avatar', String(u.name || u.id || '?').charAt(0).toUpperCase()), info, div('status'));
            return item;
        }));
    }

    function showNobodyRegistered(list) {
        list.replaceChildren(
            element('p', {}, 'Nobody is registered yet'),
            element('a', { class: 'register-link', href: './face_register.html' }, 'Register a face')
        );
    }

    /** True when this call newly marked the user. IDs are compared as text, never put in a selector. */
    function markVerified(list, userId) {
        const item = [...list.children].find((node) => node.dataset.userId === String(userId));
        if (!item || item.classList.contains('verified')) return false;
        item.classList.add('verified');
        return true;
    }
    window.FaceUsers = { render: renderUsers, showNobodyRegistered, markVerified };

    function start() {
        buildBar();
        applyLang();
        new MutationObserver((changes) => {
            for (const change of changes) {
                if (change.type === 'childList') change.addedNodes.forEach(translateTree);
                else translateTree(change.target);
            }
        }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
