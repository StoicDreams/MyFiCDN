/*!
 * Web UI Avatar - https://webui.stoicdreams.com/components#webui-avatar
 * A component for displaying user avatars.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
webui.define("webui-avatar", {
    constructor() {
        const t = this;
        t._slot = t.template.querySelector('slot');
    },
    attr: ['src', 'alt'],
    attrChanged(property, value) {
        const t = this;
        switch (property) {
            case 'alt':
                t._slot.querySelector('img')?.setAttribute('alt', value || '');
                break;
            case 'src':
                if (!value) {
                    t._slot.innerHTML = '';
                    return;
                }
                if (value.startsWith('<svg')) {
                    t._slot.innerHTML = value;
                    return;
                }
                if (value.length < 3) {
                    t._slot.innerText = value;
                    return;
                }
                t._slot.innerHTML = '';
                if (value.indexOf('/') === -1) {
                    t._slot.appendChild(webui.create('webui-icon', { icon: value }));
                    return;
                }
                // An avatar usually sits beside the name it shows, so its picture is decoration unless alt describes it.
                t._slot.appendChild(webui.create('img', { src: value, alt: t.getAttribute('alt') || '' }));
                break;
        }
    },
    shadowTemplate: `
<style type="text/css">
:host {
display:inline-flex;
justify-content:center;
align-items:center;
margin:auto;
background-color:var(--theme-color);
color:var(--theme-color-offset);
}
slot {
font-size: 1.2em;
}
slot>img,
slot>svg {
height:1em;
}
</style>
<slot></slot>
`
});
