/*!
 * Web UI Select - https://webui.stoicdreams.com/components#webui-select
 * A field like webui-dropdown that opens its options as a grid of square tiles in a panel by the field, each with an icon.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2026 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const SVG = 'http://www.w3.org/2000/svg';
    /** Options at which the panel adds a field to filter them. */
    const FILTER_FROM = 13;
    /** The theme colors a tile without an icon is drawn in. Each name picks a pair, so tiles tell apart. */
    const MONOGRAM_COLORS = ['primary', 'secondary', 'tertiary', 'info', 'success', 'title', 'active'];

    // Reads options the way webui-dropdown does: an array, JSON, or "Display|id, Other|id2".
    function extractOptions(options) {
        if (options === undefined || options === null || options === '') return [];
        if (typeof options === 'string') {
            try {
                const items = JSON.parse(options);
                return Array.isArray(items) ? items : [];
            } catch {
                return options.split(',').map(item => {
                    item = item.trim();
                    const parts = item.indexOf('|') !== -1 ? item.split('|') : item.split(':');
                    return parts.length === 2 ? { id: parts[1], display: parts[0] } : { id: item, display: item };
                }).filter(item => item.id !== '');
            }
        }
        return Array.isArray(options) ? options : [];
    }

    function hashOf(text) {
        let hash = 0;
        for (const char of `${text}`) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
        return hash;
    }

    /** One or two letters for a name: the first letters of its first two words, or of the one word. */
    function initialsOf(name) {
        const words = `${name}`.trim().split(/[\s_\-./]+/).filter(Boolean);
        if (!words.length) return '?';
        const letters = words.length > 1 ? [words[0], words[1]].map(word => [...word][0]) : [...words[0]].slice(0, 2);
        return letters.join('').toUpperCase();
    }

    function svgElement(name, attributes = {}) {
        const element = document.createElementNS(SVG, name);
        Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
        return element;
    }

    let monogramCount = 0;
    /**
     * The picture a tile shows when its option has no icon: a monogram. A rounded square in a soft gradient between
     * two theme colors, with a light pattern and a sheen across the top, and the option's initials in the first
     * color's offset, so they read in light and dark themes alike. The name picks the colors and the pattern.
     */
    function fallbackIcon(name) {
        const hash = hashOf(name);
        const base = MONOGRAM_COLORS[hash % MONOGRAM_COLORS.length];
        const blend = MONOGRAM_COLORS[(hash >>> 3) % MONOGRAM_COLORS.length === hash % MONOGRAM_COLORS.length
            ? (hash + 1) % MONOGRAM_COLORS.length
            : (hash >>> 3) % MONOGRAM_COLORS.length];
        // Ids are only unique within a document or shadow root, and several of these share one.
        const id = `webui-monogram-${++monogramCount}`;
        const svg = svgElement('svg', { viewBox: '0 0 100 100', class: 'fallback', 'aria-hidden': 'true', focusable: 'false' });
        const defs = svgElement('defs');
        const gradient = svgElement('linearGradient', { id: `${id}-fill`, x1: 0, y1: 0, x2: 1, y2: 1 });
        const from = svgElement('stop', { offset: '0' });
        from.style.stopColor = `var(--color-${base})`;
        const to = svgElement('stop', { offset: '1' });
        // Mostly the base color, so its offset still reads on the far corner.
        to.style.stopColor = `color-mix(in srgb, var(--color-${base}) 55%, var(--color-${blend}))`;
        gradient.append(from, to);
        const sheen = svgElement('linearGradient', { id: `${id}-sheen`, x1: 0, y1: 0, x2: 0, y2: 1 });
        sheen.append(
            svgElement('stop', { offset: '0', 'stop-color': '#ffffff', 'stop-opacity': '0.28' }),
            svgElement('stop', { offset: '0.55', 'stop-color': '#ffffff', 'stop-opacity': '0' }),
        );
        const clip = svgElement('clipPath', { id: `${id}-clip` });
        clip.append(svgElement('rect', { x: 0, y: 0, width: 100, height: 100, rx: 24 }));
        defs.append(gradient, sheen, clip);
        svg.append(defs);
        const art = svgElement('g', { 'clip-path': `url(#${id}-clip)` });
        art.append(svgElement('rect', { x: 0, y: 0, width: 100, height: 100, fill: `url(#${id}-fill)` }));
        const ink = `var(--color-${base}-offset)`;
        const pattern = svgElement('g', { fill: 'none', stroke: ink, 'stroke-opacity': '0.16', 'stroke-width': 6 });
        switch ((hash >>> 6) % 4) {
            case 0:
                // A wide arc rising from a corner, and a ring beside it.
                pattern.append(svgElement('circle', { cx: 100, cy: 104, r: 46 }), svgElement('circle', { cx: 18, cy: 20, r: 9 }));
                break;
            case 1:
                // Diagonal bands.
                [-20, 15, 50].forEach(offset => pattern.append(svgElement('path', { d: `M${offset} 100 L${offset + 60} 0`, 'stroke-width': 9 })));
                break;
            case 2:
                // A large soft circle, filled.
                pattern.setAttribute('stroke', 'none');
                pattern.append(svgElement('circle', { cx: 82, cy: 16, r: 34, fill: ink, 'fill-opacity': '0.12' }));
                pattern.append(svgElement('circle', { cx: 8, cy: 96, r: 22, fill: ink, 'fill-opacity': '0.08' }));
                break;
            default:
                // A grid of dots.
                pattern.setAttribute('stroke', 'none');
                for (let x = 12; x < 100; x += 19) {
                    for (let y = 12; y < 100; y += 19) pattern.append(svgElement('circle', { cx: x, cy: y, r: 2.6, fill: ink, 'fill-opacity': '0.16' }));
                }
        }
        art.append(pattern, svgElement('rect', { x: 0, y: 0, width: 100, height: 100, fill: `url(#${id}-sheen)` }));
        svg.append(art);
        svg.append(svgElement('rect', { x: 0.75, y: 0.75, width: 98.5, height: 98.5, rx: 23.5, fill: 'none', stroke: ink, 'stroke-opacity': '0.18', 'stroke-width': 1.5 }));
        const initials = initialsOf(name);
        const text = svgElement('text', {
            x: 50, y: 50, 'text-anchor': 'middle', 'dominant-baseline': 'central',
            'font-size': initials.length > 1 ? 38 : 46, 'font-weight': 700, 'letter-spacing': initials.length > 1 ? 1 : 0,
            'font-family': 'var(--font-family-display, var(--typography-family, system-ui, sans-serif))',
        });
        text.style.fill = ink;
        // Text, never markup: names come from data.
        text.textContent = initials;
        svg.append(text);
        return svg;
    }

    /** An option's badge: markup the page supplies, such as counts, shown beside its name. */
    function badgeFor(option) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.innerHTML = option.badge;
        return badge;
    }

    /** An option's picture: its image, its icon, or else the drawn monogram. */
    function iconFor(option, size) {
        if (option.image) {
            const image = document.createElement('img');
            image.className = 'image';
            image.alt = '';
            image.decoding = 'async';
            image.loading = 'lazy';
            image.src = option.image;
            // An image that can't load shows the monogram instead.
            image.addEventListener('error', () => image.replaceWith(fallbackIcon(option.display)), { once: true });
            return image;
        }
        if (option.icon) {
            const icon = document.createElement('webui-icon');
            icon.setAttribute('icon', option.icon);
            icon.setAttribute('aria-hidden', 'true');
            if (size) icon.style.fontSize = size;
            return icon;
        }
        return fallbackIcon(option.display);
    }

    const panelStyles = `
.panel {
display:none;
position:fixed;
inset:auto;
margin:0;
padding:var(--select-gap);
box-sizing:border-box;
max-width:calc(100vw - 16px);
overflow:hidden;
flex-direction:column;
gap:var(--select-gap);
border:1px solid var(--tile-border);
border-radius:calc(var(--corners, 6px) * 2);
box-shadow:var(--shadow-popup, 0 8px 28px rgb(0 0 0 / 35%));
background-color:var(--color-background, #222);
color:var(--tile-text);
z-index:1000;
--select-gap:0.6em;
--select-item-size:var(--webui-select-item-size, 7.5em);
--tile-surface:color-mix(in srgb, var(--color-background-offset, #fff) 6%, var(--color-background, #222));
--tile-border:color-mix(in srgb, var(--color-background-offset, #fff) 14%, transparent);
--tile-text:var(--color-background-offset, #fff);
--tile-accent:var(--color-active, #2f7);
--tile-accent-offset:var(--color-active-offset, #000);
}
.panel.open {
display:flex;
}
.filter {
display:block;
flex:0 0 auto;
box-sizing:border-box;
width:100%;
padding:0.55em 0.85em;
font:inherit;
color:var(--color-field-offset, black);
background-color:var(--color-field, white);
border:1px solid var(--tile-border);
border-radius:999px;
}
.filter:focus-visible {
outline:var(--focus-outline, 2px solid currentColor);
outline-offset:var(--focus-offset, 2px);
}
.grid {
display:grid;
grid-template-columns:repeat(var(--select-columns, 4), var(--select-item-size));
/* Rows as tall as the square tiles. Left to size themselves, rows in a grid that scrolls shrink below the tiles
once there are more than fit, and the tiles pile over each other, hiding their names. */
grid-auto-rows:var(--select-item-size);
gap:var(--select-gap);
min-height:0;
overflow:auto;
overscroll-behavior:contain;
/* Room for a tile's focus ring and lift, so they are never cut off. */
padding:4px;
margin:-4px;
}
.tile {
position:relative;
display:flex;
flex-direction:column;
align-items:center;
justify-content:center;
gap:0.55em;
aspect-ratio:1;
min-width:0;
padding:0.75em 0.6em 0.6em;
box-sizing:border-box;
font:inherit;
text-align:center;
cursor:pointer;
color:var(--tile-text);
background-color:var(--tile-surface);
border:1px solid var(--tile-border);
border-radius:calc(var(--corners, 6px) * 2);
box-shadow:0 1px 2px rgb(0 0 0 / 18%);
transition:transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease, background-color 140ms ease;
}
.tile:hover {
transform:translateY(-2px);
border-color:color-mix(in srgb, var(--color-title, currentColor) 70%, transparent);
background-color:color-mix(in srgb, var(--color-title, #fff) 8%, var(--tile-surface));
box-shadow:0 6px 16px rgb(0 0 0 / 24%);
}
.tile[aria-selected="true"] {
border-color:var(--tile-accent);
background-color:color-mix(in srgb, var(--tile-accent) 12%, var(--tile-surface));
box-shadow:0 0 0 1px var(--tile-accent), 0 6px 16px rgb(0 0 0 / 20%);
}
.tile:focus-visible {
outline:var(--focus-outline, 2px solid currentColor);
outline-offset:var(--focus-offset, 3px);
}
.tile[hidden] {
display:none;
}
/* A check in the top-left corner marks each chosen tile, leaving the top-right for its badge. */
.check {
position:absolute;
top:0.45em;
left:0.45em;
display:none;
width:1.35em;
height:1.35em;
border-radius:50%;
background-color:var(--tile-accent);
color:var(--tile-accent-offset);
box-shadow:0 1px 3px rgb(0 0 0 / 30%);
}
.check svg {
width:100%;
height:100%;
}
.tile[aria-selected="true"] .check {
display:block;
}
/* A chosen tile's badge keeps clear of its check. */
.tile[aria-selected="true"] .badge {
max-width:calc(100% - 2.2em);
}
/* Every picture is the same size, whatever its name or badge, so the icons line up across the grid. */
.picture {
display:flex;
align-items:center;
justify-content:center;
flex:0 0 auto;
width:48%;
max-width:4.5em;
aspect-ratio:1;
}
/* A picture option's image is often a wide photo, so it takes the tile's whole width above the name, rather than
the icon's square, where it would be too small to make out. */
.picture:has(> img) {
width:100%;
max-width:none;
flex:1 1 auto;
min-height:0;
aspect-ratio:auto;
}
.picture img {
width:100%;
height:100%;
object-fit:contain;
filter:drop-shadow(0 2px 4px rgb(0 0 0 / 22%));
}
.picture svg {
width:100%;
height:auto;
max-height:100%;
filter:drop-shadow(0 2px 4px rgb(0 0 0 / 22%));
}
.picture webui-icon {
font-size:2.8em;
color:var(--color-title, currentColor);
}
/* A tile's badge sits in its top-right corner, as a count does on an icon. Its tile's picture is smaller and its
content sits at the bottom, so the badge has the top to itself and never covers the picture or the chosen check. */
.tile:has(> .badge) {
justify-content:flex-end;
gap:0.35em;
}
.tile:has(> .badge) .picture {
flex:0 0 auto;
width:36%;
min-height:auto;
aspect-ratio:1;
}
.tile .badge {
position:absolute;
top:0.3em;
right:0.3em;
z-index:1;
display:inline-flex;
flex-wrap:wrap;
align-items:center;
justify-content:flex-end;
gap:0.2em;
max-width:calc(100% - 0.6em);
padding:0.2em 0.4em;
box-sizing:border-box;
font-size:0.8em;
line-height:1;
border-radius:999px;
background-color:color-mix(in srgb, var(--tile-surface) 80%, black);
border:1px solid var(--tile-border);
box-shadow:0 1px 3px rgb(0 0 0 / 25%);
}
.name {
display:-webkit-box;
-webkit-line-clamp:2;
-webkit-box-orient:vertical;
max-width:100%;
overflow:hidden;
line-height:1.2;
/* Room for two lines, so a one line name sits where a two line one starts. */
min-height:2.4em;
font-size:0.85em;
font-weight:600;
overflow-wrap:anywhere;
}
@media (prefers-reduced-motion: reduce) {
.tile {
transition:none;
}
.tile:hover {
transform:none;
}
}
`;

    webui.define('webui-select', {
        preload: 'icon',
        isInput: true,
        constructor() {
            const t = this;
            t._options = [];
            t._selected = [];
            t._tiles = [];
            t._forLabel = t.template.querySelector('label');
            t._label = t.template.querySelector('slot[name="label"]');
            t._picker = t.template.querySelector('button');
            t._picked = t._picker.querySelector('.picked');
            t._startIcon = t.template.querySelector('webui-icon.start');
            t._midIcon = t.template.querySelector('webui-icon.mid');
            t._endIcon = t.template.querySelector('webui-icon.end');
            t._panel = t.template.querySelector('.panel');
            t._grid = t._panel.querySelector('.grid');
            t._picker.addEventListener('click', () => (t.isOpen() ? t.close() : t.open()));
            t._picker.addEventListener('keydown', ev => {
                if (['ArrowDown', 'ArrowUp'].includes(ev.key)) {
                    ev.preventDefault();
                    t.open();
                }
            });
            t._grid.addEventListener('keydown', ev => t.onGridKey(ev, t._tiles, t._grid));
            t._panel.addEventListener('keydown', ev => {
                if (ev.key !== 'Escape') return;
                ev.preventDefault();
                ev.stopPropagation();
                t.close(true);
            });
            // Focus leaving the panel and the field, such as with Tab, closes it as a click elsewhere does.
            t._panel.addEventListener('focusout', ev => {
                if (ev.relatedTarget && !ev.composedPath().includes(t) && !t.contains(ev.relatedTarget) && !t.shadowRoot.contains(ev.relatedTarget)) t.close();
            });
            t._onOutside = ev => {
                if (!ev.composedPath().includes(t)) t.close();
            };
            t._onMove = () => {
                if (t._moveFrame) return;
                t._moveFrame = requestAnimationFrame(() => {
                    t._moveFrame = 0;
                    t.place();
                });
            };
        },
        flags: ['multiple', 'disabled', 'icon-only'],
        attr: ['icon', 'start-icon', 'mid-icon', 'end-icon', 'label', 'stack', 'value', 'options', 'title', 'item-size', 'placeholder'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'options':
                    t.setOptions(value);
                    break;
                case 'label':
                    t._label.innerHTML = value || '';
                    t._forLabel.classList.toggle('hide', !value);
                    t.nameField();
                    break;
                case 'title':
                    t.nameField();
                    break;
                case 'startIcon':
                case 'icon':
                    webui.setOrRemoveAttribute(t._startIcon, 'icon', value);
                    break;
                case 'midIcon':
                    webui.setOrRemoveAttribute(t._midIcon, 'icon', value);
                    break;
                case 'endIcon':
                    webui.setOrRemoveAttribute(t._endIcon, 'icon', value);
                    break;
                case 'value':
                    t.setValue(value);
                    break;
                case 'itemSize':
                    t.style.setProperty('--webui-select-item-size', webui.pxIfNumber(value));
                    break;
                case 'placeholder':
                    t.renderPicked();
                    break;
                case 'disabled':
                    t._picker.disabled = !!value;
                    if (value) t.setAttribute('aria-disabled', 'true');
                    else t.removeAttribute('aria-disabled');
                    break;
                case 'iconOnly':
                    t.renderPicked();
                    break;
                case 'multiple':
                    t.setValue(t._selected);
                    break;
            }
        },
        connected() {
            const t = this;
            const id = webui.uuid();
            t._picker.id = `${id}-picker`;
            t._forLabel.setAttribute('for', t._picker.id);
            t.nameField();
            if (t._pendingValue !== undefined) t.setValue(t._pendingValue);
            else t.renderPicked();
        },
        disconnected() {
            this.close();
        },
        /** The field's name for screen readers: its label, or without one the host's aria-label or title. */
        nameField() {
            const t = this;
            const label = (t._label.textContent || '').trim();
            const fallback = label ? '' : (t.getAttribute('aria-label') || t.getAttribute('title') || '').trim();
            if (fallback) t._picker.setAttribute('aria-label', fallback);
            else t._picker.removeAttribute('aria-label');
        },
        options(options) {
            this.setOptions(options);
        },
        /**
         * Sets the options: an array of strings or of objects with id (or value), display, icon, and title, as JSON, or
         * as "Display|id, Other|id2". data-id, data-display, data-icon, and data-title name other fields to read. An
         * option's title is its tooltip, such as the whole path of a file shown by its name, and defaults to its display.
         */
        setOptions(options) {
            const t = this;
            const idKey = t.dataset.id;
            const displayKey = t.dataset.display;
            const iconKey = t.dataset.icon;
            const imageKey = t.dataset.image;
            const badgeKey = t.dataset.badge;
            const titleKey = t.dataset.title;
            t._options = extractOptions(options).map(item => {
                if (typeof item !== 'object' || item === null) item = { id: `${item}`, display: `${item}` };
                const id = webui.getDefined(idKey ? item[idKey] : undefined, item.id, item.value);
                if (id === undefined || id === null) return null;
                const display = `${webui.getDefined(displayKey ? item[displayKey] : undefined, item.display, item.name, id)}`;
                const icon = webui.getDefined(iconKey ? item[iconKey] : undefined, item.icon) || '';
                const image = webui.getDefined(imageKey ? item[imageKey] : undefined, item.image) || '';
                // Markup the page itself supplies, such as status icons, never text from data, as with webui-dropdown's html.
                const badge = webui.getDefined(badgeKey ? item[badgeKey] : undefined, item.badge) || '';
                const title = `${webui.getDefined(titleKey ? item[titleKey] : undefined, item.title) || display}`;
                return { id: `${id}`, display, title, icon: `${icon}`, image: `${image}`, badge: `${badge}`, data: item };
            }).filter(Boolean);
            t._optionsSet = true;
            let value = t._pendingValue !== undefined ? t._pendingValue : t._selected;
            const dn = t.dataset.name;
            if (dn) {
                const saved = webui.getData(dn);
                if (Array.isArray(saved)) value = saved.map(item => webui.getDefined(item?.[idKey], item?.id, item?.value));
                else if (saved && typeof saved === 'object') value = webui.getDefined(saved[idKey], saved.id, saved.value) ?? value;
            }
            t.setValue(value, true);
            t.fillGrid();
        },
        props: {
            value: {
                get() { return this.multiple ? this._selected.join(',') : (this._selected[0] ?? ''); },
                set(value) { this.setValue(value); },
            },
            /** The chosen options' ids, for a multiple select. */
            values: {
                get() { return [...this._selected]; },
                set(value) { this.setValue(value); },
            },
            /** The chosen options' names, as the field shows them. */
            display: {
                get() { return this.selectedOptions().map(option => option.display).join(', '); },
            },
        },
        selectedOptions() {
            return this._selected.map(id => this._options.find(option => option.id === id)).filter(Boolean);
        },
        /** Chooses by id: one for a single select, or an array or comma separated list for a multiple one. */
        setValue(value, fromOptions = false) {
            const t = this;
            // Once connected, it takes values even while moved out of the page, as webui-content does with content out of
            // view: only connected() applies a pending value, and it runs once.
            if ((!t._isConnected && !t._connectedInit) || !t._optionsSet) {
                // Attributes and data can arrive before options or connection, so apply this once ready.
                t._pendingValue = value;
                return;
            }
            t._pendingValue = undefined;
            // An empty value is no choice, unless a single select has an option whose id is empty, such as "Nothing".
            const emptyChoice = !t.multiple && value === '' && t._options.some(option => option.id === '');
            let ids = Array.isArray(value) ? value.map(v => `${v}`) : emptyChoice ? [''] : value === undefined || value === null || value === '' ? [] : `${value}`.split(t.multiple ? ',' : /$^/).map(v => v.trim());
            ids = ids.filter(id => t._options.some(option => option.id === id));
            if (!t.multiple) {
                // As webui-dropdown does, a single select shows its first option when given none that it has.
                ids = ids.length ? [ids[0]] : (t._options.length ? [t._options[0].id] : []);
            }
            const changed = ids.join('\n') !== t._selected.join('\n');
            t._selected = ids;
            t.renderPicked();
            if (changed || fromOptions) t.applyDataChange();
        },
        /** Puts the chosen options in data-name's data, as webui-dropdown does. */
        applyDataChange() {
            const t = this;
            const dn = t.dataset.name;
            if (!dn || !t._optionsSet) return;
            const chosen = t.selectedOptions().map(option => option.data);
            webui.setData(dn, t.multiple ? chosen : (chosen[0] ?? {}));
        },
        /** Shows the chosen options' icons and names in the field. */
        renderPicked() {
            const t = this;
            const chosen = t.selectedOptions();
            if (!chosen.length) {
                const placeholder = webui.create('span', { class: 'placeholder' });
                placeholder.textContent = t.getAttribute('placeholder') || '';
                t._picked.replaceChildren(placeholder);
                return;
            }
            t._picked.replaceChildren(...chosen.map(option => {
                const pick = webui.create('span', { class: 'pick' });
                const picture = webui.create('span', { class: 'pick-picture' });
                picture.append(iconFor(option));
                // The tooltip shows over the whole choice. It is the option's title, or its name when that is cut off.
                const name = webui.create('span', { class: 'pick-name', 'data-clip': '' });
                name.textContent = option.display;
                pick.title = option.title;
                if (t.iconOnly) {
                    // Just the picture, which carries the name for screen readers.
                    picture.setAttribute('role', 'img');
                    picture.setAttribute('aria-label', option.display);
                    pick.append(picture);
                } else {
                    pick.append(picture, name);
                }
                if (option.badge) pick.append(badgeFor(option));
                return pick;
            }));
        },
        isOpen() {
            return this._panel.classList.contains('open');
        },
        /** Opens the options as a grid of tiles in a panel by the field, as webui-dropdown opens its list. */
        open() {
            const t = this;
            if (t.disabled || t.isOpen() || !t._options.length) return;
            t._grid.setAttribute('aria-label', t.listName());
            t._grid.setAttribute('aria-multiselectable', t.multiple ? 'true' : 'false');
            t._filter?.remove();
            t._filter = null;
            if (t._options.length >= FILTER_FROM) {
                const filter = webui.create('input', { type: 'search', class: 'filter', placeholder: 'Filter', 'aria-label': 'Filter the options' });
                filter.addEventListener('input', () => {
                    t.applyFilter();
                    t.place();
                });
                filter.addEventListener('keydown', ev => {
                    if (ev.key === 'ArrowDown' || ev.key === 'Enter') {
                        ev.preventDefault();
                        t.focusTile(t._tiles.find(tile => !tile.hidden), t._tiles);
                    }
                });
                t._panel.prepend(filter);
                t._filter = filter;
            }
            t._panel.classList.add('open');
            if (t._panel.showPopover) t._panel.showPopover();
            t._picker.setAttribute('aria-expanded', 'true');
            t.fillGrid();
            document.addEventListener('pointerdown', t._onOutside, true);
            document.addEventListener('scroll', t._onMove, true);
            window.addEventListener('resize', t._onMove);
            const start = t._tiles.find(tile => tile.getAttribute('aria-selected') === 'true') || t._tiles[0];
            if (t._filter) t._filter.focus();
            else t.focusTile(start, t._tiles);
            start?.scrollIntoView?.({ block: 'nearest' });
        },
        /** Closes the panel, putting focus back on the field when it was in the panel or when asked to. */
        close(refocus = false) {
            const t = this;
            if (!t.isOpen()) return;
            const hadFocus = t.shadowRoot.activeElement && t._panel.contains(t.shadowRoot.activeElement);
            t._panel.classList.remove('open');
            if (t._panel.hidePopover && t._panel.matches(':popover-open')) t._panel.hidePopover();
            t._picker.setAttribute('aria-expanded', 'false');
            t._grid.replaceChildren();
            t._tiles = [];
            document.removeEventListener('pointerdown', t._onOutside, true);
            document.removeEventListener('scroll', t._onMove, true);
            window.removeEventListener('resize', t._onMove);
            if (refocus || hadFocus) t._picker.focus();
        },
        /**
         * Sizes the panel to its tiles, in columns that keep it wider than tall, then places it under the field, or above
         * it when there is more room there. The tiles scroll only when they don't fit in the window.
         */
        place() {
            const t = this;
            if (!t.isOpen()) return;
            const margin = 8;
            const panel = t._panel;
            const style = panel.style;
            const tile = t._tiles.find(item => !item.hidden) || t._tiles[0];
            const gap = parseFloat(getComputedStyle(t._grid).columnGap) || 0;
            const padding = parseFloat(getComputedStyle(panel).paddingLeft) || 0;
            const tileWidth = tile ? tile.getBoundingClientRect().width : 0;
            const fit = tileWidth ? Math.max(1, Math.floor((window.innerWidth - 2 * margin - 2 * padding + gap) / (tileWidth + gap))) : 4;
            const columns = Math.max(1, Math.min(t._tiles.length, fit, Math.max(3, Math.ceil(Math.sqrt(t._tiles.length * 2)))));
            t._grid.style.setProperty('--select-columns', `${columns}`);
            style.maxHeight = '';
            style.top = '0px';
            style.left = '0px';
            const rect = t._picker.getBoundingClientRect();
            const width = panel.offsetWidth;
            const height = panel.offsetHeight;
            const below = window.innerHeight - rect.bottom - margin;
            const above = rect.top - margin;
            const showAbove = height > below && above > below;
            const room = Math.max(showAbove ? above : below, 0) - 4;
            const shownHeight = Math.min(height, room);
            style.maxHeight = `${room}px`;
            style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin))}px`;
            style.top = showAbove ? `${Math.max(margin, rect.top - 4 - shownHeight)}px` : `${rect.bottom + 4}px`;
        },
        /** Draws a tile for each option in the open panel, keeping focus on the same option when it is drawn again. */
        fillGrid() {
            const t = this;
            const grid = t._grid;
            if (!t.isOpen()) return;
            const focused = t.shadowRoot.activeElement?.closest?.('.tile')?.dataset.value;
            t._tiles = t._options.map((option, index) => {
                // The tooltip shows over the whole tile: the option's title, or its name when two lines cut it off.
                const tile = webui.create('button', { type: 'button', class: 'tile', role: 'option', 'data-value': option.id, title: option.title });
                tile.setAttribute('aria-selected', t._selected.includes(option.id) ? 'true' : 'false');
                tile.tabIndex = -1;
                const picture = webui.create('span', { class: 'picture' });
                picture.append(iconFor(option));
                const name = webui.create('span', { class: 'name', 'data-clip': '' });
                name.textContent = option.display;
                const check = webui.create('span', { class: 'check', 'aria-hidden': 'true' });
                check.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6.5 12.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
                tile.append(check, picture, name);
                if (option.badge) tile.append(badgeFor(option));
                tile.addEventListener('click', ev => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    t.choose(option.id, t._tiles);
                });
                tile.dataset.index = index;
                return tile;
            });
            grid.replaceChildren(...t._tiles);
            t.applyFilter();
            t.place();
            const again = t._tiles.find(tile => tile.dataset.value === focused);
            if (again) t.focusTile(again, t._tiles);
        },
        /** Hides the tiles whose names don't hold what the filter has typed in it. */
        applyFilter() {
            const t = this;
            const words = (t._filter?.value || '').trim().toLowerCase();
            t._tiles.forEach((tile, index) => { tile.hidden = !!words && !t._options[index].display.toLowerCase().includes(words); });
        },
        listName() {
            // Web UI's tooltips move the host's title to aria-label, since it shows no text of its own, so either names the list.
            return this.getAttribute('title') || this.getAttribute('aria-label') || (this._label.textContent || '').trim() || 'Choose';
        },
        focusTile(tile, tiles) {
            if (!tile) return;
            tiles.forEach(other => { other.tabIndex = other === tile ? 0 : -1; });
            tile.focus();
        },
        /** Picks an option: a single select chooses it and closes, a multiple one turns it on or off. */
        choose(id, tiles) {
            const t = this;
            const before = t._selected.join('\n');
            if (t.multiple) {
                const ids = t._selected.includes(id) ? t._selected.filter(other => other !== id) : [...t._selected, id];
                // Kept in the options' order, whatever order they were picked in.
                t.setValue(t._options.map(option => option.id).filter(other => ids.includes(other)));
                tiles.forEach(tile => tile.setAttribute('aria-selected', t._selected.includes(tile.dataset.value) ? 'true' : 'false'));
            } else {
                t.setValue(id);
                t.close(true);
            }
            if (t._selected.join('\n') !== before) t.triggerChange(true);
        },
        /** Arrow keys move through the grid by row and column, Home and End go to the ends, and Enter or Space picks. */
        onGridKey(ev, tiles, grid) {
            const t = this;
            const shown = tiles.filter(tile => !tile.hidden);
            const index = shown.indexOf(ev.target.closest?.('.tile'));
            if (index === -1) return;
            // Tiles in the first row share its top, which gives how many fit across.
            const top = shown[0].offsetTop;
            const columns = Math.max(1, shown.filter(tile => tile.offsetTop === top).length);
            const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
            if (ev.key in moves) {
                ev.preventDefault();
                const next = index + moves[ev.key];
                if (next >= 0 && next < shown.length) t.focusTile(shown[next], tiles);
            } else if (ev.key === 'Home') {
                ev.preventDefault();
                t.focusTile(shown[0], tiles);
            } else if (ev.key === 'End') {
                ev.preventDefault();
                t.focusTile(shown[shown.length - 1], tiles);
            } else if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                ev.stopPropagation();
                t.choose(shown[index].dataset.value, tiles);
            }
        },
        shadowTemplate: `
