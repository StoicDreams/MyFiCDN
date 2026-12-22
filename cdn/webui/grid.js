/*!
 * Web UI Grid - https://webui.stoicdreams.com/components#webui-grid
 * A component for creating grid layouts within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    webui.define('webui-grid', {
        constructor() {
            const t = this;
        },
        attr: ['columns', 'min', 'max', 'gap', 'width', 'height'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'gap':
                    t.style.gap = webui.pxIfNumber(value);
                    break;
                case 'columns':
                    if (value === null || value === undefined) {
                        t.style.removeProperty('--columns');
                        break;
                    }
                    const num = parseInt(value);
                    if (num === t.columns || `${num}` === t.columns) {
                        t.style.setProperty('--columns', `repeat(${num}, minmax(var(--min), var(--max)))`);
                    } else {
                        t.style.setProperty('--columns', t.columns);
                    }
                    break;
                case 'min':
                    t.style.setProperty('--min', webui.pxIfNumber(value));
                    break;
                case 'max':
                    t.style.setProperty('--max', webui.pxIfNumber(value));
                    break;
                case 'width':
                    t.style.setProperty('--min', webui.pxIfNumber(value));
                    break;
                case 'height':
                    t.style.setProperty('--height', webui.pxIfNumber(value));
                    break;
            }
        },
        connected() {
            const t = this;
        },
        shadowTemplate: `
<slot></slot>
<style type="text/css">
:host {
--min:10ch;
--max:1fr;
--height:auto;
--columns:repeat(auto-fit, minmax(var(--min), var(--max)));
display:grid;
background-color:color-mix(in srgb, var(--theme-color) 90%, white);
color:var(--theme-color-offset);
grid-auto-rows: min-content;
grid-template-columns: var(--columns);
gap:var(--padding);
::slotted(*) {
min-width:var(--min);
max-width:var(--max);
min-height:var(--height);
}
}
</style>
`
    })
}