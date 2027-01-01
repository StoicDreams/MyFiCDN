/*!
 * Web UI Page Help - https://webui.stoicdreams.com/components#webui-page-help
 * A floating help bubble that opens the page's help in a panel. Both can be dragged anywhere, and the
 * panel leaves the page usable, so it can stay open as a reference. It starts above the footer, or with
 * place="title-bar" on the title bar, left of its icons, or with place="title-bar-center" in the middle of the title
 * bar, as webui-site-search does.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const defaultStorageKey = 'webui-page-help-position';
    // Movement smaller than this is a click, not a drag.
    const dragThreshold = 4;
    const edgeGap = 16;
    const animationMs = 220;
    const minPanelWidth = 240;
    const minPanelHeight = 120;
    const prefersReducedMotion = () => webui.reducedMotion;
    /**
     * A footer bar along the bottom of the window, such as a docked drawer's buttons or what fills the app's bottom slot,
     * so the bubble can sit just above it.
     */
    function findFooter(host) {
        const elements = document.elementsFromPoint(window.innerWidth - edgeGap * 2, window.innerHeight - 1);
        for (const el of elements) {
            if (el === host) continue;
            const footer = el.closest?.('footer, webui-drawer > [slot="footer"], webui-app > [slot="bottom"]');
            if (footer) return footer;
        }
        return null;
    }
    /** The app's title bar, which the bubble sits on with place="title-bar" or "title-bar-center". */
    function findTitleBar() {
        return document.querySelector('webui-app > header, header[slot="header"]');
    }
    /**
     * The title bar's items from its spacer on: its icons and buttons, whose sizes move the bubble. Any of them growing,
     * such as a Sign In button drawn after the bubble was placed, moves those before it without resizing them, and changes
     * the spacer's width.
     */
    function findTitleBarRow(bar, host) {
        const all = [...bar.children].filter(el => el !== host && !el.contains(host));
        const spacer = all.findLastIndex(el => el.localName === 'webui-flex' && el.hasAttribute('grow'));
        return spacer === -1 ? all : all.slice(spacer);
    }
    /**
     * Where the title bar's icons start: the first element after the bar's last spacer (webui-flex grow), or its last
     * element. The bubble sits just left of it, so it never covers the icons.
     */
    function findTitleBarIcons(bar, host) {
        const all = [...bar.children].filter(el => el !== host && !el.contains(host));
        // The spacer itself can be any width, even none, so find it before leaving out what isn't drawn.
        const spacer = all.findLastIndex(el => el.localName === 'webui-flex' && el.hasAttribute('grow'));
        // Leaves out what isn't drawn, and visually hidden text, which is 1 pixel wide.
        const after = all.slice(spacer + 1).filter(isShown);
        if (spacer !== -1 && after.length) return after[0];
        return all.filter(isShown).at(-1) || null;
    }
    /**
     * The room before the title bar's icons: where the title, and anything else before the bar's last spacer, ends on the
     * icons' row, and whether the bar has wrapped, as on a phone, leaving the title on a row of its own. Null when the
     * bar has no spacer.
     */
    function findTitleBarRoom(bar, host, icons) {
        const all = [...bar.children].filter(el => el !== host && !el.contains(host));
        const spacer = all.findLastIndex(el => el.localName === 'webui-flex' && el.hasAttribute('grow'));
        if (spacer === -1) return null;
        const row = icons.getBoundingClientRect();
        const before = all.slice(0, spacer).filter(isShown).map(el => el.getBoundingClientRect());
        const beside = before.filter(rect => rect.bottom > row.top && rect.top < row.bottom);
        return {
            start: Math.max(bar.getBoundingClientRect().left, ...beside.map(rect => rect.right)),
            wrapped: beside.length < before.length,
        };
    }
    /**
     * The last of the title bar's icons when a narrow window has wrapped it to a row below the first one, as a Sign In
     * button does on a phone, or null. The space after it is free for the bubble.
     */
    function findWrappedIcon(bar, host, icons) {
        const last = [...bar.children].filter(el => el !== host && !el.contains(host) && isShown(el)).at(-1);
        return last && last.getBoundingClientRect().top >= icons.getBoundingClientRect().bottom ? last : null;
    }
    /**
     * Where a drawer lies over the page, or null when it doesn't: it's closed, or docked, with the page beside it. One still
     * sliding in counts as there already.
     */
    function findCover(drawer) {
        if (!drawer.classList.contains('open') || drawer.hasAttribute('docked')) return null;
        const { offsetWidth: width, offsetHeight: height } = drawer;
        if (!width || !height) return null;
        const slot = drawer.getAttribute('slot');
        const left = slot === 'right' ? window.innerWidth - width : 0;
        const top = slot === 'bottom' ? window.innerHeight - height : 0;
        return { left, top, right: left + width, bottom: top + height };
    }
    function isShown(el) {
        const rect = el.getBoundingClientRect();
        return rect.width > 1 && rect.height > 1;
    }
    function readSaved(key, fields) {
        try {
            const value = JSON.parse(webui.storage.getItem(key) || 'null');
            if (value && fields.every(field => Number.isFinite(value[field]))) return value;
        } catch (_) {
            // A damaged value falls back to the default.
        }
        return null;
    }
    const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
    const preventSelection = ev => ev.preventDefault();
    /**
     * Stops a drag from selecting text on the page as the pointer passes over it. CSS on the handle alone is not
     * enough, since WebKit only honors the prefixed property and the pointer leaves the handle while dragging.
     */
    function blockSelection() {
        const root = document.documentElement.style;
        const previous = [root.userSelect, root.webkitUserSelect];
        root.userSelect = 'none';
        root.webkitUserSelect = 'none';
        document.addEventListener('selectstart', preventSelection, true);
        window.getSelection?.()?.removeAllRanges();
        return () => {
            root.userSelect = previous[0];
            root.webkitUserSelect = previous[1];
            document.removeEventListener('selectstart', preventSelection, true);
        };
    }
    /** Shows an element in the top layer, which ignores transformed ancestors that would otherwise move it. */
    function showOnTop(el) {
        try {
            if (el.showPopover && !el.matches(':popover-open')) el.showPopover();
        } catch (_) {
            // Without popover support it stays fixed to the window, which is right in most pages.
        }
        el.classList.add('shown');
    }
    function hideFromTop(el) {
        try {
            if (el.hidePopover && el.matches(':popover-open')) el.hidePopover();
        } catch (_) {
            // Already hidden.
        }
        el.classList.remove('shown');
    }
    /**
     * Lets the pointer drag something by a handle. Positions are kept inside the window.
     * onMove receives the new left and top, and onEnd runs once a drag that moved has finished.
     */
    function trackDrag(handle, { getRect, onMove, onEnd, skip }) {
        let drag = null;
        handle.addEventListener('pointerdown', ev => {
            if (ev.button !== 0 || skip?.(ev)) return;
            const rect = getRect();
            drag = { x: ev.clientX, y: ev.clientY, left: rect.left, top: rect.top, width: rect.width, height: rect.height, moved: false, id: ev.pointerId, unblock: blockSelection() };
            handle.setPointerCapture?.(ev.pointerId);
        });
        handle.addEventListener('pointermove', ev => {
            if (!drag || drag.id !== ev.pointerId) return;
            const dx = ev.clientX - drag.x;
            const dy = ev.clientY - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) < dragThreshold) return;
            drag.moved = true;
            const left = clamp(drag.left + dx, 0, Math.max(0, window.innerWidth - drag.width));
            const top = clamp(drag.top + dy, 0, Math.max(0, window.innerHeight - drag.height));
            onMove(left, top, drag);
        });
        const finish = ev => {
            if (!drag || drag.id !== ev.pointerId) return;
            const ended = drag;
            drag = null;
            ended.unblock();
            handle.releasePointerCapture?.(ev.pointerId);
            if (ended.moved) onEnd(ev.type === 'pointerup');
        };
        handle.addEventListener('pointerup', finish);
        handle.addEventListener('pointercancel', finish);
    }
    webui.define("webui-page-help", {
        watchVisibility: false,
        isInput: false,
        preload: 'icon',
        constructor() {
            const t = this;
            t._float = t.template.querySelector('.float');
            t._bubble = t.template.querySelector('button.bubble');
            t._icon = t.template.querySelector('button.bubble webui-icon');
            t._label = t.template.querySelector('button.bubble .label');
            t._panel = t.template.querySelector('.panel');
            t._header = t.template.querySelector('.panel header');
            t._heading = t.template.querySelector('.panel h2');
            t._close = t.template.querySelector('.panel button.close');
            t._slot = t.template.querySelector('slot');
            // The footer can change height, such as when its content wraps.
            // Positions are written in the next frame, since writing them in an observer's callback is reported as a
            // ResizeObserver loop error.
            t._footerObserver = new ResizeObserver(() => requestAnimationFrame(() => t.placeDefault()));
            t._onResize = () => {
                t.placeDefault();
                t.keepInView();
                // A panel still where it opened, under a centered bubble, stays centered.
                if (t.isOpen() && t.isCentered() && t._panel.classList.contains('anchored-top')) t.placePanel();
                t.keepPanelInView();
            };
            // Docking, moving, or closing a drawer changes what is in the corner without resizing the window.
            t._onDrawerMoved = ev => {
                if (ev.target?.localName === 'webui-drawer') t.placeDefault();
            };
            t._drawerObserver = new MutationObserver(() => t.checkDrawers());
            t._drawerSizes = new ResizeObserver(() => requestAnimationFrame(() => t.checkDrawers()));
            trackDrag(t._bubble, {
                getRect: () => t._float.getBoundingClientRect(),
                onMove: (left, top, drag) => {
                    t.classList.add('dragging');
                    t.setPosition(window.innerWidth - left - drag.width, window.innerHeight - top - drag.height);
                },
                onEnd: wasPointerUp => {
                    t.classList.remove('dragging');
                    // A drag ends with a click on the bubble, which should not open it.
                    t._suppressClick = wasPointerUp;
                    const rect = t._float.getBoundingClientRect();
                    t._moved = {
                        right: Math.round(window.innerWidth - rect.right),
                        bottom: Math.round(window.innerHeight - rect.bottom),
                    };
                    webui.storage.setItem(t.getStorageKey(), JSON.stringify(t._moved));
                    t.placeDefault();
                },
            });
            t._bubble.addEventListener('pointerup', () => t.classList.remove('dragging'));
            t._bubble.addEventListener('click', ev => {
                if (t._suppressClick) {
                    t._suppressClick = false;
                    ev.preventDefault();
                    return;
                }
                t.open();
            });
            trackDrag(t._header, {
                getRect: () => t._panel.getBoundingClientRect(),
                skip: ev => !!ev.target.closest?.('button'),
                onMove: (left, top) => {
                    t.classList.add('moving');
                    t.setPanelPlace(left, top);
                },
                onEnd: () => {
                    t.classList.remove('moving');
                    t.savePanel();
                },
            });
            t._panel.querySelectorAll('.resize').forEach(handle => t.trackResize(handle, handle.dataset.edge));
            // Content can finish rendering after the panel opens, and a panel that grows must stay in view.
            t._panelObserver = new ResizeObserver(() => requestAnimationFrame(() => {
                if (!t._resizing && t.isOpen()) t.keepPanelInView();
            }));
            t._panelObserver.observe(t._panel);
            t._panel.addEventListener('keydown', ev => {
                if (ev.key === 'Escape') {
                    ev.stopPropagation();
                    t.close();
                }
            });
            t._close.addEventListener('click', () => t.close());
            t._slot.addEventListener('slotchange', () => t.checkContent());
        },
        attr: ['label', 'heading', 'icon', 'storage-key', 'right', 'bottom', 'place', 'beside'],
        flags: [],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'label':
                    t._label.textContent = value || 'Help';
                    t._bubble.setAttribute('aria-label', value || 'Help');
                    if (!t.getAttribute('heading')) t._heading.textContent = value || 'Help';
                    break;
                case 'heading':
                    t._heading.textContent = value || t.getAttribute('label') || 'Help';
                    break;
                case 'icon':
                    t._icon.setAttribute('icon', value || 'question');
                    break;
                case 'storageKey':
                    t.restorePosition();
                    break;
                case 'right':
                    t._float.style.setProperty('--page-help-right', webui.pxIfNumber(value));
                    break;
                case 'bottom':
                    t._float.style.setProperty('--page-help-bottom', webui.pxIfNumber(value));
                    break;
                case 'place':
                    t._float.classList.toggle('title-bar', t.onTitleBar());
                    if (t.isConnected) t.placeDefault();
                    break;
                case 'beside':
                    if (t.isConnected) t.placeDefault();
                    break;
            }
        },
        connected() {
            const t = this;
            window.addEventListener('resize', t._onResize);
            document.addEventListener('transitionend', t._onDrawerMoved);
            showOnTop(t._float);
            t.restorePosition();
            t.checkContent();
            // The app's footer and title bar can render after this, so look for them again shortly.
            t.placeDefault();
            t._footerTimers = [100, 500, 1500, 3000].map(ms => setTimeout(() => t.placeDefault(), ms));
        },
        reconnected() {
            // Taking it off the page hid the bubble and stopped the listeners, so both start again where it was put.
            this.connected();
        },
        disconnected() {
            const t = this;
            window.removeEventListener('resize', t._onResize);
            document.removeEventListener('transitionend', t._onDrawerMoved);
            (t._footerTimers || []).forEach(clearTimeout);
            t._footerObserver.disconnect();
            t._drawerObserver.disconnect();
            t._drawerSizes.disconnect();
            t._watched = t._drawers = null;
            hideFromTop(t._panel);
            t.classList.remove('open');
        },
        getStorageKey() {
            return this.getAttribute('storage-key') || defaultStorageKey;
        },
        getPanelStorageKey() {
            return `${this.getStorageKey()}-panel`;
        },
        isOpen() {
            return this._panel.classList.contains('shown');
        },
        /** Hides the bubble when there is no help to show. */
        checkContent() {
            const t = this;
            const hasContent = t._slot.assignedNodes().some(node => node.nodeType === Node.ELEMENT_NODE || (node.textContent || '').trim());
            t.classList.toggle('has-content', hasContent);
            t._float.classList.toggle('has-content', hasContent);
        },
        onTitleBar() {
            return ['title-bar', 'title-bar-center'].includes(this.getAttribute('place'));
        },
        /** Whether the bubble is in the middle of the title bar, not beside an element or where a visitor moved it. */
        isCentered() {
            const t = this;
            return t.getAttribute('place') === 'title-bar-center' && !t.getAttribute('beside') && !t._float.classList.contains('placed');
        },
        /** Where the bubble starts until it is moved: above the footer, or on the title bar. */
        placeDefault() {
            const t = this;
            if (t.onTitleBar()) t.placeOnTitleBar();
            else t.placeAboveFooter();
            t.watchDrawers();
            t.checkDrawers();
        },
        /** Watches the page's drawers open, close, dock, and change size. */
        watchDrawers() {
            const t = this;
            const drawers = [...document.querySelectorAll('webui-drawer')];
            if (!t.isConnected || (t._drawers?.length === drawers.length && t._drawers.every((el, i) => el === drawers[i]))) return;
            t._drawerObserver.disconnect();
            t._drawerSizes.disconnect();
            t._drawers = drawers;
            for (const drawer of drawers) {
                t._drawerObserver.observe(drawer, { attributes: true, attributeFilter: ['class', 'docked', 'slot'] });
                t._drawerSizes.observe(drawer);
            }
        },
        /** Hides the bubble while an open drawer that isn't docked lies over its place, since it would float on top of it. */
        checkDrawers() {
            const t = this;
            const bubble = t._float.getBoundingClientRect();
            const covered = (t._drawers || []).some(drawer => {
                const cover = drawer.contains(t) ? null : findCover(drawer);
                return cover && bubble.left < cover.right && bubble.right > cover.left && bubble.top < cover.bottom && bubble.bottom > cover.top;
            });
            t._float.classList.toggle('covered', covered);
        },
        /** Watches what the bubble is placed by, so it follows when that changes size. */
        watchPlacement(elements) {
            const t = this;
            if (t._watched && t._watched.length === elements.length && t._watched.every((el, i) => el === elements[i])) return;
            t._footerObserver.disconnect();
            t._watched = elements;
            elements.forEach(el => el && t._footerObserver.observe(el));
        },
        /**
         * Places the bubble on the title bar: just left of the element `beside` names, such as a site's first menu link,
         * or else just left of the bar's icons, or with place="title-bar-center" in the middle of the bar, moved over only
         * as far as a long title or the icons need. When the `beside` element isn't shown, such as a menu hidden on a narrow
         * screen, the bubble sits at the bar's right end.
         */
        placeOnTitleBar() {
            const t = this;
            const bar = findTitleBar();
            const besideSelector = t.getAttribute('beside');
            const beside = besideSelector ? document.querySelector(besideSelector) : null;
            const besideShown = beside && isShown(beside);
            const icons = bar && !besideSelector ? findTitleBarIcons(bar, t) : null;
            t.watchPlacement([bar, ...(besideSelector ? [beside] : bar ? findTitleBarRow(bar, t) : [])]);
            // The space between the bubble and the element, which a site sets to match its menu's own spacing.
            const gap = parseFloat(getComputedStyle(t).getPropertyValue('--page-help-beside-gap')) || edgeGap;
            let room = Infinity;
            if (besideShown) room = beside.getBoundingClientRect().left - gap - edgeGap / 2;
            const space = icons ? findTitleBarRoom(bar, t, icons) : null;
            const centered = !!space && t.getAttribute('place') === 'title-bar-center';
            const start = space ? space.start + edgeGap / 2 : 0;
            const end = icons ? icons.getBoundingClientRect().left - edgeGap / 2 : 0;
            if (centered) room = end - start;
            // Without room for its label, the bubble keeps only its icon; without room for that, it goes to the bar's
            // right end, or left of its icons.
            const fits = t.fitBubble(room);
            const bubble = t._float.getBoundingClientRect();
            const height = bubble.height || 0;
            let right = edgeGap, bottom = window.innerHeight - edgeGap - height;
            if (besideShown && fits) {
                const rect = beside.getBoundingClientRect();
                bottom = window.innerHeight - (rect.top + rect.height / 2) - height / 2;
                right = window.innerWidth - rect.left + gap;
            } else if (bar) {
                const barRect = bar.getBoundingClientRect();
                // On a wrapped bar the middle is the title, so the bubble goes on the icons' row.
                const row = space?.wrapped ? icons.getBoundingClientRect() : barRect;
                bottom = window.innerHeight - (row.top + row.height / 2) - height / 2;
                right = icons ? window.innerWidth - end : edgeGap;
                if (centered && fits) {
                    const left = clamp(barRect.left + (barRect.width - bubble.width) / 2, start, end - bubble.width);
                    right = window.innerWidth - left - bubble.width;
                }
                // No room between the title and the icons: the end of the icons' second row, when they have one with room.
                const wrapped = space && end - start < bubble.width ? findWrappedIcon(bar, t, icons)?.getBoundingClientRect() : null;
                if (wrapped && barRect.right - wrapped.right >= bubble.width + edgeGap * 2) {
                    bottom = window.innerHeight - (wrapped.top + wrapped.height / 2) - height / 2;
                    right = window.innerWidth - barRect.right + edgeGap;
                }
            }
            // A title bar shorter than the bubble would push it off the top of the window.
            bottom = Math.min(bottom, window.innerHeight - height);
            t._float.style.setProperty('--page-help-title-right', `${Math.max(0, Math.round(right))}px`);
            t._float.style.setProperty('--page-help-title-bottom', `${Math.max(0, Math.round(bottom))}px`);
            if (space && bar) t.avoidTitle(bar.getBoundingClientRect(), start, end, icons.getBoundingClientRect());
        },
        /**
         * A bubble a visitor moved along the title bar keeps its place there, except where this page's title or the bar's
         * icons need it, since titles differ from page to page. The place they chose stays saved.
         */
        avoidTitle(bar, start, end, row) {
            const t = this;
            const { _moved: moved } = t;
            if (!moved || !t._float.classList.contains('placed') || t.classList.contains('dragging')) return;
            const { width, height } = t._float.getBoundingClientRect();
            const top = window.innerHeight - moved.bottom - height;
            // Moved off the bar, or on another row of a wrapped one, it covers nothing here.
            const isOnRow = top < Math.min(bar.bottom, row.bottom) && top + height > Math.max(bar.top, row.top);
            const left = window.innerWidth - moved.right - width;
            const free = isOnRow && end - start >= width ? clamp(left, start, end - width) : left;
            t._float.style.right = `${Math.round(window.innerWidth - free - width)}px`;
        },
        /** Shows the bubble's label only when it fits the room given. Returns whether the bubble fits at all. */
        fitBubble(room) {
            const t = this;
            t._float.classList.remove('compact');
            if (!Number.isFinite(room)) return true;
            if (t._float.getBoundingClientRect().width <= room) return true;
            t._float.classList.add('compact');
            return t._float.getBoundingClientRect().width <= room;
        },
        placeAboveFooter() {
            const t = this;
            const footer = findFooter(t);
            t.watchPlacement([footer]);
            const footerTop = footer ? footer.getBoundingClientRect().top : window.innerHeight;
            t._float.style.setProperty('--page-help-footer', `${Math.max(0, Math.round(window.innerHeight - footerTop))}px`);
        },
        restorePosition() {
            const t = this;
            const saved = readSaved(t.getStorageKey(), ['right', 'bottom']);
            if (!saved) return;
            t._moved = saved;
            t.setPosition(saved.right, saved.bottom);
            requestAnimationFrame(() => {
                t.keepInView();
                t.placeDefault();
            });
        },
        /** Positions the bubble by distance from the right and bottom, so it keeps its corner as the window resizes. */
        setPosition(right, bottom) {
            const t = this;
            t._float.style.right = `${Math.round(right)}px`;
            t._float.style.bottom = `${Math.round(bottom)}px`;
            t._float.classList.add('placed');
        },
        keepInView() {
            const t = this;
            if (!t._float.classList.contains('placed')) return;
            const rect = t._float.getBoundingClientRect();
            if (!rect.width) return;
            const right = clamp(window.innerWidth - rect.right, 0, Math.max(0, window.innerWidth - rect.width));
            const bottom = clamp(window.innerHeight - rect.bottom, 0, Math.max(0, window.innerHeight - rect.height));
            if (Math.round(right) !== Math.round(window.innerWidth - rect.right) || Math.round(bottom) !== Math.round(window.innerHeight - rect.bottom)) {
                t.setPosition(right, bottom);
            }
        },
        /** Forgets where the bubble and panel were moved, and the panel's size. */
        resetPosition() {
            const t = this;
            t._moved = null;
            webui.storage.removeItem(t.getStorageKey());
            webui.storage.removeItem(t.getPanelStorageKey());
            ['right', 'bottom'].forEach(side => t._float.style.removeProperty(side));
            ['left', 'top', 'right', 'bottom', 'width', 'height', 'max-height'].forEach(prop => t._panel.style.removeProperty(prop));
            t._panel.classList.remove('anchored', 'anchored-top');
            t._float.classList.remove('placed');
            t.placeDefault();
            if (t.isOpen()) t.placePanel();
        },
        setPanelPlace(left, top) {
            const t = this;
            t._panel.classList.remove('anchored', 'anchored-top');
            ['right', 'bottom', 'max-height'].forEach(prop => t._panel.style.removeProperty(prop));
            // A panel against the right or bottom edge rounds down, so a fractional size never passes the edge.
            const rect = t._panel.getBoundingClientRect();
            left = Math.min(Math.round(left), Math.floor(window.innerWidth - rect.width));
            top = Math.min(Math.round(top), Math.floor(window.innerHeight - rect.height));
            t._panel.style.left = `${Math.max(0, left)}px`;
            t._panel.style.top = `${Math.max(0, top)}px`;
        },
        /**
         * Places the panel by its bottom right corner, so content that renders after it opens grows it up and to
         * the left, never out of the window.
         */
        anchorPanel(right, bottom) {
            const t = this;
            right = Math.max(0, Math.round(right));
            bottom = Math.max(0, Math.round(bottom));
            t._panel.classList.remove('anchored-top');
            t._panel.classList.add('anchored');
            t._panel.style.left = 'auto';
            t._panel.style.top = 'auto';
            t._panel.style.right = `${right}px`;
            t._panel.style.bottom = `${bottom}px`;
            t._panel.style.maxHeight = `${Math.max(minPanelHeight, window.innerHeight - bottom - edgeGap)}px`;
        },
        /**
         * Places the panel by its top right corner, for a bubble near the top of the window, so the panel opens
         * downward and content that renders later grows it down and to the left.
         */
        anchorPanelTop(right, top) {
            const t = this;
            right = Math.max(0, Math.round(right));
            top = Math.max(0, Math.round(top));
            t._panel.classList.remove('anchored');
            t._panel.classList.add('anchored-top');
            t._panel.style.left = 'auto';
            t._panel.style.bottom = 'auto';
            t._panel.style.right = `${right}px`;
            t._panel.style.top = `${top}px`;
            t._panel.style.maxHeight = `${Math.max(minPanelHeight, window.innerHeight - top - edgeGap)}px`;
        },
        /** Lets a handle on an edge or corner resize the panel, keeping the opposite edges where they are. */
        trackResize(handle, edge) {
            const t = this;
            let from = null;
            handle.addEventListener('pointerdown', ev => {
                if (ev.button !== 0) return;
                ev.preventDefault();
                ev.stopPropagation();
                const rect = t._panel.getBoundingClientRect();
                // The size is set from here on, so the panel no longer follows its content or its bottom corner.
                t.setPanelPlace(rect.left, rect.top);
                t._panel.style.width = `${Math.round(rect.width)}px`;
                t._panel.style.height = `${Math.round(rect.height)}px`;
                from = { x: ev.clientX, y: ev.clientY, rect, id: ev.pointerId, moved: false, unblock: blockSelection() };
                t._resizing = true;
                t.classList.add('resizing');
                handle.setPointerCapture?.(ev.pointerId);
            });
            handle.addEventListener('pointermove', ev => {
                if (!from || ev.pointerId !== from.id) return;
                const dx = ev.clientX - from.x;
                const dy = ev.clientY - from.y;
                if (!dx && !dy) return;
                from.moved = true;
                const r = from.rect;
                let { left, top, right, bottom } = r;
                if (edge.includes('w')) left = clamp(r.left + dx, 0, r.right - minPanelWidth);
                if (edge.includes('e')) right = clamp(r.right + dx, r.left + minPanelWidth, window.innerWidth);
                if (edge.includes('n')) top = clamp(r.top + dy, 0, r.bottom - minPanelHeight);
                if (edge.includes('s')) bottom = clamp(r.bottom + dy, r.top + minPanelHeight, window.innerHeight);
                t.setPanelPlace(left, top);
                t._panel.style.width = `${Math.round(right - left)}px`;
                t._panel.style.height = `${Math.round(bottom - top)}px`;
            });
            const finish = ev => {
                if (!from || ev.pointerId !== from.id) return;
                const ended = from;
                from = null;
                t._resizing = false;
                t.classList.remove('resizing');
                ended.unblock();
                handle.releasePointerCapture?.(ev.pointerId);
                if (ended.moved) {
                    t.keepPanelInView();
                    t.savePanel();
                }
            };
            handle.addEventListener('pointerup', finish);
            handle.addEventListener('pointercancel', finish);
        },
        /** Opens the panel where it was left, or else with its corner at the bubble's corner, or centered on a centered bubble. */
        placePanel() {
            const t = this;
            const saved = readSaved(t.getPanelStorageKey(), ['left', 'top']);
            if (saved && Number.isFinite(saved.width) && Number.isFinite(saved.height)) {
                t._panel.style.width = `${Math.max(minPanelWidth, saved.width)}px`;
                t._panel.style.height = `${Math.max(minPanelHeight, saved.height)}px`;
            }
            if (saved) {
                t.setPanelPlace(saved.left, saved.top);
            } else {
                const bubble = t._float.getBoundingClientRect();
                if (t.isCentered()) {
                    t.anchorPanelTop(window.innerWidth - (bubble.left + bubble.width / 2 + t._panel.offsetWidth / 2), bubble.top);
                } else if (bubble.top + bubble.height / 2 < window.innerHeight / 2) {
                    t.anchorPanelTop(window.innerWidth - bubble.right, bubble.top);
                } else {
                    t.anchorPanel(window.innerWidth - bubble.right, window.innerHeight - bubble.bottom);
                }
            }
            t.keepPanelInView();
        },
        /** Keeps the panel inside the window, shrinking it when the window is smaller than the panel. */
        keepPanelInView() {
            const t = this;
            // While the panel animates, its measured box is shrunk and moved toward the bubble, so check once it ends.
            if (!t.isOpen() || t._animating) return;
            if (t._panel.classList.contains('anchored')) {
                // The space above the corner changes with the window.
                const bottom = parseFloat(t._panel.style.bottom) || 0;
                t._panel.style.maxHeight = `${Math.max(minPanelHeight, window.innerHeight - bottom - edgeGap)}px`;
            } else if (t._panel.classList.contains('anchored-top')) {
                const top = parseFloat(t._panel.style.top) || 0;
                t._panel.style.maxHeight = `${Math.max(minPanelHeight, window.innerHeight - top - edgeGap)}px`;
            }
            let rect = t._panel.getBoundingClientRect();
            if (!rect.width) return;
            if (rect.width > window.innerWidth) t._panel.style.width = `${Math.max(minPanelWidth, window.innerWidth)}px`;
            if (rect.height > window.innerHeight) t._panel.style.height = `${Math.max(minPanelHeight, window.innerHeight)}px`;
            rect = t._panel.getBoundingClientRect();
            // A panel held by its corner keeps it while it fits in the window.
            if ((t._panel.classList.contains('anchored') || t._panel.classList.contains('anchored-top')) && rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight) return;
            t.setPanelPlace(
                clamp(rect.left, 0, Math.max(0, window.innerWidth - rect.width)),
                clamp(rect.top, 0, Math.max(0, window.innerHeight - rect.height)));
        },
        savePanel() {
            const t = this;
            const rect = t._panel.getBoundingClientRect();
            const value = { left: Math.round(rect.left), top: Math.round(rect.top) };
            // Only a size the user chose is kept, so content can still decide the size until then.
            if (t._panel.style.width && t._panel.style.height) {
                value.width = Math.round(rect.width);
                value.height = Math.round(rect.height);
            }
            webui.storage.setItem(t.getPanelStorageKey(), JSON.stringify(value));
        },
        /** Grows the panel out of the bubble, or shrinks it back into it. */
        animateFromBubble(reverse) {
            const t = this;
            if (prefersReducedMotion() || typeof t._panel.animate !== 'function') return Promise.resolve();
            const bubble = t._bubble.getBoundingClientRect();
            const panel = t._panel.getBoundingClientRect();
            if (!panel.width || !panel.height) return Promise.resolve();
            const dx = (bubble.left + bubble.width / 2) - (panel.left + panel.width / 2);
            const dy = (bubble.top + bubble.height / 2) - (panel.top + panel.height / 2);
            const scale = Math.max(0.05, Math.min(bubble.width / panel.width, bubble.height / panel.height));
            const small = { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0 };
            const full = { transform: 'translate(0, 0) scale(1)', opacity: 1 };
            const animation = t._panel.animate(reverse ? [full, small] : [small, full], { duration: animationMs, easing: 'ease-out' });
            t._animating = true;
            return animation.finished.catch(() => { }).then(() => { t._animating = false; });
        },
        open() {
            const t = this;
            if (t.isOpen()) return;
            t._closing = false;
            showOnTop(t._panel);
            t.placePanel();
            t.classList.add('open');
            t._close.focus({ preventScroll: true });
            t.dispatchEvent(new CustomEvent('page-help-open', { bubbles: true, composed: true }));
            // Content can render during the animation, which keeps the panel in view only once it ends.
            t.animateFromBubble(false).then(() => t.keepPanelInView());
        },
        async close() {
            const t = this;
            if (!t.isOpen() || t._closing) return;
            t._closing = true;
            // Only take focus back when it was in the panel, so closing never pulls focus from the page.
            const hadFocus = t.shadowRoot?.activeElement && t._panel.contains(t.shadowRoot.activeElement);
            await t.animateFromBubble(true);
            hideFromTop(t._panel);
            t.classList.remove('open');
            t._closing = false;
            t.dispatchEvent(new CustomEvent('page-help-close', { bubbles: true, composed: true }));
            if (hadFocus) t._bubble.focus({ preventScroll: true });
        },
        toggle() {
            return this.isOpen() ? this.close() : this.open();
        },
        shadowTemplate: `
<div class="float" popover="manual">
<button type="button" class="bubble" part="bubble" aria-haspopup="dialog" aria-label="Help">
<webui-icon icon="question"></webui-icon>
<span class="label">Help</span>
</button>
</div>
<section class="panel" part="panel" popover="manual" role="dialog" aria-modal="false" aria-labelledby="page-help-heading">
<header title="Drag to move">
<h2 id="page-help-heading">Help</h2>
<button type="button" class="close" aria-label="Close help"><webui-icon icon="xmark"></webui-icon></button>
</header>
<div class="body"><slot></slot></div>
<div class="resize" data-edge="n" aria-hidden="true"></div>
<div class="resize" data-edge="s" aria-hidden="true"></div>
<div class="resize" data-edge="e" aria-hidden="true"></div>
<div class="resize" data-edge="w" aria-hidden="true"></div>
<div class="resize" data-edge="nw" aria-hidden="true"></div>
<div class="resize" data-edge="ne" aria-hidden="true"></div>
<div class="resize" data-edge="sw" aria-hidden="true"></div>
<div class="resize" data-edge="se" title="Drag to resize" aria-hidden="true"></div>
</section>
<style type="text/css">
:host {
display: contents;
--theme-color: var(--color-title, #1878af);
--theme-color-offset: var(--color-title-offset, white);
}
.float,
.panel {
position: fixed;
inset: auto;
margin: 0;
color: inherit;
}
.float {
z-index: 90;
right: var(--page-help-right, ${edgeGap}px);
bottom: calc(var(--page-help-footer, 0px) + var(--page-help-bottom, ${edgeGap}px));
padding: 0;
border: none;
overflow: visible;
background: none;
}
.float.title-bar {
right: var(--page-help-title-right, ${edgeGap}px);
bottom: var(--page-help-title-bottom, auto);
}
.float:not(.has-content) {
display: none;
}
.float.covered {
visibility: hidden;
}
button {
font: inherit;
color: inherit;
cursor: pointer;
border: none;
}
.bubble {
display: inline-flex;
align-items: center;
gap: 0.4em;
padding: 0.5em 0.9em;
border-radius: 2em;
background-color: var(--theme-color);
color: var(--theme-color-offset);
box-shadow: var(--shadow-float, 0 2px 8px rgb(0 0 0 / 45%));
touch-action: none;
-webkit-user-select: none;
user-select: none;
transition: opacity 150ms, transform 150ms;
}
/* The icon draws in the bubble's text color, so a site that restyles the bubble through ::part(bubble) restyles both. */
.bubble webui-icon {
--theme-color-offset: currentColor;
}
.bubble:hover {
transform: scale(1.05);
}
.bubble:focus-visible {
outline: 2px solid var(--theme-color-offset);
outline-offset: 2px;
}
:host(.dragging) .bubble {
cursor: grabbing;
transform: scale(1.05);
}
:host(.open) .bubble {
opacity: 0;
pointer-events: none;
}
.panel {
z-index: 91;
display: none;
flex-direction: column;
left: 0;
top: 0;
padding: 0;
border: none;
border-radius: var(--corners, 6px);
width: var(--page-help-width, min(600px, calc(100vw - ${edgeGap * 2}px)));
height: auto;
max-height: calc(100vh - ${edgeGap * 2}px);
min-width: ${minPanelWidth}px;
min-height: ${minPanelHeight}px;
background-color: var(--color-background, #fff);
color: var(--color-background-offset, #000);
box-shadow: var(--shadow-panel, 0 8px 30px rgb(0 0 0 / 50%));
overflow: hidden;
}
.panel.shown {
display: flex;
}
header {
display: flex;
align-items: center;
gap: var(--padding, 0.5em);
padding: var(--padding, 0.5em) calc(2 * var(--padding, 0.5em));
background-color: var(--theme-color);
color: var(--theme-color-offset);
cursor: grab;
touch-action: none;
-webkit-user-select: none;
user-select: none;
}
:host(.moving) header {
cursor: grabbing;
}
h2 {
flex: 1;
margin: 0;
font-size: 1.2em;
}
.close {
display: inline-flex;
padding: 0.25em 0.5em;
background: none;
border-radius: var(--corners, 4px);
}
.close:hover,
.close:focus-visible {
background-color: rgb(0 0 0 / 20%);
}
.body {
flex: 1;
overflow: auto;
padding: calc(2 * var(--padding, 0.5em));
min-height: 0;
}
.resize {
position: absolute;
z-index: 1;
touch-action: none;
}
.resize[data-edge="n"], .resize[data-edge="s"] { left: 12px; right: 12px; height: 6px; cursor: ns-resize; }
.resize[data-edge="e"], .resize[data-edge="w"] { top: 12px; bottom: 12px; width: 6px; cursor: ew-resize; }
.resize[data-edge="n"] { top: 0; }
.resize[data-edge="s"] { bottom: 0; }
.resize[data-edge="e"] { right: 0; }
.resize[data-edge="w"] { left: 0; }
.resize[data-edge="nw"], .resize[data-edge="ne"], .resize[data-edge="sw"], .resize[data-edge="se"] { width: 14px; height: 14px; }
.resize[data-edge="nw"] { left: 0; top: 0; cursor: nwse-resize; }
.resize[data-edge="ne"] { right: 0; top: 0; cursor: nesw-resize; }
.resize[data-edge="sw"] { left: 0; bottom: 0; cursor: nesw-resize; }
.resize[data-edge="se"] {
right: 0;
bottom: 0;
cursor: nwse-resize;
/* A grip, so the panel looks resizable. */
background: linear-gradient(135deg, transparent 0 55%, currentColor 55% 62%, transparent 62% 72%, currentColor 72% 79%, transparent 79%);
opacity: 0.6;
}
:host(.resizing) .resize[data-edge="se"] {
opacity: 1;
}
/* Without room for its label, the bubble keeps only its icon; it still has its name for screen readers. */
.float.compact .bubble {
padding: 0.5em;
}
.float.compact .label {
display: none;
}
/* On a narrow title bar the bubble keeps only its icon, so it covers less of the title. */
@media (max-width: 600px) {
.float.title-bar .bubble {
padding: 0.5em;
}
.float.title-bar .label {
display: none;
}
}
@media (prefers-reduced-motion: reduce) {
.bubble {
transition: none;
}
}
</style>
`
    });
}