<label class="hide">
<webui-icon class="start"></webui-icon>
<slot name="label"></slot>
<webui-icon class="mid"></webui-icon>
</label>
<div class="field">
<button type="button" aria-haspopup="listbox" aria-expanded="false"><span class="picked"></span></button>
<webui-icon class="end"></webui-icon>
</div>
<div class="panel" popover="manual" part="panel"><div class="grid" role="listbox"></div></div>
<style type="text/css">
:host {
display:flex;
gap:var(--padding,1rem);
position:relative;
box-sizing:border-box;
align-items:center;
width:100%;
width:-webkit-fill-available;
--theme-color:var(--color-field, white);
--theme-color-offset:var(--color-field-offset, black);
background-color:color-mix(in srgb, var(--theme-color) 90%, black);
color:var(--theme-color-offset);
}
/* Without a theme, the label sits on the page and only the field looks like a field, as with webui-dropdown. */
:host(:not([theme])) {
background-color:transparent;
color:inherit;
}
:host([icon-only]) {
width:auto;
}
:host([icon-only]) .field,
:host([icon-only]) button {
flex-grow:0;
}
:host([icon-only]) .pick-picture {
width:2em;
height:2em;
}
:host([stack]) {
display:grid;
}
.field {
display:flex;
flex-grow:1;
min-width:0;
}
button {
display:flex;
flex-grow:1;
align-items:center;
gap:var(--padding, 0.5em);
min-width:0;
min-height:2em;
padding:calc(0.5 * var(--padding, 8px)) var(--padding, 8px);
font:inherit;
text-align:start;
cursor:pointer;
border:1px solid var(--color-line-strong, transparent);
background-color:var(--theme-color);
color:var(--theme-color-offset);
border-radius:var(--corners-small, 4px);
}
button:focus-visible {
outline:var(--focus-outline, 2px solid currentColor);
outline-offset:var(--focus-offset, 2px);
}
.picked {
display:flex;
flex-grow:1;
flex-wrap:wrap;
align-items:center;
gap:var(--padding, 0.5em);
min-width:0;
}
.pick {
display:inline-flex;
align-items:center;
gap:0.4em;
min-width:0;
}
.pick-picture {
display:inline-flex;
width:1.4em;
height:1.4em;
flex:0 0 auto;
}
.pick-picture img {
width:100%;
height:100%;
object-fit:contain;
}
.pick-picture svg,
.pick-picture webui-icon {
width:100%;
height:100%;
}
.pick .badge {
display:inline-flex;
align-items:center;
gap:0.2em;
margin-left:auto;
}
.pick-name {
overflow:hidden;
text-overflow:ellipsis;
white-space:nowrap;
}
.placeholder {
opacity:0.7;
}
:host([disabled]) {
opacity:0.6;
}
:host([disabled]) button {
cursor:not-allowed;
}
label.hide {display:none;}
${panelStyles}
label {
display:flex;
align-items:center;
gap:var(--padding);
padding:var(--padding,1rem);
}
webui-icon:not([icon]) {display:none;}
@container container (max-width:600px) {
:host {
display:grid;
gap:0.1em;
}
}
</style>
`
    });
}
