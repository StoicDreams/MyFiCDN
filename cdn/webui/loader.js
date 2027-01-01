/*!
 * Web UI Loader - https://webui.stoicdreams.com
 * This script is used to dynamically load Web UI web components (webui-*) from cdn.myfi.ws and app components (app-*) from the local /wc (webui.appSrc) folder as they are encountered in the dom.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict";
const webui = (() => {
    // Framework files load from wherever this loader came from, so a page that loads the loader from a local
    // MyFiCDN server (http://localhost:3180) gets its components, styles, and data from there too.
    const cdnRoot = (() => {
        try {
            const src = document.currentScript && document.currentScript.src;
            if (src) return new URL("../", src).href;
        } catch (_) { }
        return "https://cdn.myfi.ws/";
    })();
    {
        const markdownSrc = `${cdnRoot}js/mdparse.min.js`;
        import(markdownSrc).then((module) => {
            webui.markdown = new module.MarkdownParser();
            webui.loaded = true;
        }).catch((ex) => {
            console.error("Failed to load markdown parser", ex);
            webui.loaded = true;
        });
    }
    const domain = location.hostname;
    const AsyncFunction = (async () => {}).constructor;
    window.AsyncFunction = AsyncFunction;
    const map = {
        subs: Object.create(null),
        triggers: Object.create(null),
        hides: new Set(),
    };
    // Normalized base key -> subscribed data keys, so setData only visits relevant subscribers.
    const subsByBaseKey = new Map();
    const UNSAFE_DATA_KEYS = new Set(["__proto__", "constructor", "prototype"]);
    // Case conversion runs on every data read and attribute change over a small set of distinct keys.
    const CASE_CACHE_LIMIT = 5000;
    const snakeCaches = new Map();
    const camelCache = new Map();
    const pascelCache = new Map();
    function cachedConvert(cache, key, convert) {
        let converted = cache.get(key);
        if (converted === undefined) {
            converted = convert(key);
            if (cache.size >= CASE_CACHE_LIMIT) cache.clear();
            cache.set(key, converted);
        }
        return converted;
    }
    function capitalizeSeparated(key) {
        return key.trim().replace(/((-| )[A-Za-z0-9]{1})/g, (a) => a[1].toUpperCase());
    }
    function isPersistentDataKey(key) {
        return (
            key.startsWith("app-") ||
            key.startsWith("session-") ||
            key === "page-path" ||
            key === "webui-version"
        );
    }
    // TODO: Temp debug
    window.subs = map.subs;
    const resizeSubscribers = {};
    const roles = {};
    /** Whether a title ends with its own punctuation, such as "Ready?", so it needs no colon before a subtitle. */
    function endsPunctuated(title) {
        if (!title) return false;
        // Titles can hold markup, and an entity such as &amp; ends with a semicolon that is not the title's.
        const text = webui.replaceAppData(`${title}`).replace(/<[^>]*>/g, "").replace(/&#?\w+;/g, "x").trim();
        return /[.!?:;,…]["'”’)\]]*$/.test(text);
    }
    // While one page's title is cleared for the next page's, which is not known yet.
    let isTitlePending = false;
    function updatePageTitle() {
        if (isTitlePending) return;
        const pageTitle = webui.getData("page-title");
        // webui.css puts the colon after the header's title, and leaves it out with this.
        map.subs["page-title"]?.forEach((el) => {
            el.toggleAttribute("data-punctuated", endsPunctuated(pageTitle));
        });
        const title = [pageTitle, webui.getData("page-subtitle"), location.hash]
            .filter(Boolean)
            .reduce((text, part) => (text ? `${text}${endsPunctuated(text) ? "" : ":"} ${part}` : `${part}`), "")
            || webui.getData("app-company-singular");
        if (!title) return;
        document.title = webui.replaceAppData(title);
    }
    /** Whether a test is driving the page: Playwright's browsers say so, and jsdom names itself. */
    function isAutomated() {
        return navigator.webdriver === true || /\bjsdom\//.test(navigator.userAgent);
    }
    let lastActive = Date.now();
    // Signing in on www.stoicdreams.com sends the visitor back with #myfi-signin={code}.
    // loadRoles exchanges the code for this site's own session cookie, since browsers no longer share
    // the API's cookie between sites. The code is taken off the address at once, so it isn't bookmarked or shared.
    let pendingSigninCode = (() => {
        const prefix = "#myfi-signin=";
        if (!location.hash.startsWith(prefix)) return null;
        let code = location.hash.substring(prefix.length);
        try {
            code = decodeURIComponent(code);
        } catch {
            // A damaged code can't sign anyone in, and must not stop the page from loading.
            code = "";
        }
        history.replaceState(history.state, "", location.pathname + location.search);
        return code || null;
    })();
    {
        const minTimeout = 1000 * 60 * 5;
        function checkForRoleRefresh() {
            if (webui.userRoles !== 0) {
                let autoSignout =
                    (webui.getData("session-autosignout") || 30) * 60 * 1000;
                if (autoSignout < minTimeout) {
                    autoSignout = minTimeout;
                }
                const expiresAt = lastActive + autoSignout;
                if (Date.now() < expiresAt) {
                    setTimeout(() => checkForRoleRefresh(), autoSignout);
                    webui.loadRoles().catch((ex) => {
                        webui.log.warn("Failed to refresh roles", ex);
                    });
                } else {
                    setTimeout(() => checkForRoleRefresh(), minTimeout);
                }
            } else {
                setTimeout(() => checkForRoleRefresh(), minTimeout);
            }
        }
        setTimeout(() => checkForRoleRefresh(), minTimeout);
    }
    const appDataOnce = [];
    /** Styles that all but stop movement, for visitors who asked for less. They still end, for code waiting on them. */
    const calmStyles = "*, *::before, *::after, :host { animation-duration: 0.01ms !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; transition-delay: 0s !important; scroll-behavior: auto !important; }";
    /** Shared by every component's shadow DOM. See setReduceMotion. */
    const calmSheet = (() => {
        try {
            return new CSSStyleSheet();
        } catch {
            return null;
        }
    })();
    const appDataLimit = [
        "app-name",
        "app-company-singular",
        "app-company-possessive",
        "app-domain",
        "app-support-email",
        "app-api",
        "app-not-found-html",
        "app-data-endpoint",
        "app-content-endpoint",
    ];
    const notifyForAppDataChanges = [];
    const notifyForSessionDataChanges = [];
    // Lookup of {PLACEHOLDER} -> data key, rebuilt only when the set of data keys changes.
    let dataTokens = null;
    let sessionPersistQueued = false;
    function notifyAppDataChanged(changeDetails) {
        if (changeDetails.type !== "update") dataTokens = null;
        // A copy, since a handler can stop watching while it runs, which would skip the handler after it.
        [...notifyForAppDataChanges].forEach((handler) => {
            if (!handler) return;
            handler(changeDetails, watchedAppData);
        });
    }
    function notifySessionDataChanged(changeDetails) {
        if (changeDetails.type !== "update") dataTokens = null;
        [...notifyForSessionDataChanges].forEach((handler) => {
            if (!handler) return;
            handler(changeDetails, watchedSessionData);
        });
        if (sessionPersistQueued) return;
        sessionPersistQueued = true;
        queueMicrotask(() => {
            sessionPersistQueued = false;
            storage.setItem("session-data", JSON.stringify(watchedSessionData));
        });
    }
    function getHandler(notifyHandler) {
        const handler = {
            set(target, property, value, receiver) {
                const oldValue = target[property];
                const changeType = property in target ? "update" : "add";
                const success = Reflect.set(target, property, value, receiver);
                if (success && oldValue !== value) {
                    notifyHandler({
                        type: changeType,
                        property: property,
                        oldValue: oldValue,
                        newValue: value,
                        timestamp: new Date(),
                    });
                }
                return success;
            },
            deleteProperty(target, property) {
                if (property in target) {
                    const oldValue = target[property];
                    const success = Reflect.deleteProperty(target, property);
                    if (success) {
                        notifyHandler({
                            type: "delete",
                            property: property,
                            oldValue: oldValue,
                            timestamp: new Date(),
                        });
                    }
                    return success;
                }
                return true;
            },
        };
        return handler;
    }
    const watchedAppData = (() => {
        const appData = {
            "app-name": "App",
            "app-company-singular": "Company",
            "app-company-possessive": `Company's`,
            "app-content-endpoint": "/d",
            "app-domain": domain.toLowerCase(),
            // The address the shared contact, privacy, terms, and refund pages give. A site sets `appSupportEmail` in appConfig.json to use its own.
            "app-support-email": "support@stoicdreams.com",
            "page-title": "",
            "page-subtitle": "",
            "page-path": location.pathname,
        };
        return new Proxy(appData, getHandler(notifyAppDataChanged));
    })();
    // TODO: debug
    window.appData = watchedAppData;
    let isProcessing = false;
    const watchedSessionData = (() => {
        const sessionData = {
            "session-user-role": 0,
            "session-username": "Guest",
            "session-full-name": "Guest",
            "session-first-name": "Guest",
            "session-last-name": "",
            "session-autosignout": 30,
        };
        return new Proxy(sessionData, getHandler(notifySessionDataChanged));
    })();
    // TODO: debug
    window.sessionData = watchedSessionData;
    const appSettings = {
        appType: "website",
        isDesktopApp: false,
        rootPage: "root",
        contentExtension: ".md",
        // Set by webui-app's page-content and page-data attributes, which win over the app data endpoints.
        pageContentEndpoint: undefined,
        pageDataEndpoint: undefined,
        encryptPageContent: false,
        encryptPageData: "base64",
    };
    const debug = false;
    const memStorageCache = {};
    const STORAGE_ACCEPTED_KEY = "storage_accepted";
    const ACCEPT_SESSION_STORAGE = "1";
    const ACCEPT_LOCAL_STORAGE = "2";
    const cachedFetches = new Map();
    let acceptedStorage = ACCEPT_SESSION_STORAGE;
    /**
     * Use the browser's "localStorage" or "sessionStorage". Reading either throws when the visitor blocks site data, and
     * writing throws when it is full, so values are then only kept in memory.
     */
    function useStorage(name, action) {
        try {
            return action(window[name]);
        } catch {
            return undefined;
        }
    }
    function useActiveStorage(action) {
        return useStorage(acceptedStorage === ACCEPT_LOCAL_STORAGE ? "localStorage" : "sessionStorage", action);
    }
    if (useStorage("localStorage", (store) => store.getItem(STORAGE_ACCEPTED_KEY)) === ACCEPT_LOCAL_STORAGE) {
        acceptedStorage = ACCEPT_LOCAL_STORAGE;
    }
    useActiveStorage((store) => {
        Object.keys(store).forEach((key) => {
            memStorageCache[key] = store.getItem(key);
        });
    });
    useStorage(acceptedStorage === ACCEPT_LOCAL_STORAGE ? "sessionStorage" : "localStorage", (store) => store.clear());
    class MemStorage {
        STORAGE_ACCEPTED_KEY = STORAGE_ACCEPTED_KEY;
        ACCEPT_SESSION_STORAGE = ACCEPT_SESSION_STORAGE;
        ACCEPT_LOCAL_STORAGE = ACCEPT_LOCAL_STORAGE;
        key(key) {
            return Object.hasOwn(memStorageCache, key) ? key : null;
        }
        clear() {
            Object.keys(memStorageCache).forEach((key) => {
                delete memStorageCache[key];
            });
            useActiveStorage((store) => store.clear());
        }
        removeItem(key) {
            delete memStorageCache[key];
            useActiveStorage((store) => store.removeItem(key));
        }
        setItem(key, value) {
            memStorageCache[key] = value;
            useActiveStorage((store) => store.setItem(key, value));
        }
        getItem(key) {
            return memStorageCache[key] ?? "";
        }
        acceptLocalStorage() {
            acceptedStorage = ACCEPT_LOCAL_STORAGE;
            this.setItem(STORAGE_ACCEPTED_KEY, acceptedStorage);
            useStorage("sessionStorage", (store) => store.clear());
            this.saveAll();
        }
        acceptSessionStorage() {
            acceptedStorage = ACCEPT_SESSION_STORAGE;
            this.setItem(STORAGE_ACCEPTED_KEY, acceptedStorage);
            useStorage("localStorage", (store) => store.clear());
            this.saveAll();
        }
        saveAll() {
            Object.keys(memStorageCache).forEach((key) => this.setItem(key, memStorageCache[key]));
        }
    }
    const storage = new MemStorage();
    class WebUI {
        /**
         * Relative path to custom web components.
         * Change this only if you use a different subfolder to hold your custom components.
         *
         * @returns {string} '.min'
         * @example
         * webui.appSrc = '/custom-components';
         */
        appSrc = "/wc";
        /**
         * Root url of the Web UI framework files, taken from where the loader was loaded.
         * Read it to load other framework files from the same place, such as the local MyFiCDN server in development.
         *
         * @returns {string} 'https://cdn.myfi.ws/'
         * @example
         * fetch(`${webui.cdnRoot}roles.json`);
         */
        cdnRoot = cdnRoot;
        /**
         * Postfix for web components.
         * Set this to '' if you want non-minified versions of web components.
         *
         * @returns {string} '.min' | ''
         * @example
         * webui.appMin = '';
         */
        appMin = ".min";
        /**
         * App configuration data.
         * Typically this should only be updated by webui-app-config.
         *
         * @returns {object}
         * @example html
         * <webui-app-config example="one"></webui-app-config>
         */
        appConfig = {};
        /**
         * Instance of class MarkdownParser - a Web UI specific Markdown parser.
         *
         * This is a custom markdown parser developed specifically for Web UI flavored markdown which prioritizes HTML support within markdown and using Web UI components to handle specific conversion to HTML.
         *
         * Standard markdown is generally supported, but can include extra syntax support for Web UI specific options.
         *
         * One noteable deviation from standard markdown is sequential paragraph lines are not merged into a single paragraph, but instead are treated as separate paragraphs.
         *
         * @returns {MarkdownParser}
         * @example
         * let markdown = '# Title';
         * let result = webui.markdown.parse(markdown);
         */
        markdown = {
            parse(...args) {
                console.error("Unhandled webui.markdown parse", args);
                return "";
            },
        };
        constructor() {
            this._appSettings = appSettings;
            this.storage = storage;
            let cachedSessionData = this.storage.getItem("session-data") || {};
            if (typeof cachedSessionData === "string") {
                try {
                    cachedSessionData = JSON.parse(cachedSessionData);
                } catch (ex) {
                    console.error("Discarding unreadable session data", ex);
                    cachedSessionData = {};
                }
            }
            Object.keys(cachedSessionData).forEach((key) => {
                watchedSessionData[key] = cachedSessionData[key];
            });
            // A theme chosen with webui-theme-selector applies before the page draws, so it never flashes the default.
            const theme = watchedSessionData["session-theme"];
            if (typeof theme === "string" && theme) {
                document.documentElement.dataset.theme = theme;
            }
            // So are the colors adjusted for it: { [theme]: { "--color-primary": "#5e0592", ... } }.
            const adjusted = watchedSessionData["session-theme-colors"]?.[typeof theme === "string" ? theme : ""];
            if (adjusted && typeof adjusted === "object") {
                Object.entries(adjusted).forEach(([property, value]) => {
                    if (/^--color-[a-z]+(-offset)?$/.test(property) && typeof value === "string") {
                        document.documentElement.style.setProperty(property, value);
                    }
                });
            }
            // And so do the visitor's text size and motion choices from webui-site-settings.
            this.setTextSize(watchedSessionData["session-text-size"], false);
            this.setReduceMotion(watchedSessionData["session-reduce-motion"], false);
        }
        /**
         * Alert system for displaying alerts to user
         *
         * To fully enable this process, include <webui-alerts> component in your index.html.
         *
         * @param {string|Node} message - Message to display to user
         * @param {string} variant - danger|success|warning|info
         * @returns {undefined} webui.addAlert takes the same, plus { popup: false } to add it to the list without
         * a popup, and resolves to the webui-alert, which fires close when the user closes it.
         * @example
         * webui.alert('Hello World');
         * webui.alert('Hello World', 'danger');
         * webui.alert('Hello World', 'warning');
         * webui.alert('Hello World', 'success');
         */
        alert(message, variant) {
            webui.log.warn(
                "Alerts are not setup for this website",
                message,
                variant,
            );
        }
        /**
         * Apply data to markdown and convert to HTML
         *
         * @param {string} content - Markdown to apply data to and convert to HTML.
         * @param {boolean} preTrim - Pretrim leading spaces in lines prior to conversion.
         * @param {boolean} noParagraph - Exclude wrapping single lined content with a paragraph element.
         * @returns {string} Converted HTML.
         * @example
         * '<p>Hello World</p>\n' == webui.applyAppDataToContent('Hello World');
         */
        applyAppDataToContent(content, preTrim, noParagraph) {
            const data = typeof preTrim !== "boolean" ? preTrim : undefined;
            const pt = typeof preTrim === "boolean" ? preTrim : undefined;
            return this.parseWebuiMarkdown(
                this.replaceAppData(content, data),
                pt,
                noParagraph,
            );
        }
        /**
         * Placeholder for method to call when applying dynamic styles.
         *
         * This method is intended to be overwritten by the app.js component.
         *
         * This should generally only be used internally by Web UI.
         *
         * @returns {undefined}
         * @example
         * // within an app.js component constructor
         * webui.applyDynamicStyles = () => { t.applyDynamicStyles(); };
         */
        applyDynamicStyles() {}
        /**
         * Safely deep clone an object.
         *
         * @param {any} data - Any data
         * @returns {any}
         * @example
         * let original = {one:[1,2,3]};
         * let cloned = webui.clone(original);
         * original.one.shift();
         * console.log(original, cloned); // {one:[2,3]}, {one:[1,2,3]}
         */
        clone(data) {
            if (data === undefined || data === null) return data;
            if (typeof data !== "object") return data;
            try {
                return structuredClone(data);
            } catch {
                data = { ...data };
                return structuredClone(data);
            }
        }
        /**
         * Escape special characters from text meant to include in code snippet.
         *
         * Escapes &, <, and >.
         *
         * @param {string} text - Text to apply translations to.
         * @returns {string}
         * @example
         * let original = {one:[1,2,3]};
         * let cloned = webui.clone(original);
         * original.one.shift();
         * console.log(original, cloned); // {one:[2,3]}, {one:[1,2,3]}
         */
        escapeCode(text) {
            return text
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;");
        }
        /**
         * Escape double quotes.
         *
         * @param {string} text
         * @returns {string}
         */
        escapeQuote(text) {
            return text.replace(/"/g, "&quot;");
        }
        /**
         * Escape special characters for HTML.
         *
         * replaces " with &amp;quot;
         *
         * replaces ' with &amp;#039;
         *
         * replaces & with &amp;amp;
         *
         * replaces < with &amp;lt;
         *
         * replaces > with &amp;gt;
         *
         * @param {string} text
         * @returns {string}
         */
        escapeHtml(text) {
            return text
                .replace(/&/g, "&amp;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#039;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;");
        }
        /**
         * Create an element.
         *
         * @param {string} name
         * @param {object} attr
         * @returns {Node}
         */
        create(name, attr) {
            const el = document.createElement(name);
            return this.attachAttributes(el, attr);
        }
        /**
         * Convert html representing a single element into a Node.
         *
         * @param {string} html
         * @param {object} attr
         * @returns {Node}
         */
        createFromHTML(html, attr) {
            const container = this.create("div");
            container.innerHTML = html;
            const el = container.childNodes[0];
            if (!el) return el;
            return this.attachAttributes(el, attr);
        }
        /**
         * Attach attributes to an element.
         *
         * @param {Node} el - The element to attach attributes to.
         * @param {object} attr - The attributes to attach.
         * @returns {Node}
         */
        attachAttributes(el, attr) {
            if (attr) {
                // Content goes first, whatever the order given. Attributes can add to it, such as a button's start-icon,
                // and setting it after them would remove what they added.
                const content = { innerHTML: "innerHTML", html: "innerHTML", innerText: "innerText", text: "innerText" };
                const keys = Object.keys(attr);
                keys.filter((key) => Object.hasOwn(content, key)).forEach((key) => { el[content[key]] = attr[key]; });
                keys.filter((key) => !Object.hasOwn(content, key)).forEach((key) => {
                    if (typeof attr[key] === "function") {
                        el.addEventListener(key, attr[key]);
                    } else {
                        el.setAttribute(key, attr[key]);
                    }
                });
            }
            return el;
        }
        /**
         * Find the closest ancestor element that matches the selector.
         *
         * @param {Node} target
         * @param {string} selector
         * @returns {Node}
         */
        closest(target, selector) {
            if (!target) return null;
            if (target.composedPath instanceof Function) {
                const path = target.composedPath();
                for (const el of path) {
                    if (el instanceof Element && el.matches(selector))
                        return el;
                }
            } else {
                let el = target;
                while (el) {
                    if (el.matches instanceof Function && el.matches(selector))
                        return el;
                    el = el.parentNode || el.host;
                }
            }
            return null;
        }
        /**
         * Copy a string to the clipboard.
         *
         * @param {string} value
         * @returns {undefined}
         */
        async copyToClipboard(value) {
            if (navigator.clipboard) {
                await navigator.clipboard.writeText(value);
            } else {
                // Browsers leave the clipboard out of pages opened without https, so copy a selection there.
                const focused = document.activeElement;
                const area = document.createElement("textarea");
                area.value = value;
                area.readOnly = true;
                area.style.cssText = "position:fixed;inset:0 auto auto 0;opacity:0;";
                // An open dialog keeps focus to itself, so the text has to be inside it.
                ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append(area);
                area.focus({ preventScroll: true });
                area.select();
                const copied = document.execCommand("copy");
                area.remove();
                focused?.focus?.({ preventScroll: true });
                if (!copied) throw new Error("This browser did not allow copying.");
            }
            webui.alert("Copied code to clipboard", "success");
        }
        /**
         * Defines a custom web component.
         *
         * This is the base for how all Web UI components are created.
         *
         * @param {string} name
         * @param {object} options
         * @returns {Node}
         */
        define(name, options) {
            if (typeof name !== "string") {
                console.error("name in webui.define(name) must be a string");
                return;
            }
            if (
                name.substring(0, 6) !== "webui-" &&
                name.substring(0, 4) !== "app-"
            ) {
                console.error(
                    "name in webui.define(name) must start with the prefix `app-`.",
                );
                return;
            }
            options = options || {};
            options.attr = options.attr || [];
            if (typeof options.attr === "string") {
                options.attr = options.attr.split(/[, ]+/);
            }
            options.flags = options.flags || [];
            if (typeof options.flags === "string") {
                options.flags = options.flags.split(/[, ]+/);
            }
            ["class"].forEach((attr) => {
                if (options.attr.indexOf(attr) === -1) {
                    options.attr.push(attr);
                }
            });
            const defineOptions = {};
            let shadowTemplate = 0;
            let sharedSheet = null;
            let hasShadowFields = false;
            if (options.shadowTemplate) {
                shadowTemplate = webui.create("template");
                if (options.linkCss) {
                    // Deprecated: style shadow DOM with the variables in webui.css, which inherit into it,
                    // and put content that needs page styles in a slot. Kept so older components still work.
                    webui.log.warn(`${name}: linkCss is deprecated. Style the shadow DOM with Web UI CSS variables, and slot content that needs page styles.`);
                    shadowTemplate.innerHTML = `<link rel="stylesheet" href="${cdnRoot}css/webui.min.css">${options.shadowTemplate}`;
                } else {
                    shadowTemplate.innerHTML = options.shadowTemplate;
                }
                delete options.shadowTemplate;
                sharedSheet = extractSharedStyleSheet(shadowTemplate.content);
                hasShadowFields = !!shadowTemplate.content.querySelector("input,select");
            }
            if (
                options.watchVisibility &&
                options.attr.indexOf("visible") === -1
            ) {
                options.attr.push("visible");
            }
            const isInput = options.isInput || name.indexOf("input") !== -1;
            if (isInput) {
                // Form values otherwise only update on input and change events, which code setting a value does not fire.
                const valueProp = options.props?.value;
                if (valueProp?.set) {
                    const set = valueProp.set;
                    options.props.value = {
                        ...valueProp,
                        set(value) {
                            set.call(this, value);
                            this.internals_.setFormValue(this.value);
                        },
                    };
                }
                if (typeof options.setValue === "function") {
                    const setValue = options.setValue;
                    options.setValue = function (...args) {
                        const result = setValue.apply(this, args);
                        this.internals_.setFormValue(this.value);
                        return result;
                    };
                }
            }
            const optionKeys = Object.keys(options);
            class CustomElement extends HTMLElement {
                static formAssociated = isInput;
                disconnectHandlers = [];
                constructor() {
                    super();
                    const t = this;
                    if (isInput) {
                        t.internals_ = t.attachInternals();
                        t.addEventListener("keyup", (ev) => {
                            if (ev.key === "Enter" && ev.ctrlKey) {
                                const form = t.internals_.form;
                                ev.preventDefault();
                                ev.stopPropagation();
                                form?.requestSubmit();
                            }
                        });
                    }
                    if (options.props) {
                        Object.keys(options.props).forEach((key) => {
                            Object.defineProperty(t, key, options.props[key]);
                        });
                    }
                    if (isInput) {
                        Object.defineProperty(t, "name", {
                            get() {
                                return t.getAttribute("name");
                            },
                            set(v) {
                                // No name, such as when the attribute is removed, leaves the field out of its form.
                                if (v === null || v === undefined) t.removeAttribute("name");
                                else t.setAttribute("name", v);
                            },
                        });
                        t.addEventListener("input", (_) => {
                            t.internals_.setFormValue(t.value);
                        });
                        t.addEventListener("change", (_) => {
                            t.internals_.setFormValue(t.value);
                        });
                    }
                    t._id = `d${webui.uuid()}`.replaceAll("-", "").toLowerCase();
                    t.options = options;
                    if (shadowTemplate) {
                        t.template = shadowTemplate.content.cloneNode(true);
                    }
                    optionKeys.forEach((key) => {
                        if (key === "constructor") {
                            t._constructor = options[key].bind(t);
                        } else if (typeof options[key] === "function") {
                            t[key] = options[key].bind(t);
                        } else {
                            t[key] = options[key];
                        }
                    });
                    if (t._constructor) {
                        t._constructor();
                    }
                    if (shadowTemplate) {
                        const shadow = t.attachShadow({ mode: "open" });
                        if (sharedSheet) {
                            shadow.adoptedStyleSheets = calmSheet ? [sharedSheet, calmSheet] : [sharedSheet];
                        }
                        // Something is copying attributes from the parent webui-dropdown to the input/select elements on the first click in Edge browser.
                        function removeBugAttributes(el) {
                            [
                                "value",
                                "preload",
                                "data-options",
                                "data-trigger",
                                "data-subscribe",
                            ].forEach((key) => {
                                el.removeAttribute(key);
                            });
                        }
                        (hasShadowFields ? ["input", "select"] : []).forEach((selector) => {
                            webui
                                .querySelectorAll(selector, t.template)
                                .forEach((el) => {
                                    ["event", "click", "blur"].forEach(
                                        (evname) => {
                                            el.addEventListener(
                                                evname,
                                                (ev) => {
                                                    setTimeout(() => {
                                                        removeBugAttributes(el);
                                                    }, 0);
                                                },
                                            );
                                        },
                                    );
                                    ["input", "change"].forEach((evname) => {
                                        el.addEventListener(evname, (ev) => {
                                            // Composed events already reach the host, so re-dispatching would fire them twice.
                                            if (ev.composed && ev.bubbles && !ev.cancelBubble) return;
                                            t.dispatchEvent(
                                                new Event(evname, {
                                                    bubbles: true,
                                                    composed: true,
                                                }),
                                            );
                                        });
                                    });
                                });
                        });
                        shadow.appendChild(t.template);
                    }
                    t._isConstructed = true;
                }
                static get observedAttributes() {
                    return options.attr.concat(options.flags);
                }
                addDataset(key, value) {
                    const t = this;
                    if (t.hasDataset(key, value)) {
                        webui.log.info(
                            "Dataset already has that value",
                            key,
                            value,
                        );
                        return;
                    }
                    let ds = t.getAttribute(`data-${key}`);
                    ds = ds ? ds.split("|") : [];
                    ds.push(value);
                    t.setAttribute(`data-${key}`, ds.join("|"));
                }
                hasDataset(key, value) {
                    const t = this;
                    let ds = t.getAttribute(`data-${key}`);
                    ds = ds ? ds.split("|") : [];
                    if (value === undefined) {
                        return ds.length !== 0;
                    }
                    return ds.includes(value);
                }
                // Form callbacks are read from the prototype when the element is defined, so instance assignments never run.
                formResetCallback() {
                    if (options.formResetCallback) {
                        options.formResetCallback.call(this);
                        return;
                    }
                    if (this.value === undefined) return;
                    this.value = "";
                    this.internals_?.setFormValue(this.value);
                }
                formDisabledCallback(isDisabled) {
                    options.formDisabledCallback?.call(this, isDisabled);
                }
                formStateRestoreCallback(state, mode) {
                    if (options.formStateRestoreCallback) {
                        options.formStateRestoreCallback.call(this, state, mode);
                    } else if (this.value !== undefined) {
                        this.value = state;
                    }
                }
                attributeChangedCallback(property, oldValue, newValue) {
                    const t = this;
                    if (oldValue === newValue) return;
                    const propDefined = property;
                    property = webui.toCamel(property);
                    if (property === "class") {
                        property = "_class";
                    }
                    if (
                        property === "_class" &&
                        t.shadowRoot &&
                        t.shadowRoot.childNodes
                    ) {
                        t.shadowRoot.childNodes.forEach((node) => {
                            if (node.nodeName === "SLOT") {
                                node.className = newValue;
                            }
                        });
                    }
                    if (
                        options.flags.indexOf(propDefined) !== -1 ||
                        options.flags.indexOf(property) !== -1
                    ) {
                        newValue = webui.setFlag(this, property, newValue);
                    } else {
                        webui.setProperty(this, property, newValue);
                    }
                    if (t.attrChanged) {
                        t.attrChanged(property, newValue);
                    }
                }
                async connectedCallback() {
                    const t = this;
                    if (typeof options.onResize === "function") {
                        resizeSubscribers[t._id] = options.onResize.bind(t);
                    }
                    if (options.content) {
                        t.classList.add("content");
                    }
                    t._isConnected = true;
                    if (options.watchVisibility) {
                        getVisibilityObserver().observe(t);
                    }
                    if (t._connectedInit) {
                        // While it was off the page, the bindings inside its shadow root were let go.
                        t.shadowRoot?.querySelectorAll(REGISTRATION_SELECTOR).forEach(registerNode);
                        await t._preloaded;
                        setTimeout(() => runConnected(t), 1);
                        return;
                    }
                    t._connectedInit = true;
                    // Descendants are handled by the walk or observer that found this element.
                    checkAddedNode(t, true);
                    if (t.preload) {
                        t._preloaded = preloadComponents(t.preload);
                        await t._preloaded;
                    }
                    setTimeout(() => runConnected(t), 1);
                    if (t.shadowRoot && t.shadowRoot.childNodes) {
                        t.setAttribute("has-shadow", true);
                        t.shadowRoot.childNodes.forEach((node) => {
                            if (node.nodeName === "SLOT") {
                                node.classList = t.classList;
                            }
                        });
                    }
                    if (isInput) {
                        t.internals_.setFormValue(t.value);
                    }
                }
                disconnectedCallback() {
                    const t = this;
                    t._isConnected = false;
                    if (options.watchVisibility) {
                        getVisibilityObserver().unobserve(t);
                    }
                    if (resizeSubscribers[t._id]) {
                        delete resizeSubscribers[t._id];
                    }
                    if (typeof t.disconnected === "function") {
                        t.disconnected();
                    }
                    t.disconnectHandlers.forEach((h) => {
                        h();
                    });
                }
                getSlot(name) {
                    let node = null;
                    this.childNodes.forEach((n) => {
                        if (n.slot === name) {
                            node = n;
                        }
                    });
                    return node;
                }
                isFlagged(name) {
                    return this[name] !== undefined && this[name] !== false;
                }
                setTheme(value) {
                    webui.setTheme(this, value);
                }
                setHeight(value) {
                    const num = webui.pxIfNumber(value);
                    this.style.height = num;
                    this.style.minHeight = num;
                }
                snapshot() {
                    const t = this;
                    const snapshot = {};
                    if (t.options?.attr?.length) {
                        t.options.attr.forEach((attr) => {
                            const key = webui.toCamel(attr);
                            snapshot[key] = t[key];
                        });
                    }
                    if (t.props) {
                        Object.keys(t.props).forEach((key) => {
                            snapshot[key] = t[key];
                        });
                    }
                    if (typeof t.value !== "undefined") {
                        snapshot.value = t.value;
                    }
                    snapshot.classList = Array.from(t.classList).sort();
                    t._snapshot = JSON.stringify(snapshot);
                    return t._snapshot;
                }
                triggerChange(includeInput = false) {
                    if (includeInput) {
                        this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
                    }
                    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
                    // Content webui-content holds while it is out of view is outside the document, where the page's
                    // input and change listeners never hear its events, so its data is written directly.
                    if (!this.isConnected) handleDataTrigger(this);
                }
                get hasChanges() {
                    const a = this._snapshot;
                    const b = this.snapshot();
                    if (a === undefined) {
                        return true;
                    }
                    return a !== b;
                }
            }
            customElements.define(name, CustomElement, defineOptions);
        }
        /**
         * Display a duration of seconds in a human readable format.
         *
         * @param {number} value
         * @param {string} onZero
         * @returns {string}
         */
        displaySeconds(value, onZero = "0 seconds") {
            let seconds = parseFloat(value) || 0;
            if (seconds === 0) return onZero;
            if (seconds < 60) return `${value} seconds`;
            let min = Math.floor(seconds / 60);
            seconds = seconds % 60;
            if (min < 60) return `${min} min, ${seconds} sec`;
            let hr = Math.floor(min / 60);
            min = min % 60;
            if (hr < 24)
                return `${hr} hr${hr > 1 ? "s" : ""}, ${min} min, ${seconds} sec`;
            const days = Math.floor(hr / 24);
            hr = hr % 24;
            const result = [];
            result.push(`${days} day${days > 1 ? "s" : ""}`);
            min = min + hr * 60;
            seconds = seconds + min * 60;
            if (seconds > 0) {
                result.push(webui.displaySeconds(seconds));
            }
            return result.join(" ");
        }
        /**
         * Display a duration of minutes in a human readable format.
         *
         * @param {number} value
         * @param {string} onZero
         * @returns {string}
         */
        displayMinutes(value, onZero = "0 minutes") {
            let min = parseFloat(value) || 0;
            if (min === 0) return onZero;
            if (min < 60) return `${min} minutes`;
            let hr = Math.floor(min / 60);
            min = min % 60;
            if (hr < 24) return `${hr} hr${hr > 1 ? "s" : ""}, ${min} min`;
            const days = Math.floor(hr / 24);
            hr = hr % 24;
            const result = [];
            result.push(`${days} day${days > 1 ? "s" : ""}`);
            min = min + hr * 60;
            if (min > 0) {
                result.push(webui.displayMinutes(min));
            }
            return result.join(" ");
        }
        /**
         * Display a number with leading zeros.
         *
         * @param {number} number - The number to format.
         * @param {number} count - The total length of the output string.
         * @returns {string}
         */
        displayLeadingZero(number, count = 2) {
            const pad = count - `${number}`.length;
            if (pad <= 0) return `${number}`;
            return `${"0".repeat(pad)}${number}`;
        }
        /**
         * Escape text for display in HTML.
         *
         * replaces & with &amp;amp;
         *
         * replaces < with &amp;lt;
         *
         * replaces > with &amp;gt;
         *
         * replaces " with &amp;quot;
         *
         * replaces ' with &amp;#39;
         *
         * replaces / with &amp;#x2F;
         *
         * replaces ` with &amp;#96;
         *
         * @param {string} text
         * @returns {string}
         */
        escapeForHTML(text) {
            return text
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#39;")
                .replace(/\//g, "&#x2F;")
                .replace(/`/g, "&#96;");
        }
        /**
         * Fetch from API using root endpoint as defined in App config.
         *
         * @param {string} url
         * @param {object} data
         * @param {string} method (POST|GET|DELETE|PATCH)
         * @returns {string}
         */
        async fetchApi(url, data, method = "POST") {
            const t = this;
            if (!url.startsWith("http")) {
                let limit = 0;
                while (!t.appConfig.appApi && limit++ < 100) {
                    await t.wait(100);
                }
                const api = t.appConfig.appApi || "";
                url = url[0] === "/" ? `${api}${url}` : `${api}/${url}`;
            }
            let headers = {};
            if (data?.headers) {
                // Copied, so the caller can send the same object again.
                headers = { ...data.headers };
                if (!(data instanceof FormData)) {
                    data = { ...data };
                    delete data.headers;
                }
            }
            let body = data;
            const contentType = headers["Content-Type"];
            headers["Content-Type"] = contentType || "text/plain";
            if (!headers["x-cookie-age"]) {
                headers["x-cookie-age"] =
                    webui.getData("session-autosignout") || 30;
            }
            if (["get"].indexOf(method.toLowerCase()) !== -1) {
                body = undefined;
            } else if (data instanceof FormData) {
                // The browser must set this itself so the header includes the multipart boundary.
                delete headers["Content-Type"];
            } else if (typeof data !== "string") {
                headers["Content-Type"] = contentType || "application/json";
                body = JSON.stringify(data);
            }
            return await fetch(url, {
                method: method.toUpperCase(),
                credentials: "include",
                mode: "cors",
                cache: "no-cache",
                body: body,
                headers: headers,
            });
        }
        /**
         * Fetch from url using a get request, caching response. Subsequent requests to the same url will skip fetch and just returned cached data.
         *
         * Endpoint is expected to not change for lifetime of user session.
         *
         * @param {string} url
         * @param {boolean} isJson Set true to apply JSON parsing on response body, false to return body untouched.
         * @returns {string|any}
         */
        fetchWithCache(url, isJson) {
            const key = `${isJson ? "json" : "text"}:${url}`;
            let request = cachedFetches.get(key);
            if (!request) {
                request = fetch(url).then((res) => {
                    if (!res.ok) {
                        throw new Error(`Request for ${url} failed with status ${res.status}`);
                    }
                    return isJson ? res.json() : res.text();
                });
                cachedFetches.set(key, request);
                request.catch(() => cachedFetches.delete(key));
            }
            return request;
        }
        /**
         * Decode base64 string to decoded value. Text is read as UTF-8, and data that is not UTF-8 is returned one character per byte.
         *
         * @param {string} encoded
         * @returns {string}
         */
        fromBase64(encoded) {
            encoded = encoded.replace(/-/g, "+").replace(/_/g, "/");
            while (encoded.length % 4 !== 0) {
                encoded = `${encoded}=`;
            }
            const binary = atob(encoded);
            try {
                return new TextDecoder("utf-8", { fatal: true }).decode(
                    Uint8Array.from(binary, (c) => c.charCodeAt(0)),
                );
            } catch {
                return binary;
            }
        }
        /**
         * Helper to format bytes into KB/MB.
         *
         * @param {string} bytes - bytes
         * @param {string} decimals - default 2
         * @returns {undefined}
         * @example
         * webui.formatBytes(webui.getBase64Size(btoa('Hello World')));
         */
        formatBytes(bytes, decimals = 2) {
            if (!+bytes) return "0 Bytes";
            const k = 1024;
            const dm = decimals < 0 ? 0 : decimals;
            const sizes = ["Bytes", "KB", "MB", "GB", "TB", "PB"];
            const i = Math.min(
                sizes.length - 1,
                Math.max(0, Math.floor(Math.log(bytes) / Math.log(k))),
            );
            return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
        }
        /**
         * Helper to calculate exact bytes from Base64 string.
         *
         * @param {string} base64String - base64 string to calculate size from
         * @returns {undefined}
         * @example
         * webui.getBase64Size(btoa('Hello World'));
         * webui.formatBytes(webui.getBase64Size(btoa('Hello World')));
         */
        getBase64Size(base64String) {
            if (!base64String) return 0;
            const clean = base64String.includes(",")
                ? base64String.split(",")[1]
                : base64String;
            const padding = (clean.match(/=*$/) || [""])[0].length;
            return clean.length * 0.75 - padding;
        }
        /**
         * Get data from key, or pass multiple keys to return array of results.
         *
         * @param {string} args
         * @returns {any}
         */
        getData(...args) {
            if (args.length === 0) return undefined;
            if (args.length > 1) {
                const result = [];
                args.forEach((key) => {
                    result.push(webui.getData(key));
                });
                return result;
            }
            if (typeof args[0] !== "string") {
                console.error("Invalid key for webui.getData", args[0], args);
                return;
            }
            const key = args[0].split(":")[0];
            const dataContainer = webui.toSnake(key, "-").startsWith("session-")
                ? watchedSessionData
                : watchedAppData;
            let data = webui.getNestedData(key, dataContainer);
            if (data === undefined) {
                data = webui.getNestedData(
                    `session-${key}`,
                    watchedSessionData,
                );
                if (data !== undefined) return webui.clone(data);
                data = webui.getNestedData(`app-${key}`, watchedAppData);
                if (data !== undefined) return webui.clone(data);
                return undefined;
            }
            if (typeof data !== "object") return data;
            return webui.clone(data);
        }
        /**
         * Get nested data from an object using a dot notation key.
         *
         * @param {string} key - The dot notation key to search for.
         * @param {object} data - The object to search within.
         * @returns {any}
         */
        getNestedData(key, data) {
            if (!data) return undefined;
            const read = (container, name) =>
                container[webui.toSnake(name, "-")] ?? container[name] ?? undefined;
            if (key.indexOf(".") === -1) return read(data, key);
            const segments = key.split(".");
            for (let index = 0; index < segments.length; ++index) {
                if (!data) return undefined;
                data = read(data, segments[index]);
            }
            return data;
        }
        /**
         * Return first argument that is not null or undefined.
         *
         * @param {any} args - The arguments to check.
         * @returns {any}
         */
        getDefined(...args) {
            for (let index = 0; index < args.length; ++index) {
                if (args[index] !== undefined && args[index] !== null) {
                    return args[index];
                }
            }
            return undefined;
        }
        /**
         * Transform a markdown template to HTML.
         *
         * Optionally apply data to the template.
         *
         * @param {string} template - The markdown to use.
         * @param {object} data - The data to apply to the template.
         * @returns {string}
         */
        getHtmlFromTemplate(template, data) {
            if (!template || typeof template.assignedElements !== "function")
                return "";
            const html = [];
            template.assignedElements().forEach((t) => {
                const v = t.innerHTML;
                if (v) {
                    html.push(v);
                }
            });
            return this.applyAppDataToContent(html.join("\n"), data);
        }
        /**
         * Get query data by key from the URL. Escaped characters are decoded, so a value of a%2Fb is returned as a/b.
         *
         * @param {string} key - The key to search for in the query string.
         * @returns {string}
         */
        getQueryData(key) {
            const data = location.search;
            if (!data || data[0] !== "?") return null;
            const dict = {};
            const decode = (text) => {
                try {
                    return decodeURIComponent(text);
                } catch {
                    return text;
                }
            };
            data.substring(1)
                .split("&")
                .forEach((kv) => {
                    const index = kv.indexOf("=");
                    if (index === -1) {
                        dict[decode(kv)] = undefined;
                    } else {
                        dict[decode(kv.substring(0, index))] = decode(kv.substring(index + 1));
                    }
                });
            if (!key) return dict;
            return dict[key];
        }
        /**
         * Get the value of a specific key from the response headers.
         *
         * @param {object} resp - The response object to search within.
         * @param {string} keys - The keys to search for in the response headers.
         * @returns {string}
         */
        getResponseHeader(resp, ...keys) {
            let message = undefined;
            keys.forEach((key) => {
                if (message) return;
                message = resp.headers.get(key);
            });
            return message;
        }
        /**
         * Get search data by key from the URL.
         *
         * @param {string} key - The key to search for in the query string.
         * @returns {object}
         */
        getSearchData(key) {
            return webui.getQueryData(key);
        }
        /**
         * Turn a string into a hashcode using a standard and repeatable algorithm.
         *
         * @param {string} text - The string to hash.
         * @returns {number}
         */
        hashCode(text) {
            if (typeof text === "undefined") return 0;
            if (typeof text !== "string") return -1;
            let hash = 0x811c9dc5;
            text = text || "";
            for (let i = 0; i < text.length; i++) {
                hash ^= text.charCodeAt(i);
                hash = Math.imul(hash, 0x01000193);
            }
            return hash | 0;
        }
        /**
         * Turn a string into a SHA256 Hash.
         *
         * @param {string} text - The string to hash.
         * @returns {number}
         */
        async hashSHA256(text) {
            if (
                typeof window.crypto === "undefined" ||
                typeof window.crypto.subtle === "undefined"
            ) {
                throw new Error(
                    "Web Cryptography API is not available in this environment.",
                );
            }
            const encoder = new TextEncoder();
            const data = encoder.encode(text);
            const hashBuffer = await crypto.subtle.digest("SHA-256", data);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            const hashHex = hashArray
                .map((b) => b.toString(16).padStart(2, "0"))
                .join("");
            return hashHex;
        }
        /**
         * Check if an element has a specific setter field.
         *
         * @param {Node} el - The element to check.
         * @param {string} field - The name of the field to check for.
         * @returns {boolean}
         */
        hasSetter(el, field) {
            if (!el || typeof field !== "string") return false;
            let proto = el;
            while (proto) {
                const descriptor = Object.getOwnPropertyDescriptor(
                    proto,
                    field,
                );
                if (descriptor && typeof descriptor.set === "function") {
                    return true;
                }
                proto = Object.getPrototypeOf(proto);
            }
            return false;
        }
        /**
         * Check if two values are equal.
         *
         * @param {any} a - The first value to compare.
         * @param {any} b - The second value to compare.
         * @returns {boolean}
         */
        isEqual(a, b) {
            if (a === b) return true;
            if (typeof a !== typeof b) return false;
            return JSON.stringify(a) === JSON.stringify(b);
        }
        /**
         * Check if the current domain is localhost, a name ending in .localhost, or an IP address, as a site in development is.
         *
         * @returns {boolean}
         */
        get isLocalhost() {
            return (
                domain === "localhost" ||
                domain.endsWith(".localhost") ||
                domain.startsWith("[") ||
                /^\d{1,3}(\.\d{1,3}){3}$/.test(domain)
            );
        }
        /**
         * Check if the text content of an element is overflowing its container.
         *
         * @param {Node} el - The element to check.
         * @returns {boolean}
         */
        isTextOverflowing(el) {
            // Cut off across, or down, as text clamped to a number of lines is.
            return el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
        }
        /**
         * Is true if the user is signed in (i.e. role bit matches 1 signalling they are a user).
         *
         * @returns {boolean}
         */
        get isSignedIn() {
            const t = this;
            const role = t.getDefined(t.getData("session-user-role"), 0);
            return (role & 1) !== 0;
        }
        /**
         * Is true if the visitor wants less movement, chosen for this site in webui-site-settings or for their whole device.
         *
         * @returns {boolean}
         */
        get reducedMotion() {
            return document.documentElement.hasAttribute("data-reduce-motion")
                || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        }
        /**
         * Turn animations and transitions down across the site, or back to the device's own setting, and remember it.
         *
         * @param {boolean} reduce - True to reduce movement on this site.
         * @param {boolean} save - False to apply it without remembering it.
         */
        setReduceMotion(reduce, save = true) {
            reduce = reduce === true;
            document.documentElement.toggleAttribute("data-reduce-motion", reduce);
            // Page styles don't reach inside components, so each one shares a sheet that is empty until this is on.
            calmSheet?.replaceSync(reduce ? calmStyles : "");
            if (save) this.setData("session-reduce-motion", reduce);
        }
        /**
         * Set the size of the site's text, as a percentage of its usual size, and remember it.
         *
         * @param {number} percent - From 100 (the usual size) to 200.
         * @param {boolean} save - False to apply it without remembering it.
         */
        setTextSize(percent, save = true) {
            percent = Math.min(200, Math.max(100, Number(percent) || 100));
            const root = document.documentElement;
            if (percent === 100) {
                root.style.removeProperty("--typography-size");
            } else {
                root.style.setProperty("--typography-size", `${percent * 0.16}px`);
            }
            if (save) this.setData("session-text-size", percent);
        }
        /**
         * Limit the number of characters in a string to the given limit.
         *
         * @param {string} text - The text to limit.
         * @param {number} limit - The maximum number of characters.
         * @returns {string}
         */
        limitChars(text, limit) {
            if (
                !text ||
                typeof limit !== "number" ||
                !text.length ||
                text.length <= limit ||
                !text.substring
            )
                return text;
            return text.substring(0, limit);
        }
        /**
         * Log messages to the console with various methods.
         *
         * @returns {object}
         */
        log = (() => {
            const log = (...args) => console.log(...args);
            log.assert = (...args) => console.assert(...args);
            log.info = (...args) => console.info(...args);
            log.dir = (...args) => console.dir(...args);
            log.trace = (...args) => console.trace(...args);
            log.error = (...args) => console.error(...args);
            log.warn = (...args) => console.warn(...args);
            log.time = (key) => console.time(key);
            log.timeEnd = (key) => console.timeEnd(key);
            return log;
        })();
        /**
         * Appends unit to input if input is just a number.
         *
         * This is used when applying styles from input that may inlude size postfix's such as %, em, etc.
         *
         * @param {string|number} input
         * @param {string} unit
         * @returns {string}
         */
        unitIfNumber(input, unit) {
            const num = parseFloat(input);
            if (num === input || `${num}` === input) {
                return `${num}${unit}`;
            }
            return input;
        }
        /**
         * Appends px to input if input is just a number.
         *
         * This is used when applying styles from input that may inlude size postfix's such as %, em, etc.
         *
         * @param {string|number} input
         * @returns {string}
         */
        pxIfNumber(input) {
            return this.unitIfNumber(input, "px");
        }
        /**
         * Appends ms to input if input is just a number.
         *
         * This is used when applying styles from input that may inlude size postfix's such as %, em, etc.
         *
         * @param {string|number} input
         * @returns {string}
         */
        msIfNumber(input) {
            return this.unitIfNumber(input, "ms");
        }
        /**
         * Navigate to the given relative url.
         *
         * @param {string} href
         * @returns {undefined}
         */
        navigateTo(href) {
            changePage(href);
        }
        /**
         * Update url hashcode with the given hash.
         *
         * @param {string} hash
         * @param {boolean} replace - Replace the current history entry instead of adding one.
         * @returns {undefined}
         */
        updateHash(hash, replace = false) {
            hash = typeof hash !== "string" ? "" : hash;
            hash = hash.trim();
            if (hash !== "" && hash[0] !== "#") {
                hash = `#${hash}`;
            }
            changePage(`${location.pathname}${location.search}${hash}`, replace);
            updatePageTitle();
        }
        /**
         * Remove wrapping <p> tags from HTML content.
         *
         * @param {string} html - The HTML content to modify.
         * @param {string} tagPattern - The pattern to match the tags.
         * @returns {string}
         */
        removeWrappingPTags(html, tagPattern) {
            while (html.match(`<p><(${tagPattern})[\> ]{1}`)) {
                const orig = html;
                html = html.replace(
                    new RegExp(
                        `\<p\>(\<(${tagPattern}).+?\<\/\\2\>)\<\/p\>`,
                        "g",
                    ),
                    "$1",
                );
                if (html === orig) {
                    break;
                }
            }
            return html;
        }
        /**
         * Close the shared drawer.
         *
         * @returns {undefined}
         */
        async closeSharedDrawer() {
            const el = document.querySelector("webui-drawer.shared");
            if (!el) return;
            if (el.classList.contains("open")) {
                el.classList.remove("open");
                await webui.wait(400);
            }
        }
        /**
         * Open the shared drawer.
         *
         * @param {function|string} header
         * @param {function|string} content
         * @returns {Promise}
         */
        async openSharedDrawer(header, content) {
            if (content === undefined) {
                content = header;
                header = undefined;
            }
            if (typeof header === "function") {
                if (header.constructor == AsyncFunction) {
                    header = await header();
                } else {
                    header = header();
                }
            }
            if (typeof header === "string") {
                const container = webui.create("header");
                container.style.padding = "var(--padding)";
                container.setAttribute("slot", "header");
                container.innerHTML = header;
                header = container;
            } else {
                const hc = header;
                header = webui.create("header");
                header.style.padding = "var(--padding)";
                header.setAttribute("slot", "header");
                if (hc) {
                    header.appendChild(hc);
                }
            }
            if (typeof content === "function") {
                if (content.constructor == AsyncFunction) {
                    content = await content();
                } else {
                    content = content();
                }
            }
            if (typeof content === "string") {
                const container = webui.create("section");
                container.style.padding = "var(--padding)";
                container.style.display = "flex";
                container.style.flexDirection = "column";
                container.style.flexGrow = "1";
                container.style.overflow = "auto";
                container.style.gap = "var(--padding)";
                container.innerHTML = content;
                content = container;
            }
            const el = document.querySelector("webui-drawer.shared");
            if (!el) {
                webui.dialog({
                    title: header,
                    content: content,
                    confirm: "Close",
                });
                return content;
            }
            if (el.classList.contains("open")) {
                el.classList.remove("open");
                await webui.wait(400);
            }
            el.innerHTML = "";
            el.appendChild(header);
            el.appendChild(content);
            await webui.wait(100);
            el.classList.add("open");
            return content;
        }
        /**
         * Parse Web UI specific markdown content.
         *
         * @param {string} md
         * @param {boolean} preTrim
         * @param {boolean} noParagraph
         * @returns {string}
         */
        parseWebuiMarkdown(md, preTrim, noParagraph) {
            return this.parseMarkdown(md, preTrim, noParagraph);
        }
        /**
         * Parse Web UI specific markdown content.
         *
         * @param {string} md
         * @param {boolean} preTrim
         * @param {boolean} noParagraph
         * @returns {string}
         */
        parseMarkdown(md, preTrim, noParagraph) {
            const t = this;
            if (typeof md !== "string") return md;
            if (preTrim) {
                md = t.trimLinePreWhitespce(md);
            }
            return t.markdown.parse(md, noParagraph) || "";
        }
        /**
         * Remove an elements parent if it is a <p> tag.
         *
         * @param {Node} el - The element to check for parent <p> tag.
         * @returns {Node}
         */
        removeFromParentPTag(el) {
            if (el.parentNode && el.parentNode.nodeName === "P") {
                const p = el.parentNode;
                if (p.parentNode) {
                    p.parentNode.insertBefore(el, p);
                    if (p.innerHTML.trim() === "") {
                        p.remove();
                    }
                }
            }
            return el;
        }
        /**
         * Remove all children from a node.
         *
         * @param {Node} el - The node to remove children from.
         * @param {function} condition - Optional condition to filter which children to remove.
         * @returns {array} removed children
         */
        removeChildren(el, condition) {
            const tr = [];
            el.childNodes.forEach((ch) => {
                if (typeof condition === "function") {
                    if (condition(ch)) {
                        tr.push(ch);
                    }
                } else {
                    tr.push(ch);
                }
            });
            tr.forEach((ch) => {
                ch.remove();
            });
            return tr;
        }
        /**
         * Remove all classes from an element that start with a specific prefix.
         *
         * @param {Node} el - The element to remove classes from.
         * @param {string} prefix - The class prefix to match for classes to remove.
         * @returns {undefined}
         */
        removeClass(el, prefix) {
            const r = [];
            el.classList.forEach((c) => {
                if (c.startsWith(prefix)) {
                    r.push(c);
                }
            });
            r.forEach((c) => el.classList.remove(c));
        }
        /**
         * Remove all children and nested children from a node that match the given selector.
         *
         * @param {string} parent - The parent element to remove children from.
         * @param {string} selector - The selector to match children elements.
         * @param {string} action - Optional action to perform on each matched element prior to removal.
         * @returns {undefined}
         */
        removeElements(parent, selector, action) {
            const tr = [];
            parent.querySelectorAll(selector).forEach((n) => {
                tr.push(n);
                if (typeof action === "function") {
                    action(n);
                }
            });
            tr.forEach((n) => {
                n.remove();
            });
        }
        /**
         * Repeat a string for a given length.
         *
         * @param {string} digit - The string to repeat.
         * @param {number} length - The number of times to repeat the string.
         * @returns {string}
         */
        repeat(digit, length) {
            if (!length) return "";
            const digits = [];
            let index = 0;
            while (index++ < length) {
                digits.push(digit);
            }
            return digits.join("");
        }
        /**
         * Replace app specific placeholders in a string with values from a data object.
         *
         * Placeholders are denoted by curly braces and keys in all-caps snake case, e.g. {APP_PLACEHOLDER}.
         *
         * @param {string} text - The string containing placeholders.
         * @param {object} data - The data object containing values to replace placeholders.
         * @returns {string}
         */
        replaceAppData(text, data) {
            if (typeof text !== "string") return text;
            if (data) {
                text = this.replaceData(text, data);
            }
            if (!text.includes("{")) return text;
            const tokens = getDataTokens();
            // Multiple passes so values can themselves contain placeholders, bounded to stop self references.
            for (let pass = 0; pass < 5; ++pass) {
                let replaced = false;
                text = text.replace(/\{([^{}\s]+)\}/g, (match, token) => {
                    const key = tokens.get(token);
                    if (key === undefined) return match;
                    replaced = true;
                    const val = webui.getData(key);
                    return val === undefined || val === null ? "" : `${val}`;
                });
                if (!replaced) break;
            }
            return text;
        }
        /**
         * Replace template specific placeholders in a string with values from a data object.
         *
         * Placeholders are denoted by curly braces and keys in all-caps snake case, e.g. {TEMPLATE_KEY_NAME}.
         *
         * @param {string} text - The string containing placeholders.
         * @param {object} data - The data object containing values to replace placeholders.
         * @returns {string}
         */
        replaceData(text, data) {
            if (!text.includes("{")) return text;
            if (text.indexOf("{TEMPLATE_ROWDATA}") !== -1) {
                const rowData = webui.escapeForHTML(JSON.stringify(data));
                let limit = 0;
                while (
                    text.indexOf("{TEMPLATE_ROWDATA}") !== -1 &&
                    limit++ < 5
                ) {
                    text = text.replaceAll("{TEMPLATE_ROWDATA}", () => rowData);
                }
            }
            Object.keys(data).forEach((key) => {
                const keyName = `${key.replace(/-/g, "_").toUpperCase()}`;
                const rkey = `{${keyName}}`;
                const tkey = `{TEMPLATE_${key.replace(/-/g, "_").toUpperCase()}}`;
                let val = data[key];
                if (val === undefined || val === null) {
                    val = "";
                }
                // A replacer function keeps $ sequences in values literal.
                const replacer = typeof val === "function" ? val : () => val;
                let limit = 0;
                while (text.indexOf(rkey) !== -1 && limit < 5) {
                    ++limit;
                    text = text.replaceAll(rkey, replacer);
                }
                limit = 0;
                while (text.indexOf(tkey) !== -1 && limit < 5) {
                    ++limit;
                    text = text.replaceAll(tkey, replacer);
                }
            });
            return text;
        }
        /**
         * Resolve a function from a string.
         *
         * @param {string} value - The string containing the function reference.
         * @param {object} context - The context in which to resolve the function.
         * @returns {function}
         */
        resolveFunctionFromString(value, context = window) {
            const t = this;
            const parts = value.split(".");
            if (parts.length === 0) return undefined;
            if (parts[0] === "webui") {
                context = t;
                parts.shift();
            }
            const func = parts.reduce((acc, part) => {
                if (acc && typeof acc === "object" && part in acc) {
                    return acc[part];
                }
                return undefined;
            }, context);
            if (typeof func === "function") {
                return func;
            }
            return null;
        }
        /**
         * Sanitize HTML/Markdown to assure script execution is not included.
         *
         * @param {string} dirty - The string to sanitize.
         * @returns {string}
         */
        sanitize(dirty) {
            if (typeof dirty !== "string") return "";
            const body = parseHtmlBody(dirty);
            const blockedTags = [
                "script",
                "iframe",
                "object",
                "embed",
                "base",
                "head",
                "link",
                "meta",
                "applet",
                "frame",
                "frameset",
                "style",
                "animate",
                "set",
                // Their content is text in one parser and markup in another, which hides markup from this check.
                "noscript",
                "noembed",
                "noframes",
                "xmp",
                "plaintext",
            ];
            const urlAttributes = ["href", "xlink:href", "src", "action", "formaction", "data"];
            const isUnsafeUrl = (url) =>
                url.startsWith("javascript:") ||
                url.startsWith("vbscript:") ||
                url.startsWith("data:text/") ||
                url.startsWith("data:application/") ||
                url.startsWith("data:image/svg");
            // A form's fields hide its own properties, such as <input name="attributes">, so nothing is read or
            // called through the element itself.
            const clean = (node) => {
                const childNodes = Array.from(nodeChildren.call(node));
                childNodes.forEach((child) => {
                    if (!(child instanceof Element)) {
                        if (child.nodeType === 8) child.remove();
                        return;
                    }
                    const tagName = elementTag.call(child).toLowerCase();
                    if (blockedTags.includes(tagName)) {
                        Element.prototype.remove.call(child);
                        return;
                    }
                    const attrs = Array.from(elementAttributes.call(child));
                    attrs.forEach((attr) => {
                        const name = attr.name.toLowerCase();
                        const value = attr.value.trim().toLowerCase();
                        if (name.startsWith("on")) {
                            Element.prototype.removeAttributeNode.call(child, attr);
                            return;
                        }
                        if (urlAttributes.includes(name)) {
                            const checkVal = value.replace(
                                /[\s\x00-\x1f]+/g,
                                "",
                            );
                            if (isUnsafeUrl(checkVal)) {
                                Element.prototype.removeAttributeNode.call(child, attr);
                            }
                        }
                    });
                    if (child instanceof HTMLTemplateElement) {
                        clean(child.content);
                    }
                    clean(child);
                });
            };
            clean(body);
            return body.innerHTML;
        }
        /**
         * Sanitize text typed into an input.
         *
         * Unlike sanitize, which returns serialized HTML, plain text is returned untouched so characters like & and < are not escaped. Text is only altered when it contains markup that sanitize would remove.
         *
         * @param {string} text - The text to sanitize.
         * @returns {string}
         */
        sanitizeInput(text) {
            if (typeof text !== "string" || !/<[a-z!/?]/i.test(text)) return text;
            const clean = this.sanitize(text);
            return clean === parseHtmlBody(text).innerHTML ? text : clean;
        }
        /**
         * Set the main application node.
         *
         * @param {Node} app - The main application node.
         * @returns {undefined}
         */
        setApp(app) {
            appSettings.app = app;
        }
        /**
         * Set global data that elements can subscribe to and JavaScript can access using webui.getData(key).
         *
         * @param {string} key - The key for the global data.
         * @param {any} value - The value for the global data.
         * @returns {undefined}
         */
        setData(key, value) {
            if (!key) return;
            key = key.split(":")[0];
            const sections = key.split(".");
            if (sections.some((section) => UNSAFE_DATA_KEYS.has(section))) {
                webui.log.warn(`Ignoring unsafe data key ${key}`);
                return;
            }
            const baseKey = webui.toSnake(sections[0], "-");
            if (appDataLimit.indexOf(baseKey) !== -1) {
                if (appDataOnce.indexOf(baseKey) !== -1) {
                    webui.log.warn(
                        `${key} is a reserved key and cannot be set again after initialization`,
                    );
                    return;
                }
                appDataOnce.push(baseKey);
            }
            const isSessionKey = baseKey.startsWith("session-");
            const dataContainer = isSessionKey ? watchedSessionData : watchedAppData;
            if (sections.length === 1) {
                key = webui.toSnake(key, "-");
                if (isSameData(dataContainer[key], value)) {
                    return;
                }
                if (value === null || value === undefined) {
                    delete dataContainer[key];
                } else {
                    dataContainer[key] = webui.clone(value);
                }
            } else {
                let skey = sections.shift();
                skey = webui.toSnake(skey, "-");
                if (!dataContainer[skey] || typeof dataContainer[skey] !== "object") {
                    dataContainer[skey] = {};
                }
                let segment = dataContainer[skey];
                while (sections.length > 1) {
                    skey = sections.shift();
                    skey = webui.toSnake(skey, "-");
                    if (!segment[skey] || typeof segment[skey] !== "object") {
                        segment[skey] = {};
                    }
                    segment = segment[skey];
                }
                skey = sections.shift();
                if (isSameData(segment[skey], value)) {
                    return;
                }
                if (value === null || value === undefined) {
                    delete segment[skey];
                } else {
                    segment[skey] = webui.clone(value);
                }
                // Nested writes bypass the proxy, so report the change for watchers and session persistence.
                const notify = isSessionKey ? notifySessionDataChanged : notifyAppDataChanged;
                notify({ type: "update", property: baseKey, timestamp: new Date() });
            }
            subsByBaseKey.get(baseKey)?.forEach((skey) => {
                map.subs[skey]?.forEach((node) => {
                    setDataToEl(node, skey);
                });
            });
            if (baseKey === "page-title" || baseKey === "page-subtitle") {
                updatePageTitle();
            }
        }
        /**
         * Set global or session data only if it does not already exist.
         *
         * @param {string|object} key - The data key, or an object of key:value pairs.
         * @param {any} [value] - The value to set if passing a single key.
         * @returns {undefined}
         * @example
         * webui.setDefault('theme-mode', 'dark');
         * webui.setDefault({ 'theme-mode': 'dark', 'sidebar-open': true });
         */
        setDefault(key, value) {
            const t = this;
            if (!key) return;
            if (typeof key === "object" && key !== null) {
                Object.keys(key).forEach((k) => {
                    t.setDefault(k, key[k]);
                });
                return;
            }
            const existing = t.getData(key);
            if (existing === undefined || existing === null) {
                t.setData(key, value);
            }
        }
        /**
         * Query selector first element matching the selector, including those in shadow DOMs.
         *
         * @param {string} selector - The CSS selector to match element.
         * @param {Node} rootNode - The root node to start the search from.
         * @returns {Node}
         */
        querySelector(selector, rootNode = document) {
            return (
                rootNode?.querySelector?.(selector) ??
                this.querySelectorAll(selector, rootNode)[0]
            );
        }
        /**
         * Query selector all elements matching the selector, including those in shadow DOMs.
         *
         * @param {string} selector - The CSS selector to match elements.
         * @param {Node} rootNode - The root node to start the search from.
         * @returns {array}
         */
        querySelectorAll(selector, rootNode = document) {
            const results = [];
            if (!rootNode || typeof rootNode.querySelectorAll !== "function") {
                return [];
            }
            rootNode.querySelectorAll(selector).forEach((element) => {
                results.push(element);
            });
            rootNode.querySelectorAll("[has-shadow]").forEach((element) => {
                if (element.shadowRoot) {
                    const nestedResults = webui.querySelectorAll(
                        selector,
                        element.shadowRoot,
                    );
                    results.push(...nestedResults);
                }
            });
            if (rootNode.shadowRoot) {
                const nestedResults = webui.querySelectorAll(
                    selector,
                    rootNode.shadowRoot,
                );
                results.push(...nestedResults);
            }
            return results;
        }
        /**
         * Populate missing key:value pairs in data with defaults found in defaultData.
         *
         * @param {object} data - The data object to populate.
         * @param {object} defaultData - The default data object to use for populating missing values.
         * @returns {object}
         */
        setDefaultData(data, defaultData) {
            if (!data || !defaultData) return data;
            defaultData = JSON.parse(JSON.stringify(defaultData));
            Object.keys(defaultData).forEach((key) => {
                if ([undefined, null].indexOf(data[key]) !== -1) {
                    data[key] = defaultData[key];
                }
            });
            return data;
        }
        /**
         * Set flag property (true|false) on node.
         *
         * @param {Node} el - The target node.
         * @param {string} property - The property to set.
         * @param {any} value - The value to set the property to.
         * @returns {undefined}
         */
        setFlag(el, property, value) {
            if (
                [
                    undefined,
                    null,
                    0,
                    false,
                    "false",
                    "null",
                    "undefined",
                    "0",
                ].indexOf(value) !== -1
            ) {
                el[property] = false;
                return false;
            } else {
                el[property] = true;
                return true;
            }
        }
        /**
         * Set an attribute, or remove it when the value is null or undefined, such as when the attribute it copies was removed.
         *
         * @param {Element} el - The target element.
         * @param {string} name - The attribute name.
         * @param {any} value - The value, or null or undefined to remove the attribute.
         * @returns {undefined}
         */
        setOrRemoveAttribute(el, name, value) {
            if (!el) return;
            if (value === null || value === undefined) el.removeAttribute(name);
            else el.setAttribute(name, value);
        }
        /**
         * Set property on node.
         *
         * @param {Node} el - The target node.
         * @param {string} property - The property to set.
         * @param {any} value - The value to set the property to.
         * @returns {undefined}
         */
        setProperty(el, property, value) {
            if (
                property !== "value" &&
                (value === null || value === undefined)
            ) {
                // A component's own props are defined on it and can't be deleted, so their setter is given the empty value to clear itself.
                const own = Object.getOwnPropertyDescriptor(el, property);
                if (own && !own.configurable) {
                    if (own.set || own.writable) el[property] = value;
                } else {
                    delete el[property];
                }
            } else {
                el[property] = value;
            }
            switch (property) {
                case "elevation":
                    webui.removeClass(el, "elevation-");
                    if (value > 0) {
                        el.classList.add(`elevation-${value}`);
                    } else if (value < 0) {
                        el.classList.add(`elevation-n${value * -1}`);
                    }
                    break;
            }
        }
        /**
         * Set the theme color for an element.
         *
         * @param {Node} el - The target element.
         * @param {string} value - primary | secondary | etc, or empty to clear the theme
         * @returns {undefined}
         */
        setTheme(el, value) {
            // A removed theme arrives as null, which clears the colors rather than naming a color "null".
            if (!value) {
                el.style.removeProperty("--theme-color");
                el.style.removeProperty("--theme-color-offset");
                return;
            }
            el.style.setProperty("--theme-color", `var(--color-${value})`);
            el.style.setProperty(
                "--theme-color-offset",
                `var(--color-${value}-offset)`,
            );
        }
        /**
         * Check if the target node matches the given check function or string.
         *
         * @param {Node} parent - The parent node.
         * @param {Node} target - The target node.
         * @param {function|string} check - The check function or string.
         * @param {function} onSuccess - The callback function to call on success.
         * @returns {boolean}
         */
        targetMatchesCheck(parent, target, check, onSuccess) {
            while (true) {
                if (!target) return false;
                if (parent === target) return false;
                switch (typeof check) {
                    case "function":
                        if (check(target)) {
                            if (typeof onSuccess === "function") {
                                onSuccess(target);
                            }
                            return true;
                        }
                        break;
                    case "string":
                        if (target.nodeName === check) {
                            if (typeof onSuccess === "function") {
                                onSuccess(target);
                            }
                            return true;
                        }
                        break;
                    default:
                        return false;
                }
                target = target.parentNode || target.host;
            }
        }
        /**
         * Convert to snake case syntax.
         *
         * e.g. this_is_snake_case
         *
         * @param {string} key - The string to convert.
         * @param {string} delim - Delimiter to use between words.
         * @returns {string}
         */
        toSnake(key, delim = "_") {
            let cache = snakeCaches.get(delim);
            if (!cache) {
                cache = new Map();
                snakeCaches.set(delim, cache);
            }
            return cachedConvert(cache, key, (k) =>
                k
                    .trim()
                    .replace(
                        /[A-Z]{1}/g,
                        (letter) => `${delim}${letter.toLowerCase()}`,
                    )
                    .replace(/[-_ ]+/g, (_) => delim),
            );
        }
        /**
         * Convert text to camel case syntax.
         *
         * e.g. thisIsCamelCase
         *
         * @param {string} key - The string to convert.
         * @returns {string}
         */
        toCamel(key) {
            return cachedConvert(camelCache, key, (k) =>
                capitalizeSeparated(k).replace(/^[A-Z]{1}/, (a) => a.toLowerCase()),
            );
        }
        /**
         * Convert text to pascel case syntax.
         *
         * e.g. ThisIsPascelCase
         *
         * @param {string} key
         * @returns {string}
         */
        toPascel(key) {
            return cachedConvert(pascelCache, key, (k) =>
                capitalizeSeparated(k).replace(/^[a-z]{1}/, (a) => a.toUpperCase()),
            );
        }
        /**
         * Transfer all children from one node to another.
         *
         * @param {Node} from - The source node.
         * @param {Node} to - The target node.
         * @returns {undefined}
         */
        transferChildren(from, to) {
            const nodes = [];
            from.childNodes.forEach((ch) => {
                nodes.push(ch);
            });
            nodes.forEach((ch) => {
                to.appendChild(ch);
            });
        }
        /**
         * Trim leading whitespace from each line in a block of HTML to shift tabbing.
         *
         * @param {string} html - The HTML content to process.
         * @param {number} tabLength - The number of spaces per tab.
         * @returns {string}
         */
        trimLinePreTabs(html, tabLength = 4) {
            const lines = [],
                ls = 0;
            const tabRepl = webui.repeat(" ", tabLength);
            const startLines = html.replace(/\t/g, tabRepl).split("\n");
            let tabLen = 999;
            let index = 0;
            for (const line of startLines) {
                if (index++ == 0 || line.trim() === "") continue;
                const m = line.match(/^([ ]*)/)[0].length;
                if (m === 0) return html;
                if (m < tabLen) {
                    tabLen = m;
                }
            }
            if (tabLen === 999) {
                tabLen = 0;
            }
            if (tabLen === 0) return html;
            const rgx = new RegExp(`^[ ]{1,${tabLen}}`);
            for (const line of startLines) {
                lines.push(line.replace(rgx, ""));
            }
            return lines.join("\n");
        }
        /**
         * Trim all leading whitespace from each line in a block of HTML.
         *
         * @param {string} html - The HTML content to process.
         * @returns {string}
         */
        trimLinePreWhitespce(html) {
            const lines = [];
            html.split("\n").forEach((l) => {
                lines.push(l.trim());
            });
            return lines.join("\n");
        }
        /**
         * Try-catch wrapper for async functions.
         *
         * @param {function} handler - The async function to execute.
         * @param {function} onError - The callback function to call on error.
         * @param {function} onFinally - The callback function to call on finally.
         * @returns {Promise} Response from handler
         */
        async try(handler, onError, onFinally) {
            if (typeof handler !== "function") {
                console.error(
                    "Invalid handler for webui.try - expecting function",
                    handler,
                    onError,
                );
                return;
            }
            try {
                return await handler();
            } catch (ex) {
                if (typeof onError === "function") {
                    onError(ex);
                }
            } finally {
                if (typeof onFinally === "function") {
                    onFinally();
                }
            }
        }
        /**
         * Solo process handler to ensure only one instance runs at a time.
         *
         * @param {function} handler - The function to execute.
         * @param {function} onError - The callback function to call on error.
         * @returns {Promise} Response from handler
         */
        async trySoloProcess(handler, onError) {
            if (typeof handler !== "function") {
                console.error(
                    "Invalid handler for webui.trySoloProcess - expecting function",
                    handler,
                    onError,
                );
                return;
            }
            if (isProcessing) return;
            isProcessing = true;
            try {
                return await handler();
            } catch (ex) {
                if (typeof onError === "function") {
                    onError(ex);
                }
            } finally {
                isProcessing = false;
            }
        }
        /**
         * Get a Solo process handler that can be called by an event to run handler while ensuring only one solo process instance runs at a time.
         *
         * @param {function} handler - The function to execute.
         * @param {function} onError - The callback function to call on error.
         * @returns {Promise} Response from handler
         */
        eventSoloProcess(handler, onError) {
            if (typeof handler !== "function") {
                console.error(
                    "Invalid handler for webui.eventSoloProcess - expecting function",
                    handler,
                    onError,
                );
                return;
            }
            return async () => {
                if (isProcessing) return;
                isProcessing = true;
                try {
                    return await handler();
                } catch (ex) {
                    if (typeof onError === "function") {
                        onError(ex);
                    }
                } finally {
                    isProcessing = false;
                }
            };
        }
        /**
         * Method to load user roles based on the app configuration.
         *
         * Does nothing on localhost, where the API has no sign-in to answer with, so the current roles are kept.
         *
         * @returns {Promise}
         */
        async loadRoles() {
            const t = this;
            // The API answers localhost as a guest, which would end a sign-in simulated by webui-myfi-info. Automated tests
            // run on localhost too, and answer for the API, so they still ask it.
            if (t.isLocalhost && !isAutomated()) return;
            if (t.appConfig && t.appConfig.rolesApi) {
                if (pendingSigninCode) {
                    const code = pendingSigninCode;
                    pendingSigninCode = null;
                    const signin = await t.fetchApi("user/signin/code", { code: code });
                    if (signin.status !== 200) {
                        const message = await signin.text();
                        t.alert(t.escapeHtml(message || "Sign-in failed. Please sign in again."), "warning");
                    }
                }
                const resp = await t.fetchApi(t.appConfig.rolesApi, null, "get");
                if (resp.status === 200) {
                    const cookieAge =
                        parseInt(resp.headers.get("X-Cookie-Age") || "") || 30;
                    if (cookieAge > 0) {
                        t.setData("session-autosignout", cookieAge);
                    }
                    const r = parseInt(await resp.text());
                    if (r >= -1) {
                        t.setData("session-user-role", r);
                    } else {
                        t.setData("session-user-role", 0);
                    }
                }
            } else {
                console.warn("Cannot load roles, missing configuration.");
            }
        }
        /**
         * Check if user is assigned the given role.
         *
         * See webui.roles for available roles.
         *
         * @param {number} role
         * @returns {boolean} true if user has role assigned, false if not
         */
        hasRole(role) {
            return (this.userRoles & role) === role;
        }
        /**
         * Get mapping of available user roles.
         *
         * @returns {object} Mapping of available user roles
         */
        get roles() {
            return roles;
        }
        /**
         * Get roles assigned to current user.
         *
         * Roles are represented in an integer usign bitwise checks. (e.g. 0=Guest, 1=User, 2=..., 4=..., 8=..., etc.)
         *
         * @returns {number} i32 Integer representing current roles of user.
         */
        get userRoles() {
            return this.getData("session-user-role");
        }
        /**
         * Create a new random UUID.
         *
         * Attempts to use crypto.randomUUID(), falls back to inline method if fails.
         *
         * @returns {string} string representing a new UUID unique identifier.
         */
        uuid() {
            try {
                return crypto.randomUUID();
            } catch (ex) {
                return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
                    /[xy]/g,
                    function (c) {
                        const r = (Math.random() * 16) | 0,
                            v = c == "x" ? r : (r & 0x3) | 0x8;
                        return v.toString(16);
                    },
                );
            }
        }
        /**
         * Create a proxy to watch for changes on a data object and call handler on changes.
         *
         * @param {object} data - The data object to watch.
         * @param {function} handler - The function to call on changes.
         * @returns {string} The proxy instance.
         */
        watchData(data, handler) {
            return new Proxy(data, getHandler(handler));
        }
        /**
         * Pass a function to be called on app data changes.
         *
         * @param {function} handler - The function to call on app data changes.
         * @returns {undefined}
         */
        watchAppDataChanges(handler) {
            notifyForAppDataChanges.push(handler);
        }
        /**
         * Pass a function to be called on session data changes.
         *
         * @param {function} handler - The function to call on session data changes.
         * @returns {undefined}
         */
        watchSessionDataChanges(handler) {
            notifyForSessionDataChanges.push(handler);
        }
        /**
         * Remove a function from being called on app data changes.
         *
         * @param {function} handler - The function to remove.
         * @returns {undefined}
         */
        unwatchAppDataChanges(handler) {
            const index = notifyForAppDataChanges.indexOf(handler);
            if (index === -1) return;
            notifyForAppDataChanges.splice(index, 1);
        }
        /**
         * Remove a function from being called on session data changes.
         *
         * @param {function} handler - The function to remove.
         * @returns {undefined}
         */
        unwatchSessionDataChanges(handler) {
            const index = notifyForSessionDataChanges.indexOf(handler);
            if (index === -1) return;
            notifyForSessionDataChanges.splice(index, 1);
        }
        /**
         * Check to see if a URL is valid.
         *
         * Optionally check for specific protocols.
         *
         * @param {string} url - Url to check if is a valid URL.
         * @param {array} protocols - Protocols to check for - default ['http:','https:']
         * @returns {bool}
         */
        validateUrl(url, protocols = ["http:", "https:"]) {
            try {
                url = new URL(url);
            } catch (_) {
                return false;
            }
            if (!protocols || !protocols.indexOf) return true;
            return protocols.indexOf(url.protocol) !== -1;
        }
        /**
         * Awaitable method to wait for a given time in milliseconds before continuing process.
         *
         * Note: When passing a method, wait will resolve no later than 10 seconds. This is done to avoid waits that go on forever because of batch logic.
         *
         * @param {number|function} milliseconds - milliseconds to wait | Method that returns true|false and flags when the wait can resolve.
         * @returns {Promise}
         */
        async wait(milliseconds) {
            if (typeof milliseconds === "function") {
                // A check that throws rejects the wait, rather than leaving it waiting forever.
                let limit = 0;
                let result = milliseconds(++limit);
                while (!result && limit < 100) {
                    await webui.wait(100);
                    result = milliseconds(++limit);
                }
                return limit;
            }
            return new Promise((resolve) => setTimeout(resolve, milliseconds));
        }
    }
    const webui = new WebUI();
    webui
        .fetchWithCache(`${cdnRoot}roles.json`, true)
        .then((r) => {
            Object.assign(roles, r);
            Object.freeze(roles);
        })
        .catch((ex) => {
            webui.log.warn("Failed to load roles: %o", ex);
        });
    //storage_accepted
    function getNodeKey(node) {
        const segments = [];
        segments.push(node.nodeName.toLowerCase());
        if (node.classList.length) {
            segments.push(node.classList[0]);
        }
        // Keep this stable across page loads: drawers assign themselves a random id, so id cannot be part of the key.
        return segments.join("_");
    }
    function saveState(node) {
        const key = getNodeKey(node);
        const state = {};
        node.dataset.state.split("|").forEach((attr) => {
            // A component can say what to save in place of what the attribute holds now, such as a drawer undocked
            // only while the window is narrow, which is saved docked. null saves nothing.
            const own = typeof node.stateValue === "function" ? node.stateValue(attr) : undefined;
            const val = own !== undefined ? own : node.attributes[attr]?.value;
            if (val && val !== "undefined") {
                state[attr] = val;
            }
        });
        storage.setItem(key, JSON.stringify(state));
    }
    function loadState(node) {
        const key = getNodeKey(node);
        const item = storage.getItem(key);
        if (!item) return;
        let state;
        try {
            state = JSON.parse(item);
        } catch {
            return;
        }
        node.dataset.state.split("|").forEach((attr) => {
            if (state[attr]) {
                node.setAttribute(attr, state[attr]);
            } else {
                node.removeAttribute(attr);
            }
        });
    }
    function checkNodes(nodes) {
        if (nodes.length === 0) return;
        nodes.forEach((node) => {
            checkAddedNode(node);
        });
    }
    function applyDataHide() {
        map.hides.forEach((el) => {
            if (!el.isConnected) return;
            const sel = el.dataset.hide;
            if (!sel) return;
            let found;
            try {
                found = document.querySelector(sel);
            } catch (ex) {
                // Dropped after one message, so it never stops the others from being checked.
                map.hides.delete(el);
                webui.log.warn(`Invalid data-hide selector ${sel}`, ex);
                return;
            }
            el.style.display = found ? "" : "none";
        });
    }
    let dataHideQueued = false;
    function scheduleDataHide() {
        if (dataHideQueued || map.hides.size === 0) return;
        dataHideQueued = true;
        requestAnimationFrame(() => {
            dataHideQueued = false;
            applyDataHide();
        });
    }
    // Data signalling/transfers
    function handleDataClick(el) {
        el.dataset.click.split("|").forEach((clickKey) => {
            const key = clickKey.split(":")[0].trim();
            map.subs[key]?.forEach((sub) => {
                if (sub === el) return;
                const subAttr = [sub.getAttribute("data-subscribe"), sub.getAttribute("data-bind")]
                    .filter(Boolean)
                    .join("|");
                const subscriptions = subAttr
                    .split("|")
                    .map((s) => s.split(":").map((part) => part.trim()).join(":"));
                if (subscriptions.includes(`${key}:click`)) {
                    sub.click();
                }
            });
        });
    }
    /**
     * Whether an event that started at origin is the bound element's own. A component with a shadow root owns events from
     * itself and its shadow root, but not from the page content placed in it, such as a field inside a tab, which has its
     * own binding or none. An element without a shadow root owns every event inside it, as a label wrapping a field does.
     */
    function ownsEvent(el, origin) {
        if (!el.shadowRoot || !origin) return true;
        let node = origin;
        while (node) {
            if (node === el) return true;
            node = node.getRootNode?.().host;
        }
        return false;
    }
    /**
     * Reads the value for a "key:name" binding. For a setter, such as data-bind="tab:setTab", that is its getter (getTab)
     * or property (tab), since calling a setter with nothing would change the element. found is false when there is none.
     */
    function readBoundValue(el, name) {
        const setter = /^set([A-Z].*)$/.exec(name);
        if (setter) {
            const getter = el[`get${setter[1]}`];
            if (typeof getter === "function") {
                return { found: true, value: getter.call(el) };
            }
            const prop = setter[1][0].toLowerCase() + setter[1].slice(1);
            if (prop in el && typeof el[prop] !== "function") {
                return { found: true, value: el[prop] };
            }
            return { found: false };
        }
        if (typeof el[name] === "function") {
            return { found: true, value: el[name]() };
        }
        return { found: true, value: webui.getDefined(el[name], el.dataset[name]) };
    }
    async function handleDataTrigger(ev) {
        // May be called with an element, whose target property is the link target rather than an event target.
        let el = ev instanceof Event ? ev.srcElement || ev.target : ev;
        if (ev.composedPath) {
            const path = ev.composedPath();
            el = path.find(
                (node) =>
                    node.dataset && (node.dataset.trigger || node.dataset.bind),
            );
            // An event from content placed in a bound component goes no further, so it never reaches a binding around it.
            if (el && !ownsEvent(el, path[0])) return;
        }
        if (!el?.dataset || !(el.dataset.trigger || el.dataset.bind)) return;
        let tick = 0;
        if (
            el.nodeName.startsWith("APP-") ||
            el.nodeName.startsWith("WEBUI-")
        ) {
            while (el._isConnected === undefined && ++tick < 100) {
                await webui.wait(10);
            }
            // A component that was connected and has since been moved out of the page, as webui-content does with
            // content out of view, is still ready, and its data still belongs to the page.
            if (!el._isConnected && !el._connectedInit) {
                webui.log.warn(
                    "Unexpected: Element is not connected",
                    tick,
                    el,
                );
                return;
            }
        }
        const key = [el.dataset.trigger, el.dataset.bind]
            .filter(Boolean)
            .join("|");
        if (!key) return;
        key.split("|").forEach((part) => {
            part = part.trim();
            if (!part) return;
            if (part.includes(":")) {
                const [name, member] = part.split(":").map((p) => p.trim());
                // A click binding clicks this element when the data changes, so it has no value to read back.
                if (member === "click") return;
                const read = readBoundValue(el, member);
                if (read.found && webui.getData(name) !== read.value) {
                    webui.setData(name, read.value);
                }
            } else {
                const key = part;
                const oldData = webui.getData(key);
                // An element with no value, such as tabs bound for their tab list, has nothing to write.
                if (
                    typeof el.getValue !== "function" &&
                    !("value" in el) &&
                    el.dataset.value === undefined
                ) {
                    return;
                }
                // A native button's value is empty unless set, which must not hide its data-value.
                const elValue =
                    el.localName === "button" && el.value === ""
                        ? undefined
                        : el.value;
                const value = webui.getDefined(
                    typeof el.getValue === "function"
                        ? el.getValue()
                        : undefined,
                    elValue,
                    el.dataset.value,
                );
                if (oldData !== value) {
                    webui.setData(key, value);
                }
            }
        });
    }
    function setDataToEl(el, key, value) {
        if (typeof key !== "string") {
            console.error("Invalid key for webui.setDataToEl", key, el);
            return;
        }
        // Methods do not exist until the component loads. Registration runs again on connect, so nothing is lost by waiting.
        if (
            /^(webui|app)-/.test(el.localName) &&
            !customElements.get(el.localName)
        ) {
            return;
        }
        function getToSet(key) {
            let toSet = "setter";
            const combinedAttrs = [el.dataset.subscribe, el.dataset.bind]
                .filter(Boolean)
                .join("|");
            combinedAttrs.split("|").forEach((ds) => {
                ds = ds.trim();
                const kts = ds.split(":").map((part) => part.trim());
                if (!(key === ds || kts[0] === key)) return;
                if (kts.length === 2) {
                    toSet = kts[1];
                }
            });
            return toSet;
        }
        key.split("|").forEach((key) => {
            key = key.trim();
            const toSet = getToSet(key);
            if (toSet === "click") return;
            if (key.indexOf(":") !== -1) {
                key = key.split(":")[0];
            }
            let a = 0;
            /**
             * Set a property. Native elements turn a missing value into the text "undefined", such as src="undefined", so
             * with no data yet they keep what the page gave them, and data taken away leaves them empty.
             */
            function setProperty(name, value, hadData) {
                const isNull = value === null || value === undefined;
                if (!isNull || el.localName.includes("-") || typeof el[name] !== "string") {
                    el[name] = value;
                } else if (name === "value") {
                    el.value = "";
                } else if (hadData && el.hasAttribute(name)) {
                    el.removeAttribute(name);
                } else if (hadData) {
                    el[name] = "";
                }
            }
            (function attempt() {
                try {
                    value = webui.getData(key);
                    const isNull = value === null || value === undefined;
                    if (el.__setdata === undefined) {
                        el.__setdata = {};
                    }
                    const cv =
                        typeof value === "string"
                            ? webui.hashCode(value)
                            : webui.hashCode(JSON.stringify(value));
                    if (el.__setdata[key] === cv) {
                        return;
                    }
                    const pcv = el.__setdata[key];
                    el.__setdata[key] = cv;
                    switch (toSet) {
                        case "setter":
                            const field = webui.toCamel(key);
                            const fsetter = webui.toCamel(`set-${field}`);
                            if (typeof el[fsetter] === "function") {
                                el[fsetter](value, key);
                            } else if (typeof el[field] === "function") {
                                el[field](value, key);
                            } else if (
                                typeof el.setValue === "function" &&
                                a > 1
                            ) {
                                el.setValue(value, key);
                            } else if (
                                ["number", "string", "object"].indexOf(
                                    typeof el[fsetter],
                                ) !== -1
                            ) {
                                setProperty(fsetter, value, pcv !== undefined);
                            } else if (
                                ["number", "string", "object"].indexOf(
                                    typeof el[field],
                                ) !== -1
                            ) {
                                setProperty(field, value, pcv !== undefined);
                            } else if (
                                !el.localName.includes("-") &&
                                webui.hasSetter(el, "value")
                            ) {
                                // A native field, such as a hidden input, has no methods to wait for, so it gets the value
                                // now: a form sent right after the data changes sends the new value. No data is empty.
                                el.value = isNull ? "" : value;
                            } else {
                                if (a++ < 5) {
                                    el.__setdata[key] = pcv;
                                    setTimeout(
                                        () => {
                                            attempt();
                                        },
                                        Math.min(1000, Math.pow(2, a)),
                                    );
                                } else if (webui.hasSetter(el, "value")) {
                                    setProperty("value", value, true);
                                }
                            }
                            break;
                        case "text":
                        case "innerText":
                            if (!isNull) {
                                el.innerText = webui.applyAppDataToContent(
                                    value,
                                    false,
                                    true,
                                );
                            }
                            break;
                        case "html":
                        case "innerHTML":
                            if (!isNull) {
                                el.innerHTML = webui.applyAppDataToContent(
                                    value,
                                    false,
                                    true,
                                );
                            }
                            break;
                        default:
                            if (typeof el[toSet] === "function") {
                                el[toSet](value, key);
                            } else if (
                                ["number", "string", "object"].indexOf(
                                    typeof el[toSet],
                                ) !== -1
                            ) {
                                setProperty(toSet, value, pcv !== undefined);
                            } else {
                                if (a++ < 4) {
                                    el.__setdata[key] = pcv;
                                    setTimeout(
                                        () => {
                                            attempt();
                                        },
                                        Math.min(1000, Math.pow(2, a)),
                                    );
                                } else {
                                    switch (toSet) {
                                        case "class":
                                            if (!el.__setclass) {
                                                el.__setclass = {};
                                            }
                                            if (el.__setclass[key]) {
                                                el.classList.remove(el.__setclass[key]);
                                            }
                                            el.__setclass[key] = isNull ? "" : value;
                                            if (!isNull) {
                                                el.classList.add(value);
                                            }
                                            break;
                                        case "src":
                                        case "href":
                                        case "value":
                                        case "style":
                                        case "theme":
                                        case "elevation":
                                        case "slot":
                                            if (isNull) {
                                                el.removeAttribute(toSet);
                                            } else {
                                                el.setAttribute(toSet, value);
                                            }
                                            break;
                                        default:
                                            if (isNull) {
                                                delete el.dataset[toSet];
                                            } else {
                                                el.dataset[toSet] = value;
                                            }
                                            break;
                                    }
                                }
                            }
                            break;
                    }
                } catch (ex) {
                    console.error(
                        `Error setting data to ${el.nodeName}`,
                        el,
                        ex,
                        key,
                    );
                }
            })();
        });
    }
    function toggleAttr(el, attr) {
        if (el.hasAttribute(attr)) {
            el.removeAttribute(attr);
        } else {
            el.setAttribute(attr, true);
        }
    }
    function toggleClass(el, cls) {
        if (el.classList.contains(cls)) {
            el.classList.remove(cls);
        } else {
            el.classList.add(cls);
        }
    }
    function removeClass(el, cls) {
        if (!el.classList.contains(cls)) return false;
        el.classList.remove(cls);
        return true;
    }
    function setAttr(el, attr, val) {
        el.setAttribute(attr, val);
    }
    function getCurrentPageUrl() {
        return `${location.pathname}${location.search}${location.hash}`;
    }
    let currentPageUrl = getCurrentPageUrl();
    function changePage(url, replace = false) {
        // Sites set <base href="/">, so a "#part" link would otherwise resolve to the home page instead of this one.
        const base = url.startsWith("#") ? location.href : document.baseURI;
        const target = new URL(url, base);
        const pageUrl = `${target.pathname}${target.search}${target.hash}`;
        if (pageUrl === currentPageUrl) {
            // Clicking the same "#part" link again scrolls back to it.
            if (target.hash) {
                currentHash = "";
                applyHash();
            }
            return;
        }
        currentPageUrl = pageUrl;
        if (replace) {
            window.history.replaceState(null, "", pageUrl);
        } else {
            window.history.pushState(null, "", pageUrl);
        }
        loadPage();
    }
    function updateActivity() {
        lastActive = Date.now();
    }
    const getterOf = (proto, name) => Object.getOwnPropertyDescriptor(proto, name).get;
    const nodeChildren = getterOf(Node.prototype, "childNodes");
    const elementTag = getterOf(Element.prototype, "tagName");
    const elementAttributes = getterOf(Element.prototype, "attributes");
    const documentBody = getterOf(Document.prototype, "body");
    /** Parses HTML without running it. Read from the prototype, since markup such as <img name="body"> hides document.body. */
    function parseHtmlBody(html) {
        return documentBody.call(new DOMParser().parseFromString(html.replace(/\0/g, ""), "text/html"));
    }
    function isSameData(a, b) {
        if (a === b) return true;
        if (typeof a !== "object" || typeof b !== "object") return false;
        return JSON.stringify(a) === JSON.stringify(b);
    }
    function getSubscriptionBaseKey(dataKey) {
        return webui.toSnake(dataKey.split(".")[0], "-");
    }
    function addSubscriber(dataKey, node) {
        if (!map.subs[dataKey]) {
            map.subs[dataKey] = new Set();
            const baseKey = getSubscriptionBaseKey(dataKey);
            if (!subsByBaseKey.has(baseKey)) subsByBaseKey.set(baseKey, new Set());
            subsByBaseKey.get(baseKey).add(dataKey);
        }
        map.subs[dataKey].add(node);
    }
    function getDataTokens() {
        if (dataTokens) return dataTokens;
        const tokens = new Map();
        const addToken = (name, key) => {
            const token = webui.toSnake(name).toUpperCase();
            if (!tokens.has(token)) tokens.set(token, key);
        };
        [watchedAppData, watchedSessionData].forEach((dataContainer) => {
            Object.keys(dataContainer).forEach((key) => {
                addToken(key, key);
                if (key.startsWith("session-")) {
                    addToken(key.substring(8), key);
                } else if (key.startsWith("app-")) {
                    addToken(key.substring(4), key);
                }
            });
        });
        dataTokens = tokens;
        return tokens;
    }
    let visibilityObserver = null;
    function getVisibilityObserver() {
        if (!visibilityObserver) {
            visibilityObserver = new IntersectionObserver(
                (entries) => {
                    entries.forEach((entry) => {
                        if (entry.isIntersecting) {
                            entry.target.setAttribute("visible", 1);
                        } else {
                            entry.target.removeAttribute("visible");
                        }
                    });
                },
                { threshold: 0 },
            );
        }
        return visibilityObserver;
    }
    function extractSharedStyleSheet(fragment) {
        if (!("adoptedStyleSheets" in Document.prototype)) return null;
        const styles = Array.from(fragment.children).filter(
            (node) => node.nodeName === "STYLE",
        );
        if (styles.length === 0) return null;
        try {
            const sheet = new CSSStyleSheet();
            sheet.replaceSync(styles.map((node) => node.textContent).join("\n"));
            styles.forEach((node) => node.remove());
            return sheet;
        } catch (ex) {
            webui.log.warn("Falling back to per instance styles", ex);
            return null;
        }
    }
    // Elements whose data-trigger fires on click, with data-value, rather than holding a value.
    const clickTriggers = new Set(["A", "BUTTON", "WEBUI-BUTTON"]);
    /** The first key in an element's data-bind or data-trigger. */
    function getBoundKey(node) {
        const bound = node.getAttribute("data-bind") || node.getAttribute("data-trigger") || "";
        return bound.split("|")[0].split(":")[0].trim();
    }
    function registerNode(node) {
        if (!node || typeof node.getAttribute !== "function") return;
        const def = node.getAttribute("data-default");
        if (def) {
            def.split("|").forEach((pair) => {
                // Only the first colon separates, so a value can be a url or a time.
                const split = pair.indexOf(":");
                let defKey = split === -1 ? pair : pair.substring(0, split);
                let defVal = split === -1 ? undefined : pair.substring(split + 1);
                if (defVal === undefined) {
                    // A value on its own is the default for the key this element binds to.
                    defVal = defKey;
                    defKey = getBoundKey(node);
                }
                if (defKey && defVal !== undefined) {
                    webui.setDefault(defKey.trim(), defVal.trim());
                }
            });
        }
        const sub = node.getAttribute("data-subscribe");
        if (sub) {
            sub.split("|").forEach((dk) => {
                const dataKey = dk.split(":")[0].trim();
                addSubscriber(dataKey, node);
                setDataToEl(node, dataKey);
            });
        }
        // An input that writes to data starts that data at its own value, so a filter such as a range's
        // value="5" is in place before anything reads it, not only after the first change.
        // A checkbox or radio has a value whether or not it is checked, so it is skipped.
        const holdsValue = !def && !clickTriggers.has(node.nodeName) && !/^(checkbox|radio)$/i.test(node.getAttribute("type") || "");
        const startValue = holdsValue ? node.getAttribute("value") : null;
        const trig = node.getAttribute("data-trigger");
        if (trig) {
            trig.split("|").forEach((tk) => {
                const triggerKey = tk.split(":")[0].trim();
                if (!map.triggers[triggerKey])
                    map.triggers[triggerKey] = new Set();
                map.triggers[triggerKey].add(node);
                if (startValue) webui.setDefault(triggerKey, startValue);
            });
        }
        const bind = node.getAttribute("data-bind");
        if (bind) {
            bind.split("|").forEach((bk) => {
                const bindKey = bk.split(":")[0].trim();
                if (startValue) webui.setDefault(bindKey, startValue);
                addSubscriber(bindKey, node);
                setDataToEl(node, bindKey);
                if (!map.triggers[bindKey]) map.triggers[bindKey] = new Set();
                map.triggers[bindKey].add(node);
            });
        }
        const hide = node.getAttribute("data-hide");
        if (hide) {
            map.hides.add(node);
        }
    }
    function unregisterNode(node) {
        const scrubNode = (set) => set.delete(node);
        Object.values(map.subs).forEach(scrubNode);
        Object.values(map.triggers).forEach(scrubNode);
        map.hides.delete(node);
    }

    function unregisterDetachedNodes() {
        const scrubDetached = (set) => {
            set.forEach((el) => {
                if (!el.isConnected) set.delete(el);
            });
        };
        Object.keys(map.subs).forEach((dataKey) => {
            scrubDetached(map.subs[dataKey]);
            if (map.subs[dataKey].size === 0) {
                delete map.subs[dataKey];
                const baseKey = getSubscriptionBaseKey(dataKey);
                subsByBaseKey.get(baseKey)?.delete(dataKey);
                if (subsByBaseKey.get(baseKey)?.size === 0) {
                    subsByBaseKey.delete(baseKey);
                }
            }
        });
        Object.values(map.triggers).forEach(scrubDetached);
        scrubDetached(map.hides);
    }
    let detachedCleanupTimer = 0;
    function scheduleDetachedCleanup() {
        if (detachedCleanupTimer) return;
        detachedCleanupTimer = setTimeout(() => {
            detachedCleanupTimer = 0;
            unregisterDetachedNodes();
        }, 200);
    }

    const STYLE_ATTRIBUTES = ["elevation", "theme", "top", "right", "bottom", "left"];
    const REGISTRATION_ATTRIBUTES = new Set([
        "data-subscribe",
        "data-trigger",
        "data-bind",
        "data-default",
        "data-hide",
    ]);
    const REGISTRATION_SELECTOR = [...REGISTRATION_ATTRIBUTES].map((name) => `[${name}]`).join(",");
    /**
     * Runs an element's connected method the first time it is on the page once its preloads are done, and its
     * reconnected method each time after that. An element taken off the page before then waits until it is back.
     */
    function runConnected(el) {
        if (!el._isConnected) return;
        if (!el._connectedRan) {
            el._connectedRan = true;
            if (typeof el.connected === "function") el.connected();
        } else if (typeof el.reconnected === "function") {
            el.reconnected();
        }
    }
    function applyAttributeSettings(target, attr) {
        if (!attr) {
            if (target && typeof target.hasAttribute === "function") {
                STYLE_ATTRIBUTES.forEach((name) => {
                    if (target.hasAttribute(name)) {
                        applyAttributeSettings(target, name);
                    }
                });
            }
            return;
        }
        if (!STYLE_ATTRIBUTES.includes(attr)) return;
        if (webui.closest(target.parentNode, "webui-code,code,template")) {
            return;
        }
        let value = target.getAttribute(attr);
        switch (attr) {
            case "top":
                target.style.top = webui.pxIfNumber(value);
                break;
            case "right":
                target.style.right = webui.pxIfNumber(value);
                break;
            case "bottom":
                target.style.bottom = webui.pxIfNumber(value);
                break;
            case "left":
                target.style.left = webui.pxIfNumber(value);
                break;
            case "elevation":
                webui.removeClass(target, "elevation-");
                value = parseInt(value) || 0;
                if (value > 0) {
                    target.classList.add(`elevation-${value}`);
                } else if (value < 0) {
                    target.classList.add(`elevation-n${value * -1}`);
                }
                break;
            case "theme":
                if (typeof target.setTheme === "function") {
                    target.setTheme(value);
                } else if (value) {
                    target.style.setProperty(
                        "--theme-color",
                        `var(--color-${value})`,
                    );
                    target.style.setProperty(
                        "--theme-color-offset",
                        `var(--color-${value}-offset)`,
                    );
                } else {
                    target.style.removeProperty("--theme-color");
                    target.style.removeProperty("--theme-color-offset");
                }
                break;
        }
    }

    function transitionDelay(ms) {
        return new Promise((resolve, _) => {
            setTimeout(() => resolve(), ms);
        });
    }
    function clearPageData() {
        Object.keys(watchedAppData).forEach((key) => {
            if (!isPersistentDataKey(key)) {
                delete watchedAppData[key];
            }
        });
    }
    /** The address as text, one part for each level: /jobs/software-engineers gives ["Jobs", "Software Engineers"]. */
    function pathWords(pathname) {
        return pathname
            .split("/")
            .map((part) => {
                try {
                    part = decodeURIComponent(part);
                } catch {
                    // Not encoded right, so it is read as it is.
                }
                // Titles are shown as html, with {PLACEHOLDERS} filled in, and an address can hold anything.
                return part
                    .replace(/[-_<>&{}"'`\s]+/g, " ")
                    .trim()
                    .replace(/(^| )\S/g, (first) => first.toUpperCase());
            })
            .filter(Boolean);
    }
    const TITLE_WAIT = 5000;
    const TITLE_CHECK_DELAY = 50;
    /**
     * Gives a page that sets no title one from its navigation link, or else its address, once everything in view that
     * could set one has loaded. Waiting first keeps the address from showing before the page's own title.
     */
    async function applyFallbackTitle(isStale) {
        const hasTitle = () => !!watchedAppData["page-title"];
        // A page with a title and no subtitle empties the one the site's header starts with.
        const done = () => {
            if (isStale()) return true;
            if (!hasTitle()) return false;
            webui.setDefault("page-subtitle", "");
            return true;
        };
        const isLoading = () =>
            [...appSettings.app.children]
                .filter((el) => !el.slot)
                .flatMap((el) => [el, ...el.querySelectorAll("*")])
                .some((el) =>
                    el.matches(":not(:defined)") ||
                    (el.localName === "webui-data" && !el._connectedRan) ||
                    (el.localName === "webui-content" && (!el._connectedRan || el.matches("[visible]:not(.loaded)"))),
                );
        const deadline = Date.now() + TITLE_WAIT;
        // Loaded twice in a row, since content that just loaded can hold more to load.
        for (let quiet = 0; quiet < 2 && Date.now() < deadline;) {
            if (done()) return;
            quiet = isLoading() ? 0 : quiet + 1;
            await transitionDelay(TITLE_CHECK_DELAY);
        }
        if (done()) return;
        const navLink = webui.querySelector(`[url="${CSS.escape(location.pathname)}"]`)?.innerText;
        const words = navLink?.trim() ? [navLink.replace(/[-_]+/g, " ").trim()] : pathWords(location.pathname);
        if (!watchedAppData["page-subtitle"]) {
            webui.setData("page-subtitle", words.splice(1).join(": "));
        }
        webui.setData("page-title", words.join(": ") || webui.getData("app-name"));
    }
    async function fetchRemoteData(contentPage, signal) {
        const pageDataEndpoint = appSettings.pageDataEndpoint ?? webui.getData("app-data-endpoint");
        if (pageDataEndpoint) {
            const dataUrl = encryptUrl(
                `${contentPage}${location.search}`,
                appSettings.encryptPageData,
            );
            const data = await fetch(`${pageDataEndpoint}${dataUrl}`, { signal });
            if (!data.ok) {
                webui.log.warn("Returned page data was not ok for %o", dataUrl);
                return {};
            }
            return await data.json();
        }
        return {};
    }
    let currentPage = "";
    let currentHash = "";
    async function applyHash() {
        if (currentHash === location.hash) return;
        currentHash = location.hash;
        if (currentHash === "") return;
        setTimeout(() => {
            if (currentHash !== location.hash) return;
            const el = webui.querySelector(
                `[hash="${CSS.escape(currentHash.substring(1))}"]`,
            );
            if (!el) return;
            if (["WEBUI-BUTTON", "BUTTON"].indexOf(el.nodeName) !== -1) {
                el.click();
            } else {
                el.focus();
                el.scrollIntoView({ behavior: "smooth" });
            }
        }, 100);
    }
    let scrollTopFrame = 0;
    // A new page starts at the top, so scroll the page area back up over 200 ms while the old page fades out. With
    // reduced motion it jumps there instead.
    function scrollPageToTop() {
        cancelAnimationFrame(scrollTopFrame);
        const scrollers = [appSettings.app?.main, document.scrollingElement]
            .filter((el) => el && el.scrollTop > 0)
            .map((el) => [el, el.scrollTop]);
        if (!scrollers.length) return;
        if (webui.reducedMotion) {
            scrollers.forEach(([el]) => { el.scrollTop = 0; });
            return;
        }
        let start;
        const step = (now) => {
            start ??= now;
            const progress = Math.min(1, (now - start) / 200);
            // Ease out, so the scroll slows as it reaches the top.
            const remaining = Math.pow(1 - progress, 3);
            scrollers.forEach(([el, from]) => { el.scrollTop = from * remaining; });
            if (progress < 1) scrollTopFrame = requestAnimationFrame(step);
        };
        scrollTopFrame = requestAnimationFrame(step);
    }
    let loadPageWaits = 0;
    let loadPageWaiting = false;
    // The first page has no earlier page to fade out, so it shows as soon as it is ready.
    let isFirstPageLoad = true;
    let loadPageToken = 0;
    let loadPageAbort = null;
    async function loadPage() {
        if (!appSettings.app || !webui.appConfig.appName) {
            if (loadPageWaiting) return;
            loadPageWaiting = true;
            // Back off so a site without a webui-app or a working app config does not poll at full speed forever.
            setTimeout(() => {
                loadPageWaiting = false;
                loadPage();
            }, Math.min(250, 10 + 5 * loadPageWaits++));
            return;
        }
        loadPageWaits = 0;
        const page =
            location.pathname === "/"
                ? "/" + appSettings.rootPage
                : location.pathname;
        let contentPage = page.toLowerCase();
        if (
            webui.appConfig.dynNavRoutes &&
            webui.appConfig.dynNavRoutes.length
        ) {
            for (
                let index = 0;
                index < webui.appConfig.dynNavRoutes.length;
                ++index
            ) {
                // The route itself or anything under it, but not another page whose name starts the same.
                const route = webui.appConfig.dynNavRoutes[index];
                if (contentPage === route || contentPage.startsWith(route.endsWith("/") ? route : `${route}/`)) {
                    contentPage = route;
                    break;
                }
            }
        }
        if (contentPage.endsWith("/")) {
            contentPage = contentPage.substring(0, contentPage.length - 1);
        }
        if (currentPage === contentPage) {
            // Another address of the same dynamic route, such as /feature-requests/issue-42 from /feature-requests, keeps
            // its page, so components showing that route learn of the move from page-path.
            webui.setData("page-path", page);
            applyHash();
            return;
        }
        currentPage = contentPage;
        const token = ++loadPageToken;
        const isStale = () => token !== loadPageToken;
        loadPageAbort?.abort();
        loadPageAbort = new AbortController();
        const signal = loadPageAbort.signal;
        let contentUrl = `${contentPage}${appSettings.contentExtension}${location.search}`;
        if (appSettings.encryptPageContent) {
            contentUrl = encryptUrl(contentUrl, appSettings.encryptPageContent);
        }
        const fullContentUrl = `${appSettings.pageContentEndpoint ?? webui.getData("app-content-endpoint")}${contentUrl}`;
        const fetchContent = fetch(fullContentUrl, { signal });
        const fetchData = fetchRemoteData(contentPage, signal);
        // A superseded load returns before awaiting this, so its rejection would otherwise go unhandled.
        fetchData.catch(() => {});
        const firstLoad = isFirstPageLoad;
        isFirstPageLoad = false;
        // Prerendered pages already show their text, so the first load swaps it in place rather than fading it out.
        const hasPrerendered = firstLoad && !!appSettings.app.querySelector("[data-prerendered]");
        if (!hasPrerendered) {
            appSettings.app.main.classList.add("transition");
        }
        if (!firstLoad) {
            scrollPageToTop();
        }
        webui.setData("page-path", page);
        const timerStart = Date.now();
        try {
            const contentResult = await fetchContent;
            if (!contentResult.ok) {
                throw Error("Returned page content was not ok");
            }
            const body = await contentResult.text();
            const elapsed = Date.now() - timerStart;
            // Give the old page time to fade out.
            if (!firstLoad && elapsed < 300) {
                await transitionDelay(300 - elapsed);
            }
            if (isStale()) return;
            appSettings.app.setPageContent("", watchedAppData, fullContentUrl);
            clearPageData();
            // The last page's title goes at once, and this one's shows as soon as the page sets it. The first page has no
            // title to clear, and the site's own shows until then. The tab keeps its title meanwhile.
            if (!firstLoad) {
                isTitlePending = true;
                webui.setData("page-title", "");
                webui.setData("page-subtitle", "");
                isTitlePending = false;
            }
            if (body.startsWith(`<!DOCTYPE`)) {
                const err = new Error(
                    `Invalid page content loaded from ${fullContentUrl}`,
                );
                err.status = 404;
                throw err;
            }
            const content = webui.applyAppDataToContent(body);
            appSettings.app.setPageContent(
                content,
                watchedAppData,
                fullContentUrl,
            );
            setTimeout(() => {
                // Re-sync subscribers, including those in shadow roots, with data cleared by the page change.
                rescanShadowRoots = true;
                checkNodes(document.body.childNodes);
                rescanShadowRoots = false;
                applyHash();
            }, 100);
        } catch (ex) {
            if (isStale()) return;
            const elapsed = Date.now() - timerStart;
            if (!firstLoad && elapsed < 300) {
                await transitionDelay(300 - elapsed);
            }
            if (isStale()) return;
            clearPageData();
            const navLink = webui.querySelector(`[url="${CSS.escape(location.pathname)}"]`)?.innerText;
            webui.setData('page-title', navLink ? navLink.replace(/[-_]+/g, ' ').trim() : 'Page Not Found');
            webui.setData('page-subtitle', location.pathname);
            let fallbackHtml = webui.getData("app-not-found-html");
            if (!fallbackHtml) {
                webui.log.error("Failed loading page content", ex);
                fallbackHtml = "<webui-page-not-found></webui-page-not-found>";
            }
            appSettings.app.setPageContent(fallbackHtml, watchedAppData);
        }
        try {
            const data = await fetchData;
            if (isStale()) return;
            webui.setData("page-data", data);
            if (!data.forEach) {
                Object.keys(data).forEach((key) => {
                    webui.setData(key, data[key]);
                });
            }
        } catch (ex) {
            if (isStale()) return;
            console.error("Failed loading page data", ex);
        }
        applyFallbackTitle(isStale);
        const elapsed = Date.now() - timerStart;
        if (firstLoad) {
            // Show the page once its components are ready, so they do not pop in one at a time, but never wait
            // longer than the fade would have.
            // Only the page content counts: the header, drawers, and footer load on their own.
            const content = [...appSettings.app.children].filter((el) => !el.slot);
            const waiting = content.flatMap((el) => [el, ...el.querySelectorAll(":not(:defined)")]).filter((el) => el.matches(":not(:defined)"));
            const pending = [...new Set(waiting.map((el) => el.localName))]
                .filter((name) => name.includes("-"))
                .map((name) => customElements.whenDefined(name));
            await Promise.race([Promise.all(pending), transitionDelay(300)]);
            await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        } else if (elapsed < 300) {
            await transitionDelay(300 - elapsed);
        } else {
            await transitionDelay(100);
        }
        if (isStale()) return;
        appSettings.app.main.classList.remove("transition");
    }
    function encryptUrl(url, encryption) {
        if (!encryption) return url;
        switch (encryption) {
            case "base64":
                return btoa(url);
            default:
                return url;
        }
    }
    // Component Watcher
    const appPrefix = `APP-`;
    const wuiPrefix = `WEBUI-`;
    const wcRoot = cdnRoot;
    const wcMin = ".min";
    const MAX_COMPONENT_LOAD_ATTEMPTS = 3;
    const componentLoads = new Map();
    const componentLoadFailures = new Map();
    const COMPONENT_RETRY_DELAY = 2000;
    function loadComponentScript(nodeName, src) {
        let load = componentLoads.get(nodeName);
        if (load) return load;
        // Already defined by the page, or given up on, so there is nothing to request.
        if (
            customElements.get(nodeName.toLowerCase()) ||
            (componentLoadFailures.get(nodeName) || 0) >= MAX_COMPONENT_LOAD_ATTEMPTS
        ) {
            return Promise.resolve();
        }
        load = new Promise((resolve, reject) => {
            const script = webui.create("script");
            script.setAttribute("async", true);
            script.setAttribute("src", src);
            script.setAttribute("crossorigin", "anonymous");
            script.onload = () => resolve();
            script.onerror = () => {
                script.remove();
                componentLoads.delete(nodeName);
                componentLoadFailures.set(
                    nodeName,
                    (componentLoadFailures.get(nodeName) || 0) + 1,
                );
                reject(new Error(`Failed to load component: ${src}`));
            };
            document.head.append(script);
        });
        componentLoads.set(nodeName, load);
        return load;
    }
    function processWebUINode(nodeName) {
        nodeName = nodeName.toUpperCase();
        const wc = nodeName.split("-").splice(1).join("-").toLowerCase();
        const src = nodeName.startsWith(appPrefix)
            ? `${webui.appSrc}/${wc}${webui.appMin}.js`
            : `${wcRoot}webui/${wc}${wcMin}.js`;
        return loadComponentScript(nodeName, src).catch((ex) => {
            webui.log.warn(ex.message);
            // Tried again without waiting for another of the same element, which a page may never add.
            const failures = componentLoadFailures.get(nodeName) || 0;
            if (failures < MAX_COMPONENT_LOAD_ATTEMPTS) {
                setTimeout(() => processWebUINode(nodeName), COMPONENT_RETRY_DELAY * failures);
            }
        });
    }
    function loadWebUIComponent(wc) {
        return processWebUINode(`${wuiPrefix}${wc}`);
    }
    function preloadFromAttribute(componentName) {
        if (componentName.toLowerCase().startsWith("app:")) {
            return processWebUINode(`${appPrefix}${componentName.substring(4)}`);
        }
        return processWebUINode(`${wuiPrefix}${componentName}`);
    }
    function parsePreloadList(list) {
        return list.split(/[;,\s]+/).filter(Boolean);
    }
    function componentPreload(el) {
        if (!el) return;
        if (
            el.nodeName.startsWith(wuiPrefix) ||
            el.nodeName.startsWith(appPrefix)
        ) {
            processWebUINode(el.nodeName);
        }
        const pl = el.getAttribute("preload");
        if (pl && typeof pl.replace === "function") {
            parsePreloadList(pl).forEach(preloadFromAttribute);
        }
    }
    async function preloadComponents(pl) {
        if (!pl || typeof pl.replace !== "function") return;
        await Promise.all(parsePreloadList(pl).map(preloadFromAttribute));
    }
    /**
     * Inside an element with data-unobserved, such as a terminal that redraws its rows many times a second, changes
     * are left alone: it holds no Web UI components or data bindings, and checking each change would slow the page.
     */
    function isUnobserved(node) {
        return !!node?.closest?.("[data-unobserved]");
    }
    function processMutations(mutations) {
        updateActivity();
        let needsCleanup = false;
        mutations.forEach((mutation) => {
            const target = mutation.target;
            if (isUnobserved(target)) return;
            if (mutation.type === "attributes") {
                const attr = mutation.attributeName;
                if (target.dataset?.state?.split("|").includes(attr)) {
                    saveState(target);
                }
                if (
                    attr === "value" &&
                    target.nodeName === "INPUT" &&
                    target.getAttribute("type") === "hidden"
                ) {
                    handleDataTrigger(target);
                }
                if (REGISTRATION_ATTRIBUTES.has(attr)) {
                    unregisterNode(target);
                    registerNode(target);
                } else if (attr === "preload") {
                    if (
                        target.nodeName.startsWith(wuiPrefix) ||
                        target.nodeName.startsWith(appPrefix)
                    ) {
                        componentPreload(target);
                    }
                } else {
                    applyAttributeSettings(target, attr);
                }
                return;
            }
            if (mutation.removedNodes.length > 0) {
                needsCleanup = true;
            }
            mutation.addedNodes.forEach((el) => {
                checkAddedNode(el);
            });
        });
        scheduleDataHide();
        if (needsCleanup) {
            scheduleDetachedCleanup();
        }
    }
    // Only true during the walk after a page load. Otherwise shadow roots are covered by the observer once found.
    let rescanShadowRoots = false;
    function checkAddedNode(el, skipChildren = false) {
        if (el.nodeType !== 1) return;
        registerNode(el);
        applyAttributeSettings(el);
        if (el.dataset && el.dataset.state) {
            loadState(el);
        }
        if (el.shadowRoot) {
            if (!el._isObserved) {
                el._isObserved = 1;
                startObserving(el.shadowRoot);
                checkNodes(el.shadowRoot.childNodes);
            } else if (rescanShadowRoots) {
                checkNodes(el.shadowRoot.childNodes);
            }
        }
        if (
            el.nodeName.startsWith(wuiPrefix) ||
            el.nodeName.startsWith(appPrefix)
        ) {
            processWebUINode(el.nodeName);
        }
        if (!skipChildren) {
            checkNodes(el.childNodes);
        }
    }
    // A single observer watches the document and every shadow root, so a batch of changes runs one callback.
    let domObserver = null;
    const startObserving = (domNode) => {
        if (!domObserver) {
            domObserver = new MutationObserver(processMutations);
        }
        domObserver.observe(domNode, {
            childList: true,
            attributes: true,
            subtree: true,
        });
        return domObserver;
    };
    let rwrStep = 1;
    function runWhenBodyIsReady(setup) {
        if (!document.body || !webui.loaded) {
            setTimeout(() => runWhenBodyIsReady(setup), rwrStep);
            rwrStep += 1;
            return;
        }
        setup();
    }
    runWhenBodyIsReady(() => {
        checkNodes(document.childNodes);
        applyDataHide();
        webui.querySelectorAll("[theme]").forEach((el) => {
            applyAttributeSettings(el, "theme");
        });
        webui.querySelectorAll("[elevation]").forEach((el) => {
            applyAttributeSettings(el, "elevation");
        });
        ["app-config", "app", "data"].forEach((preload) => {
            componentPreload(document.querySelector(`webui-${preload}`));
        });
        startObserving(document.body);
        loadPage();
        loadWebUIComponent("alert");
        loadWebUIComponent("content");
        document.body.addEventListener("input", handleDataTrigger);
        document.body.addEventListener("change", handleDataTrigger);
        document.body.addEventListener("click", (ev) => {
            let target = ev.composedPath ? ev.composedPath()[0] : ev.target;
            let retValue = true;
            let breakAtEnd = false;
            let applyDynStyles = false;
            function stop() {
                ev.stopPropagation();
                ev.preventDefault();
                retValue = false;
                breakAtEnd = true;
            }
            while (
                !breakAtEnd &&
                target !== document.body &&
                target !== null &&
                target !== undefined
            ) {
                if (!target.hasAttribute) {
                    target = target.parentNode || target.host;
                    continue;
                }
                if (
                    target.hasAttribute &&
                    target.hasAttribute("disabled") &&
                    target.getAttribute("disabled") !== "false" &&
                    !ev.ctrlKey
                ) {
                    ev.stopPropagation();
                    ev.preventDefault();
                    return false;
                }
                if (target.dataset.click) {
                    stop();
                    handleDataClick(target);
                }
                if (
                    target.dataset.trigger &&
                    ["A", "BUTTON", "WEBUI-BUTTON"].indexOf(target.nodeName) !==
                        -1
                ) {
                    stop();
                    handleDataTrigger(target);
                }
                const href = target.getAttribute("href");
                if (href) {
                    const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(href);
                    if (hasScheme && !/^https?:/i.test(href)) {
                        return true;
                    }
                    const linkTarget = target.getAttribute("target");
                    const opensElsewhere =
                        (linkTarget && linkTarget !== "_self") ||
                        target.hasAttribute("download") ||
                        (target.nodeName === "A" &&
                            (ev.ctrlKey || ev.metaKey || ev.shiftKey));
                    if (!hasScheme && !href.startsWith("//") && !opensElsewhere) {
                        stop();
                        changePage(href);
                    }
                }
                // data-stopclick keeps a click inside, such as in a drawer, from reaching what is around it, like the app
                // closing the drawer. The click still does what it does, so checkboxes, labels and details inside work.
                if (target.hasAttribute("data-stopclick")) {
                    ev.stopPropagation();
                    retValue = false;
                    breakAtEnd = true;
                }
                if (target.dataset.setattr) {
                    const [val, attr, sel] = target.dataset.setattr
                        .split("|")
                        .reverse();
                    if (sel) {
                        webui.querySelectorAll(sel).forEach((el) => {
                            setAttr(el, attr, val);
                        });
                    } else {
                        setAttr(target, attr, val);
                    }
                    applyDynStyles = true;
                    break;
                }
                if (target.dataset.toggleclass) {
                    const [cls, sel] = target.dataset.toggleclass
                        .split("|")
                        .reverse();
                    if (sel) {
                        webui
                            .querySelectorAll(sel)
                            .forEach((el) => toggleClass(el, cls));
                    } else {
                        toggleClass(target, cls);
                    }
                    applyDynStyles = true;
                    break;
                }
                if (target.dataset.removeclass) {
                    target.dataset.removeclass.split(";").forEach((ds) => {
                        const [cls, sel] = ds.split("|").reverse();
                        if (sel) {
                            webui.querySelectorAll(sel).forEach((el) => {
                                if (removeClass(el, cls)) applyDynStyles = true;
                            });
                        } else if (removeClass(target, cls)) {
                            applyDynStyles = true;
                        }
                    });
                }
                if (target.dataset.toggleattr) {
                    const [attr, sel] = target.dataset.toggleattr
                        .split("|")
                        .reverse();
                    if (sel) {
                        webui
                            .querySelectorAll(sel)
                            .forEach((el) => toggleAttr(el, attr));
                    } else {
                        toggleAttr(target, attr);
                    }
                    applyDynStyles = true;
                }
                if (applyDynStyles) {
                    break;
                }
                target = target.parentNode || target.host;
            }
            if (applyDynStyles) {
                webui.applyDynamicStyles();
            }
            return retValue;
        });
    });
    window.addEventListener("keydown", updateActivity);
    window.addEventListener("click", updateActivity);
    window.addEventListener("scroll", updateActivity);
    window.addEventListener("popstate", () => {
        // The browser has already moved through history, so pushing here would destroy forward entries.
        currentPageUrl = getCurrentPageUrl();
        loadPage();
    });
    window.addEventListener("load", () => {
        // const FIVE_MINUTES_MS = 5 * 60 * 1000;
        // let lastError = {};
        function buildMessage(event) {
            const msg = [];
            if (event.message) {
                msg.push(event.message);
            }
            if (event.reason) {
                msg.push(`Reason: ${event.reason}`);
            }
            if (event.filename) {
                msg.push(`Source: ${event.filename}`);
            }
            if (event.lineno) {
                msg.push(event.lineno);
            }
            if (event.colno) {
                msg.push(event.colno);
            }
            if (msg.length === 0) return null;
            return `Unhandled Error: ${msg.join(":")}`;
        }
        function errorHandler(event) {
            if (event.promise) {
                return true;
            }
            // Browsers report this benign notice as a window error when an observer callback resizes content.
            if (`${event.message}`.startsWith("ResizeObserver loop")) {
                return true;
            }
            event.preventDefault();
            const message = buildMessage(event);
            if (!message) return true;
            console.error(event.error || event.reason || event);
            // Alerts show HTML, and an error's text can hold anything.
            webui.alert(webui.escapeHtml(message), "danger");
            return true;
        }
        window.addEventListener("error", errorHandler);
        window.addEventListener("unhandledrejection", errorHandler);
    });
    window.throwTestError = () => {
        throw new Error("This is a simulated uncaught error!");
    };
    let resizeTimer;
    window.addEventListener("resize", (ev) => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            webui.applyDynamicStyles();
            Object.keys(resizeSubscribers).forEach((key) => {
                // One can be removed by another that ran before it.
                resizeSubscribers[key]?.(ev);
            });
        }, 150);
    });
    webui.applyDynamicStyles();
    setTimeout(() => webui.applyDynamicStyles(), 1000);
    return webui;
})();

