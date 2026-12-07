// ==UserScript==
// @name         Google Antigravity Auth Dark Mode
// @name:zh-CN   Google Antigravity 身份认证页夜间模式
// @namespace    https://antigravity.google/
// @version      1.1.0
// @description  Adapts Google Antigravity auth-success and oauth-callback pages (WebGL particles, code box, copy button, wordmark, and cookie banner) to dark mode.
// @description:zh-CN 为 Google Antigravity 身份认证页（auth-success 与 oauth-callback，含 WebGL 粒子背景、授权码框、复制按钮与 Cookie 横幅）提供原生级夜间模式适配，避免加载白屏闪烁。
// @author       agy-dark
// @license      MIT
// @homepageURL  https://github.com/Noctyn/agy-dark
// @supportURL   https://github.com/Noctyn/agy-dark/issues
// @updateURL    https://raw.githubusercontent.com/Noctyn/agy-dark/main/antigravity-auth-dark-mode.user.js
// @downloadURL  https://raw.githubusercontent.com/Noctyn/agy-dark/main/antigravity-auth-dark-mode.user.js
// @match        https://antigravity.google/auth-success*
// @match        https://www.antigravity.google/auth-success*
// @match        https://antigravity.google/oauth-callback*
// @match        https://www.antigravity.google/oauth-callback*
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @run-at       document-start
// @noframes
// ==/UserScript==

