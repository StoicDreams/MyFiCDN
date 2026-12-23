/*!
 * Web UI Card - https://webui.stoicdreams.com/components#webui-card
 * A component for displaying a card element.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
webui.define("webui-card", {
    constructor() {
        const t = this;
        t._image = t.template.querySelector('img');
        t._image.addEventListener('error', () => { t._image.hidden = true; });
    },
    attr: ['name', 'theme', 'width', 'avatar', 'link', 'elevation', 'image'],
    attrChanged(property, value) {
        const t = this;
        if (property === 'image') {
            t._image.hidden = !value;
            if (value) t._image.setAttribute('src', value);
            else t._image.removeAttribute('src');
            return;
        }
        // Attributes change in bursts while an element upgrades, so only build once per burst.
        if (t._headerQueued) return;
        t._headerQueued = true;
        queueMicrotask(() => {
            t._headerQueued = false;
            t.buildHeader();
        });
    },
    buildHeader() {
        const t = this;
        if (!t._header) {
            t._header = t.querySelector('slot[name="header"]');
            if (!t._header) {
                t._header = webui.create('header');
                t._header.setAttribute('slot', 'header');
            }
        }

        t._header.className = `theme-${t.theme || 'title'}`;
        t._header.innerHTML = '';
        if (t.avatar) {
            const a = webui.create('webui-avatar');
            a.setAttribute('src', t.avatar);
            t._header.appendChild(a);
        }
        if (t.width) {
            t.style.maxWidth = `${t.width}px`;
            t.style.minWidth = `${(t.width * 0.7)}px`;
            t._widthSet = true;
        } else if (t._widthSet) {
            t.style.maxWidth = '';
            t.style.minWidth = '';
            t._widthSet = false;
        }
        const n = webui.create('section');
        n.classList.add('flex-grow');
        t._header.appendChild(n);
        n.innerHTML = `${t.name || ''}`;
        if (t.link) {
            const l = webui.create('a');
            l.setAttribute('href', t.link);
            // The link only shows an icon, so screen readers need its name.
            l.setAttribute('aria-label', `Open ${n.textContent.trim() || t.link}`);
            t._header.appendChild(l);
            const li = webui.create('webui-icon');
            l.appendChild(li);
            li.setAttribute('icon', 'arrow-corner-from-square');
        }
        // JS Bug? Timeout needed or else header does not show up when loading after page navigation.
        setTimeout(() => {
            t.appendChild(t._header);
        }, 1);
    },
    connected() {
        const t = this;
        t.classList.add('elevation-10');
    },
    shadowTemplate: `
<img alt="" loading="lazy" hidden>
<slot name="header"></slot>
<slot></slot>
<style type="text/css">
:host {
background-color:var(--color-surface, color-mix(in srgb, var(--theme-color, inherit) 50%, black));
color:var(--color-surface-offset, var(--theme-color-offset, inherit));
border:1px solid var(--color-line, transparent);
overflow:hidden;
}
slot:not([name]) {
display:flex;
flex-direction:column;
grid-gap:var(--padding);
padding:calc(1.5 * var(--padding));
}
:host([image]) { position:relative; }
img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
img[hidden] { display:none; }
/* The words sit on the card's own color, with the picture showing between them. */
img:not([hidden]) ~ slot {
display:flex;
flex-direction:column;
position:relative;
background-color:color-mix(in srgb, var(--color-surface, #333) 93%, transparent);
}
img:not([hidden]) ~ slot:not([name]) { align-self:end; margin-top:var(--card-image-height, 9em); }
</style>
`
});