function setupWebuiTooltips() {
    if (window.tooltipsEnabled === undefined) {
        window.tooltipsEnabled = true;
    }
    const Tooltip = webui.create("div");
    Tooltip.className = "tooltip closed";
    // The tooltip repeats the aria-label the element is given, so screen readers would hear it twice.
    Tooltip.setAttribute("aria-hidden", "true");
    let capturedElement = null;
    // Element whose own text already shows its label, skipped to avoid forcing layout on every mouse move.
    let skippedElement = null;
    // Open popovers, such as a dropdown's list, sit in the top layer above every z-index, so the tooltip joins
    // the top layer too and is shown again for each element, which puts it above them.
    const usePopover = typeof Tooltip.showPopover === "function";
    if (usePopover) {
        Tooltip.popover = "manual";
        Tooltip.style.inset = "auto";
        Tooltip.style.margin = "0";
    }
    document.body.appendChild(Tooltip);
    let isShowing = false;
    let visibilityTimer = 0;
    function CloseIfOpen() {
        if (!isShowing) {
            return;
        }
        isShowing = false;
        capturedElement = null;
        clearInterval(visibilityTimer);
        Tooltip.className = "tooltip closed";
        if (usePopover && Tooltip.matches(":popover-open")) Tooltip.hidePopover();
    }
    /** An element that is hidden or removed under a still pointer gets no mouse event, so check on it. */
    function CloseIfHidden() {
        if (!capturedElement || !capturedElement.isConnected || !capturedElement.getClientRects().length) {
            CloseIfOpen();
        }
    }
    const regionRoles = new Set(["navigation", "main", "banner", "contentinfo", "complementary", "region", "search", "form", "group", "dialog", "alertdialog", "list", "listbox", "menu", "menubar", "toolbar", "tablist", "radiogroup", "tree", "grid", "table", "application", "document", "article", "feed"]);
    const regionTags = new Set(["NAV", "MAIN", "ASIDE", "HEADER", "FOOTER", "SECTION", "FORM", "DIALOG", "FIELDSET", "UL", "OL", "TABLE", "ARTICLE"]);
    // Elements given a title, which asks for a tooltip, even on a region, mapped to that title.
    const titled = new WeakMap();
    // Roles a screen reader names from the element's text, where a title only describes it.
    const contentRoles = new Set(["button", "cell", "checkbox", "columnheader", "gridcell", "heading", "link", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "radio", "row", "rowheader", "switch", "tab", "tooltip", "treeitem", "generic", "none", "presentation"]);
    const fieldTags = new Set(["INPUT", "SELECT", "TEXTAREA", "IMG", "svg", "IFRAME", "OBJECT"]);
    /** Whether the element gets its name from what it shows, such as a button's text or a picture's alt text. */
    function isNamedByContent(el) {
        const role = el.getAttribute("role");
        if (role ? !contentRoles.has(role) : (regionTags.has(el.tagName) || fieldTags.has(el.tagName))) return false;
        return !!(`${el.innerText ?? el.textContent ?? ""}`.trim()
            || el.querySelector?.('[aria-label]:not([aria-hidden="true"]), img[alt]:not([alt=""])'));
    }
    /**
     * Moves a title, which the browser would show as its own tooltip, to where screen readers read it the same way the
     * title did: the name of an element with no other, otherwise its description. So hovering never renames an element,
     * such as a file's tile, named by its file name, whose title is the whole path.
     */
    function moveTitle(el, title) {
        el.removeAttribute("title");
        // A title changed since: drop what the last one put there, which the new one replaces.
        const prior = titled.get(el);
        if (prior !== undefined) {
            if (el.getAttribute("aria-label") === prior) el.removeAttribute("aria-label");
            if (el.getAttribute("aria-description") === prior) el.removeAttribute("aria-description");
        }
        titled.set(el, title);
        if (el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby") || isNamedByContent(el)) {
            const name = (el.getAttribute("aria-label") || `${el.innerText ?? el.textContent ?? ""}`).trim();
            if (title !== name && !el.hasAttribute("aria-description") && !el.hasAttribute("aria-describedby")) {
                el.setAttribute("aria-description", title);
            }
        } else {
            el.setAttribute("aria-label", title);
        }
    }
    /** An element whose aria-label names a region of the page rather than a control. */
    function isRegionLabel(el) {
        if (titled.has(el)) return false;
        const role = el.getAttribute("role");
        return role ? regionRoles.has(role) : regionTags.has(el.tagName);
    }
    function CheckContainersForAriaLabel(target) {
        while (target && target !== target.parentNode) {
            if (!target.getAttribute) {
                target = target.parentNode || target.host;
                continue;
            }
            const title = target.getAttribute("title");
            if (title && title != "null") {
                moveTitle(target, title);
                return [target, title];
            } else if (title === "null") {
                target.removeAttribute("title");
            }
            if (titled.has(target)) return [target, titled.get(target)];
            const ariaLabel = target.getAttribute("aria-label");
            if (ariaLabel) {
                // A landmark or group label names a whole region for screen readers, such as the nav's "Site menu".
                // Showing it for everything inside would flicker on and off between that region's own labels.
                if (isRegionLabel(target)) return [null, null];
                return [target, ariaLabel];
            }
            target = target.parentNode || target.host;
        }
        return [null, null];
    }
    const controlTags = new Set(["BUTTON", "INPUT", "SELECT", "TEXTAREA", "SUMMARY", "LABEL"]);
    const controlRoles = new Set(["button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "slider", "spinbutton", "textbox", "combobox", "searchbox", "treeitem"]);
    /** Whether a tap on this path lands on something that does a job, such as a button or a link, or is inside one. */
    function isControlPath(path) {
        return path.some(el => el.tagName && (
            controlTags.has(el.tagName)
            || (el.tagName === "A" && el.hasAttribute("href"))
            || controlRoles.has(el.getAttribute("role"))
            || el.isContentEditable));
    }
    // A tap also sends a mouse move, which would show the tooltip of what was tapped, such as "open navigation menu"
    // over the logo as the drawer opens. A control tapped already did its job, so only an element that is there to
    // give information, such as an info icon, shows its tooltip on touch. A mouse or pen shows every tooltip.
    let lastPointerType = "mouse";
    document.addEventListener("pointerdown", (ev) => { lastPointerType = ev.pointerType; }, { capture: true, passive: true });
    document.addEventListener("pointermove", (ev) => { lastPointerType = ev.pointerType; }, { capture: true, passive: true });
    const tooltipDistancePadding = 30;
    document.body.addEventListener("click", CloseIfOpen);
    document.body.addEventListener("input", CloseIfOpen);
    let isTooltipTicking = false;
    document.body.addEventListener("mousemove", (ev) => {
        if (!window.tooltipsEnabled || isTooltipTicking) return;
        const path = ev.composedPath ? ev.composedPath() : [ev.target];
        if (lastPointerType === "touch" && isControlPath(path)) {
            CloseIfOpen();
            return;
        }
        isTooltipTicking = true;
        const eventTarget = path[0];
        requestAnimationFrame(() => {
            try {
                const [target, display] =
                    CheckContainersForAriaLabel(eventTarget);
                if (!target) {
                    skippedElement = null;
                    CloseIfOpen();
                    return;
                }
                if (target === capturedElement || target === skippedElement) {
                    return;
                }
                // A move from before the element was hidden or removed, such as by the click it led to, would put
                // the tooltip in the window's corner, since the element has no box left to show it by.
                if (!target.isConnected || !target.getClientRects().length) {
                    CloseIfOpen();
                    return;
                }
                // An element can mark the part of it whose text shows the label, and can be cut off, with data-clip,
                // such as an option's name beside its icon.
                const shown = target.querySelector?.("[data-clip]") || target;
                const targetDisplay = `${shown.innerText}`.trim();
                if (
                    targetDisplay === display &&
                    !webui.isTextOverflowing(shown)
                ) {
                    skippedElement = target;
                    CloseIfOpen();
                    return;
                }
                skippedElement = null;
                const client = target.getBoundingClientRect();
                isShowing = true;
                capturedElement = target;
                clearInterval(visibilityTimer);
                visibilityTimer = setInterval(CloseIfHidden, 250);
                Tooltip.innerText = display;
                Tooltip.className = "tooltip open";
                if (usePopover) {
                    if (Tooltip.matches(":popover-open")) Tooltip.hidePopover();
                    Tooltip.showPopover();
                }
                const myposition = {
                    x: client.left + client.width / 2 - Tooltip.clientWidth / 2,
                    y: client.top - tooltipDistancePadding,
                };
                if (myposition.x + Tooltip.clientWidth > window.innerWidth) {
                    myposition.x = window.innerWidth - Tooltip.clientWidth - 10;
                }
                if (myposition.x < 0) {
                    myposition.x = 10;
                }
                if (myposition.y < 0) {
                    myposition.y = client.top + client.height;
                }

                Tooltip.style.left = `${myposition.x}px`;
                Tooltip.style.top = `${myposition.y}px`;
            } finally {
                isTooltipTicking = false;
            }
        });
    }, { passive: true });
}
setTimeout(() => {
    if (document.body) {
        setupWebuiTooltips();
    } else {
        document.addEventListener("DOMContentLoaded", setupWebuiTooltips, { once: true });
    }
}, 100);