(() => {
    'use strict';

    const STORAGE_KEY = 'agy_auth_color_scheme';
    const VALID_MODES = ['auto', 'dark', 'light'];
    const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

    let menuIds = [];
    let menuRegisteredOnce = false;
    let headObserver = null;
    let particlesObserver = null;

    /**
     * Read the persisted theme mode ('auto' | 'dark' | 'light').
     */
    function getStoredMode() {
        try {
            const value = GM_getValue(STORAGE_KEY, 'auto');
            return VALID_MODES.includes(value) ? value : 'auto';
        } catch (err) {
            console.warn('[agy-dark] Failed to read stored theme mode:', err);
            return 'auto';
        }
    }

    /**
     * Persist the selected theme mode.
     */
    function setStoredMode(mode) {
        if (!VALID_MODES.includes(mode)) return;
        try {
            GM_setValue(STORAGE_KEY, mode);
        } catch (err) {
            console.warn('[agy-dark] Failed to persist theme mode:', err);
        }
    }

    /**
     * Resolve whether dark mode is currently active for the given mode.
     */
    function isEffectiveDark(mode) {
        return mode === 'dark' || (mode === 'auto' && darkMedia.matches);
    }

    /**
     * Create or update <meta name="color-scheme"> inside <head>.
     * Waits for <head> via MutationObserver if invoked before <head> exists at document-start.
     */
    function syncMetaColorScheme(mode) {
        const contentValue = mode === 'auto' ? 'light dark' : mode;
        const applyToHead = (head) => {
            if (!head) return false;
            let meta = head.querySelector('meta[name="color-scheme"]');
            if (!meta) {
                meta = document.createElement('meta');
                meta.setAttribute('name', 'color-scheme');
                head.prepend(meta);
            }
            if (meta.getAttribute('content') !== contentValue) {
                meta.setAttribute('content', contentValue);
            }
            return true;
        };

        if (applyToHead(document.head)) {
            if (headObserver) {
                headObserver.disconnect();
                headObserver = null;
            }
            return;
        }

        const root = document.documentElement;
        if (!root || headObserver) return;

        headObserver = new MutationObserver(() => {
            if (document.head) {
                const latestMode = getStoredMode();
                const latestContent = latestMode === 'auto' ? 'light dark' : latestMode;
                if (contentValue !== latestContent) {
                    syncMetaColorScheme(latestMode);
                    return;
                }
                applyToHead(document.head);
                headObserver.disconnect();
                headObserver = null;
            }
        });
        headObserver.observe(root, { childList: true });
    }

    /**
     * Update Tampermonkey extension menu commands to reflect current mode and OS theme.
     */
    function refreshMenuCommands(activeMode) {
        if (typeof GM_registerMenuCommand !== 'function') return;

        const canUnregister = typeof GM_unregisterMenuCommand === 'function';
        if (!canUnregister && menuRegisteredOnce) return;

        if (canUnregister && menuIds.length > 0) {
            for (const id of menuIds) {
                try {
                    GM_unregisterMenuCommand(id);
                } catch (_err) {
                    // Ignore already-removed command IDs
                }
            }
            menuIds = [];
        }

        const systemLabel = darkMedia.matches ? '夜间' : '浅色';
        const items = [
            {
                mode: 'auto',
                label: `跟随系统（当前：${systemLabel}）`
            },
            {
                mode: 'dark',
                label: '强制夜间模式'
            },
            {
                mode: 'light',
                label: '强制浅色模式'
            }
        ];

        for (const item of items) {
            const prefix = activeMode === item.mode ? '✓ ' : '○ ';
            const cmdId = GM_registerMenuCommand(`${prefix}${item.label}`, () => {
                setStoredMode(item.mode);
                applyTheme(item.mode);
            });
            if (cmdId !== undefined) {
                menuIds.push(cmdId);
            }
        }
        menuRegisteredOnce = true;
    }

    /**
     * Apply the resolved theme state to the document and refresh menus.
     */
    function applyTheme(mode) {
        syncMetaColorScheme(mode);
        if (document.documentElement) {
            document.documentElement.dataset.agyDark = isEffectiveDark(mode) ? 'true' : 'false';
        }
        refreshMenuCommands(mode);
    }

    /**
     * Patch [data-main-particles-component] before MainParticlesComponent runs on DOMContentLoaded
     * so Three.js initializes natively with the dark particle palette and black canvas background.
     */
    function syncParticlesComponent(el) {
        if (!el) return;
        const container = el.querySelector('[data-container]');
        const hasCanvas = Boolean(container && container.querySelector('canvas'));
        const desiredTheme = isEffectiveDark(getStoredMode()) ? 'dark' : 'light';

        if (!hasCanvas) {
            el.setAttribute('data-theme', desiredTheme);
            if (document.documentElement) {
                document.documentElement.dataset.agyParticlesInit = desiredTheme;
            }
        } else if (document.documentElement) {
            document.documentElement.dataset.agyParticlesInit =
                el.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        }
    }

    function observeParticlesComponent() {
        const existing = document.querySelector('[data-main-particles-component]');
        if (existing) {
            syncParticlesComponent(existing);
            return;
        }

        const root = document.documentElement;
        if (!root) return;

        particlesObserver = new MutationObserver(() => {
            const target = document.querySelector('[data-main-particles-component]');
            if (target) {
                syncParticlesComponent(target);
                particlesObserver.disconnect();
                particlesObserver = null;
            }
        });
        particlesObserver.observe(root, { childList: true, subtree: true });
    }

    function disconnectObservers() {
        if (headObserver) {
            headObserver.disconnect();
            headObserver = null;
        }
        if (particlesObserver) {
            particlesObserver.disconnect();
            particlesObserver = null;
        }
    }

    // Inject theme tokens and component overrides as early as possible (document-start)
    GM_addStyle(`
        :root {
            /* Raw light & dark palette tokens (aligned with Antigravity BaseLayout) */
            --agy-bg-light: #ffffff;
            --agy-bg-dark: #121317;
            --agy-surface-light: #ffffff;
            --agy-surface-dark: #202226;
            --agy-text-light: #202124;
            --agy-text-dark: #e8eaed;
            --agy-text-muted-light: #5f6368;
            --agy-text-muted-dark: #9aa0a6;
            --agy-link-light: #1a73e8;
            --agy-link-dark: #8ab4f8;
            --agy-link-hover-light: #174ea6;
            --agy-link-hover-dark: #aecbfa;
            --agy-separator-light: #dadce0;
            --agy-separator-dark: #5f6368;
            --agy-border-light: rgba(33, 34, 38, 0.12);
            --agy-border-dark: rgba(255, 255, 255, 0.14);
            --agy-selection-bg-light: rgba(66, 133, 244, 0.24);
            --agy-selection-bg-dark: rgba(138, 180, 248, 0.32);
            --agy-selection-text-light: inherit;
            --agy-selection-text-dark: #ffffff;
            --agy-scrollbar-thumb-light: #6b6b6b;
            --agy-scrollbar-thumb-dark: #8a8a8a;
            --agy-scrollbar-track-light: #f1f3f4;
            --agy-scrollbar-track-dark: #18191d;
            --agy-btn-bg-light: #1a73e8;
            --agy-btn-bg-dark: #8ab4f8;
            --agy-btn-text-light: #ffffff;
            --agy-btn-text-dark: #121317;
            --agy-btn-hover-light: #185abc;
            --agy-btn-hover-dark: #aecbfa;
            --agy-shadow-light: 0 2px 3px 0 rgba(60, 64, 67, 0.3), 0 6px 10px 4px rgba(60, 64, 67, 0.15);
            --agy-shadow-dark: 0 12px 32px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35);

            /* OAuth callback code box, copy button & error tokens */
            --agy-code-bg-start-light: #f8f9fa;
            --agy-code-bg-start-dark: #1b1c21;
            --agy-code-bg-end-light: #e8eaed;
            --agy-code-bg-end-dark: #24262c;
            --agy-code-hover-start-light: #e8eaed;
            --agy-code-hover-start-dark: #22242a;
            --agy-code-hover-end-light: #dadce0;
            --agy-code-hover-end-dark: #2c2f36;
            --agy-code-border-light: #dadce0;
            --agy-code-border-dark: rgba(255, 255, 255, 0.16);
            --agy-code-hover-border-light: #bdc1c6;
            --agy-code-hover-border-dark: rgba(138, 180, 248, 0.45);
            --agy-code-text-light: #202124;
            --agy-code-text-dark: #f1f3f4;
            --agy-code-shadow-light: 0 2px 8px rgba(0, 0, 0, 0.1);
            --agy-code-shadow-dark: 0 4px 16px rgba(0, 0, 0, 0.4);
            --agy-code-hover-shadow-light: 0 4px 16px rgba(0, 0, 0, 0.15);
            --agy-code-hover-shadow-dark: 0 6px 20px rgba(0, 0, 0, 0.5);
            --agy-copy-bg-light: #202124;
            --agy-copy-bg-dark: #e8eaed;
            --agy-copy-text-light: #ffffff;
            --agy-copy-text-dark: #121317;
            --agy-copy-hover-bg-light: #3c4043;
            --agy-copy-hover-bg-dark: #ffffff;
            --agy-copy-copied-bg-light: #34a853;
            --agy-copy-copied-bg-dark: #81c995;
            --agy-copy-copied-text-light: #ffffff;
            --agy-copy-copied-text-dark: #0d2818;
            --agy-copy-shadow-light: 0 2px 8px rgba(0, 0, 0, 0.2);
            --agy-copy-shadow-dark: 0 2px 10px rgba(0, 0, 0, 0.45);
            --agy-copy-hover-shadow-light: 0 4px 12px rgba(0, 0, 0, 0.3);
            --agy-copy-hover-shadow-dark: 0 4px 14px rgba(0, 0, 0, 0.55);
            --agy-copy-copied-shadow-light: 0 2px 8px rgba(52, 168, 83, 0.3);
            --agy-copy-copied-shadow-dark: 0 2px 12px rgba(129, 201, 149, 0.35);
            --agy-error-text-light: #d93025;
            --agy-error-text-dark: #f28b82;
            --agy-error-bg-light: #fce8e6;
            --agy-error-bg-dark: rgba(242, 139, 130, 0.14);
            --agy-error-border-light: transparent;
            --agy-error-border-dark: rgba(242, 139, 130, 0.32);

            /* Fallback semantic tokens (light default) */
            --agy-bg: var(--agy-bg-light);
            --agy-surface: var(--agy-surface-light);
            --agy-text: var(--agy-text-light);
            --agy-text-muted: var(--agy-text-muted-light);
            --agy-link: var(--agy-link-light);
            --agy-link-hover: var(--agy-link-hover-light);
            --agy-separator: var(--agy-separator-light);
            --agy-border: var(--agy-border-light);
            --agy-selection-bg: var(--agy-selection-bg-light);
            --agy-selection-text: var(--agy-selection-text-light);
            --agy-scrollbar-thumb: var(--agy-scrollbar-thumb-light);
            --agy-scrollbar-track: var(--agy-scrollbar-track-light);
            --agy-btn-bg: var(--agy-btn-bg-light);
            --agy-btn-text: var(--agy-btn-text-light);
            --agy-btn-hover: var(--agy-btn-hover-light);
            --agy-shadow: var(--agy-shadow-light);
            --agy-code-bg-start: var(--agy-code-bg-start-light);
            --agy-code-bg-end: var(--agy-code-bg-end-light);
            --agy-code-hover-start: var(--agy-code-hover-start-light);
            --agy-code-hover-end: var(--agy-code-hover-end-light);
            --agy-code-border: var(--agy-code-border-light);
            --agy-code-hover-border: var(--agy-code-hover-border-light);
            --agy-code-text: var(--agy-code-text-light);
            --agy-code-shadow: var(--agy-code-shadow-light);
            --agy-code-hover-shadow: var(--agy-code-hover-shadow-light);
            --agy-copy-bg: var(--agy-copy-bg-light);
            --agy-copy-text: var(--agy-copy-text-light);
            --agy-copy-hover-bg: var(--agy-copy-hover-bg-light);
            --agy-copy-copied-bg: var(--agy-copy-copied-bg-light);
            --agy-copy-copied-text: var(--agy-copy-copied-text-light);
            --agy-copy-shadow: var(--agy-copy-shadow-light);
            --agy-copy-hover-shadow: var(--agy-copy-hover-shadow-light);
            --agy-copy-copied-shadow: var(--agy-copy-copied-shadow-light);
            --agy-error-text: var(--agy-error-text-light);
            --agy-error-bg: var(--agy-error-bg-light);
            --agy-error-border: var(--agy-error-border-light);

            color-scheme: light dark;
            scrollbar-color: var(--agy-scrollbar-thumb) var(--agy-scrollbar-track);
        }

        @media (prefers-color-scheme: dark) {
            :root {
                --agy-bg: var(--agy-bg-dark);
                --agy-surface: var(--agy-surface-dark);
                --agy-text: var(--agy-text-dark);
                --agy-text-muted: var(--agy-text-muted-dark);
                --agy-link: var(--agy-link-dark);
                --agy-link-hover: var(--agy-link-hover-dark);
                --agy-separator: var(--agy-separator-dark);
                --agy-border: var(--agy-border-dark);
                --agy-selection-bg: var(--agy-selection-bg-dark);
                --agy-selection-text: var(--agy-selection-text-dark);
                --agy-scrollbar-thumb: var(--agy-scrollbar-thumb-dark);
                --agy-scrollbar-track: var(--agy-scrollbar-track-dark);
                --agy-btn-bg: var(--agy-btn-bg-dark);
                --agy-btn-text: var(--agy-btn-text-dark);
                --agy-btn-hover: var(--agy-btn-hover-dark);
                --agy-shadow: var(--agy-shadow-dark);
                --agy-code-bg-start: var(--agy-code-bg-start-dark);
                --agy-code-bg-end: var(--agy-code-bg-end-dark);
                --agy-code-hover-start: var(--agy-code-hover-start-dark);
                --agy-code-hover-end: var(--agy-code-hover-end-dark);
                --agy-code-border: var(--agy-code-border-dark);
                --agy-code-hover-border: var(--agy-code-hover-border-dark);
                --agy-code-text: var(--agy-code-text-dark);
                --agy-code-shadow: var(--agy-code-shadow-dark);
                --agy-code-hover-shadow: var(--agy-code-hover-shadow-dark);
                --agy-copy-bg: var(--agy-copy-bg-dark);
                --agy-copy-text: var(--agy-copy-text-dark);
                --agy-copy-hover-bg: var(--agy-copy-hover-bg-dark);
                --agy-copy-copied-bg: var(--agy-copy-copied-bg-dark);
                --agy-copy-copied-text: var(--agy-copy-copied-text-dark);
                --agy-copy-shadow: var(--agy-copy-shadow-dark);
                --agy-copy-hover-shadow: var(--agy-copy-hover-shadow-dark);
                --agy-copy-copied-shadow: var(--agy-copy-copied-shadow-dark);
                --agy-error-text: var(--agy-error-text-dark);
                --agy-error-bg: var(--agy-error-bg-dark);
                --agy-error-border: var(--agy-error-border-dark);
            }
        }

        /* Reflect <meta name="color-scheme"> override back into CSS color-scheme */
        :root:has(> head > meta[name="color-scheme"][content="dark"]) {
            color-scheme: dark;
        }
        :root:has(> head > meta[name="color-scheme"][content="light"]) {
            color-scheme: light;
        }

        /* Attribute fallbacks for browsers without :has() or light-dark() */
        :root[data-agy-dark="true"] {
            color-scheme: dark;
            --agy-bg: var(--agy-bg-dark);
            --agy-surface: var(--agy-surface-dark);
            --agy-text: var(--agy-text-dark);
            --agy-text-muted: var(--agy-text-muted-dark);
            --agy-link: var(--agy-link-dark);
            --agy-link-hover: var(--agy-link-hover-dark);
            --agy-separator: var(--agy-separator-dark);
            --agy-border: var(--agy-border-dark);
            --agy-selection-bg: var(--agy-selection-bg-dark);
            --agy-selection-text: var(--agy-selection-text-dark);
            --agy-scrollbar-thumb: var(--agy-scrollbar-thumb-dark);
            --agy-scrollbar-track: var(--agy-scrollbar-track-dark);
            --agy-btn-bg: var(--agy-btn-bg-dark);
            --agy-btn-text: var(--agy-btn-text-dark);
            --agy-btn-hover: var(--agy-btn-hover-dark);
            --agy-shadow: var(--agy-shadow-dark);
            --agy-code-bg-start: var(--agy-code-bg-start-dark);
            --agy-code-bg-end: var(--agy-code-bg-end-dark);
            --agy-code-hover-start: var(--agy-code-hover-start-dark);
            --agy-code-hover-end: var(--agy-code-hover-end-dark);
            --agy-code-border: var(--agy-code-border-dark);
            --agy-code-hover-border: var(--agy-code-hover-border-dark);
            --agy-code-text: var(--agy-code-text-dark);
            --agy-code-shadow: var(--agy-code-shadow-dark);
            --agy-code-hover-shadow: var(--agy-code-hover-shadow-dark);
            --agy-copy-bg: var(--agy-copy-bg-dark);
            --agy-copy-text: var(--agy-copy-text-dark);
            --agy-copy-hover-bg: var(--agy-copy-hover-bg-dark);
            --agy-copy-copied-bg: var(--agy-copy-copied-bg-dark);
            --agy-copy-copied-text: var(--agy-copy-copied-text-dark);
            --agy-copy-shadow: var(--agy-copy-shadow-dark);
            --agy-copy-hover-shadow: var(--agy-copy-hover-shadow-dark);
            --agy-copy-copied-shadow: var(--agy-copy-copied-shadow-dark);
            --agy-error-text: var(--agy-error-text-dark);
            --agy-error-bg: var(--agy-error-bg-dark);
            --agy-error-border: var(--agy-error-border-dark);
        }

        :root[data-agy-dark="false"] {
            color-scheme: light;
            --agy-bg: var(--agy-bg-light);
            --agy-surface: var(--agy-surface-light);
            --agy-text: var(--agy-text-light);
            --agy-text-muted: var(--agy-text-muted-light);
            --agy-link: var(--agy-link-light);
            --agy-link-hover: var(--agy-link-hover-light);
            --agy-separator: var(--agy-separator-light);
            --agy-border: var(--agy-border-light);
            --agy-selection-bg: var(--agy-selection-bg-light);
            --agy-selection-text: var(--agy-selection-text-light);
            --agy-scrollbar-thumb: var(--agy-scrollbar-thumb-light);
            --agy-scrollbar-track: var(--agy-scrollbar-track-light);
            --agy-btn-bg: var(--agy-btn-bg-light);
            --agy-btn-text: var(--agy-btn-text-light);
            --agy-btn-hover: var(--agy-btn-hover-light);
            --agy-shadow: var(--agy-shadow-light);
            --agy-code-bg-start: var(--agy-code-bg-start-light);
            --agy-code-bg-end: var(--agy-code-bg-end-light);
            --agy-code-hover-start: var(--agy-code-hover-start-light);
            --agy-code-hover-end: var(--agy-code-hover-end-light);
            --agy-code-border: var(--agy-code-border-light);
            --agy-code-hover-border: var(--agy-code-hover-border-light);
            --agy-code-text: var(--agy-code-text-light);
            --agy-code-shadow: var(--agy-code-shadow-light);
            --agy-code-hover-shadow: var(--agy-code-hover-shadow-light);
            --agy-copy-bg: var(--agy-copy-bg-light);
            --agy-copy-text: var(--agy-copy-text-light);
            --agy-copy-hover-bg: var(--agy-copy-hover-bg-light);
            --agy-copy-copied-bg: var(--agy-copy-copied-bg-light);
            --agy-copy-copied-text: var(--agy-copy-copied-text-light);
            --agy-copy-shadow: var(--agy-copy-shadow-light);
            --agy-copy-hover-shadow: var(--agy-copy-hover-shadow-light);
            --agy-copy-copied-shadow: var(--agy-copy-copied-shadow-light);
            --agy-error-text: var(--agy-error-text-light);
            --agy-error-bg: var(--agy-error-bg-light);
            --agy-error-border: var(--agy-error-border-light);
        }

        @supports (color: light-dark(white, black)) {
            :root,
            :root[data-agy-dark="true"],
            :root[data-agy-dark="false"] {
                --agy-bg: light-dark(var(--agy-bg-light), var(--agy-bg-dark));
                --agy-surface: light-dark(var(--agy-surface-light), var(--agy-surface-dark));
                --agy-text: light-dark(var(--agy-text-light), var(--agy-text-dark));
                --agy-text-muted: light-dark(var(--agy-text-muted-light), var(--agy-text-muted-dark));
                --agy-link: light-dark(var(--agy-link-light), var(--agy-link-dark));
                --agy-link-hover: light-dark(var(--agy-link-hover-light), var(--agy-link-hover-dark));
                --agy-separator: light-dark(var(--agy-separator-light), var(--agy-separator-dark));
                --agy-border: light-dark(var(--agy-border-light), var(--agy-border-dark));
                --agy-selection-bg: light-dark(var(--agy-selection-bg-light), var(--agy-selection-bg-dark));
                --agy-selection-text: light-dark(var(--agy-selection-text-light), var(--agy-selection-text-dark));
                --agy-scrollbar-thumb: light-dark(var(--agy-scrollbar-thumb-light), var(--agy-scrollbar-thumb-dark));
                --agy-scrollbar-track: light-dark(var(--agy-scrollbar-track-light), var(--agy-scrollbar-track-dark));
                --agy-btn-bg: light-dark(var(--agy-btn-bg-light), var(--agy-btn-bg-dark));
                --agy-btn-text: light-dark(var(--agy-btn-text-light), var(--agy-btn-text-dark));
                --agy-btn-hover: light-dark(var(--agy-btn-hover-light), var(--agy-btn-hover-dark));
                --agy-code-bg-start: light-dark(var(--agy-code-bg-start-light), var(--agy-code-bg-start-dark));
                --agy-code-bg-end: light-dark(var(--agy-code-bg-end-light), var(--agy-code-bg-end-dark));
                --agy-code-hover-start: light-dark(var(--agy-code-hover-start-light), var(--agy-code-hover-start-dark));
                --agy-code-hover-end: light-dark(var(--agy-code-hover-end-light), var(--agy-code-hover-end-dark));
                --agy-code-border: light-dark(var(--agy-code-border-light), var(--agy-code-border-dark));
                --agy-code-hover-border: light-dark(var(--agy-code-hover-border-light), var(--agy-code-hover-border-dark));
                --agy-code-text: light-dark(var(--agy-code-text-light), var(--agy-code-text-dark));
                --agy-copy-bg: light-dark(var(--agy-copy-bg-light), var(--agy-copy-bg-dark));
                --agy-copy-text: light-dark(var(--agy-copy-text-light), var(--agy-copy-text-dark));
                --agy-copy-hover-bg: light-dark(var(--agy-copy-hover-bg-light), var(--agy-copy-hover-bg-dark));
                --agy-copy-copied-bg: light-dark(var(--agy-copy-copied-bg-light), var(--agy-copy-copied-bg-dark));
                --agy-copy-copied-text: light-dark(var(--agy-copy-copied-text-light), var(--agy-copy-copied-text-dark));
                --agy-error-text: light-dark(var(--agy-error-text-light), var(--agy-error-text-dark));
                --agy-error-bg: light-dark(var(--agy-error-bg-light), var(--agy-error-bg-dark));
                --agy-error-border: light-dark(var(--agy-error-border-light), var(--agy-error-border-dark));
            }
        }

        ::selection {
            background-color: var(--agy-selection-bg);
            color: var(--agy-selection-text);
        }

        html,
        body {
            background-color: var(--agy-bg) !important;
            color: var(--agy-text) !important;
        }

        /* Auth success & OAuth callback main surfaces, SVG wordmark (via currentColor), copy & links */
        [data-auth-success-page],
        .auth-success-container,
        [data-oauth-page],
        .oauth-callback-container {
            background-color: var(--agy-bg) !important;
            color: var(--agy-text) !important;
        }

        [data-auth-success-page] h1,
        [data-oauth-page] h1 {
            color: var(--agy-text) !important;
        }

        [data-auth-success-page] [data-redirect-message],
        [data-auth-success-page] .redirect-message,
        [data-oauth-page] .instructions {
            color: var(--agy-text-muted) !important;
        }

        [data-auth-success-page] [data-redirect-link],
        [data-auth-success-page] .open-app-link,
        [data-auth-success-page] .docs-link,
        [data-oauth-page] .docs-link {
            color: var(--agy-link) !important;
        }

        [data-auth-success-page] [data-redirect-link]:hover,
        [data-auth-success-page] .open-app-link:hover,
        [data-auth-success-page] .docs-link:hover,
        [data-oauth-page] .docs-link:hover {
            color: var(--agy-link-hover) !important;
        }

        [data-auth-success-page] [data-redirect-link]:focus-visible,
        [data-auth-success-page] .open-app-link:focus-visible,
        [data-auth-success-page] .docs-link:focus-visible,
        [data-oauth-page] .docs-link:focus-visible {
            outline: 2px solid var(--agy-link);
            outline-offset: 2px;
            border-radius: 4px;
        }

        [data-auth-success-page] .separator,
        [data-oauth-page] .separator {
            color: var(--agy-separator) !important;
        }

        /* OAuth callback code box, copy button & error box */
        [data-oauth-page] [data-code-box],
        [data-oauth-page] .code-box {
            background: linear-gradient(135deg, var(--agy-code-bg-start) 0%, var(--agy-code-bg-end) 100%) !important;
            border-color: var(--agy-code-border) !important;
            color: var(--agy-code-text) !important;
            box-shadow: var(--agy-code-shadow) !important;
        }

        [data-oauth-page] [data-code-box]:hover,
        [data-oauth-page] .code-box:hover {
            background: linear-gradient(135deg, var(--agy-code-hover-start) 0%, var(--agy-code-hover-end) 100%) !important;
            border-color: var(--agy-code-hover-border) !important;
            box-shadow: var(--agy-code-hover-shadow) !important;
        }

        [data-oauth-page] [data-copy-btn],
        [data-oauth-page] .copy-btn {
            background: var(--agy-copy-bg) !important;
            color: var(--agy-copy-text) !important;
            box-shadow: var(--agy-copy-shadow) !important;
        }

        [data-oauth-page] [data-copy-btn]:hover,
        [data-oauth-page] .copy-btn:hover {
            background: var(--agy-copy-hover-bg) !important;
            box-shadow: var(--agy-copy-hover-shadow) !important;
        }

        [data-oauth-page] [data-copy-btn]:focus-visible,
        [data-oauth-page] .copy-btn:focus-visible {
            outline: 2px solid var(--agy-link) !important;
            outline-offset: 2px;
        }

        [data-oauth-page] [data-copy-btn].copied,
        [data-oauth-page] .copy-btn.copied {
            background: var(--agy-copy-copied-bg) !important;
            color: var(--agy-copy-copied-text) !important;
            box-shadow: var(--agy-copy-copied-shadow) !important;
        }

        [data-oauth-page] .error {
            color: var(--agy-error-text) !important;
            background: var(--agy-error-bg) !important;
            border: 1px solid var(--agy-error-border) !important;
        }

        /* Blend Three.js particle canvas cleanly into the page background */
        :root[data-agy-dark="true"][data-agy-particles-init="dark"] [data-auth-success-page] .particles-container,
        :root[data-agy-dark="true"][data-agy-particles-init="dark"] [data-oauth-page] .particles-container {
            mix-blend-mode: screen;
        }

        :root[data-agy-dark="true"][data-agy-particles-init="light"] [data-auth-success-page] .particles-container,
        :root[data-agy-dark="true"][data-agy-particles-init="light"] [data-oauth-page] .particles-container {
            filter: invert(1) hue-rotate(180deg);
            mix-blend-mode: screen;
        }

        :root[data-agy-dark="false"][data-agy-particles-init="dark"] [data-auth-success-page] .particles-container,
        :root[data-agy-dark="false"][data-agy-particles-init="dark"] [data-oauth-page] .particles-container {
            filter: invert(1) hue-rotate(180deg);
            mix-blend-mode: multiply;
        }

        /* Google Glue Cookie Notification Bar */
        .glue-cookie-notification-bar {
            background-color: var(--agy-surface) !important;
            border-top: 1px solid var(--agy-border) !important;
            box-shadow: var(--agy-shadow) !important;
        }

        .glue-cookie-notification-bar__text {
            color: var(--agy-text-muted) !important;
        }

        .glue-cookie-notification-bar__more {
            color: var(--agy-link) !important;
        }

        .glue-cookie-notification-bar__more:hover,
        .glue-cookie-notification-bar__more:focus {
            color: var(--agy-link-hover) !important;
            background-color: rgba(138, 180, 248, 0.12) !important;
        }

        .glue-cookie-notification-bar__accept,
        .glue-cookie-notification-bar__reject {
            background-color: var(--agy-btn-bg) !important;
            color: var(--agy-btn-text) !important;
        }

        .glue-cookie-notification-bar__accept:hover,
        .glue-cookie-notification-bar__reject:hover,
        .glue-cookie-notification-bar__accept:focus,
        .glue-cookie-notification-bar__reject:focus {
            background-color: var(--agy-btn-hover) !important;
            color: var(--agy-btn-text) !important;
        }
    `);

    const initialMode = getStoredMode();
    applyTheme(initialMode);
    observeParticlesComponent();

    const handleSystemThemeChange = () => {
        // Never remove a user-pinned 'dark' or 'light' override when OS preference changes
        applyTheme(getStoredMode());
    };

    if (typeof darkMedia.addEventListener === 'function') {
        darkMedia.addEventListener('change', handleSystemThemeChange);
    } else if (typeof darkMedia.addListener === 'function') {
        darkMedia.addListener(handleSystemThemeChange);
    }

    if (document.readyState === 'loading') {
        document.addEventListener(
            'DOMContentLoaded',
            () => {
                const target = document.querySelector('[data-main-particles-component]');
                if (target) {
                    syncParticlesComponent(target);
                }
                if (particlesObserver) {
                    particlesObserver.disconnect();
                    particlesObserver = null;
                }
            },
            { once: true }
        );
    }

    window.addEventListener('beforeunload', disconnectObservers, { once: true });
})();
