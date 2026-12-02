/*!
 * Web UI Line - https://webui.stoicdreams.com/components#webui-line
 * A component for displaying a horizontal line within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    webui.define("webui-line", {
        watchVisibility: false,
        isInput: false,
        preload: '',
        flags: [],
        attr: ['size'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'size':
                    t.style.setProperty('--line-size', webui.pxIfNumber(value));
                    break;
            }
        },
        shadowTemplate: `
<style type="text/css">
:host {
padding:var(--padding);
--line-size:calc(0.5 * var(--padding));
--line-color:var(--theme-color-offset, var(--color-title));
}
:host([theme]) {
--line-color:var(--theme-color, var(--color-title));
}
div {
display:block;
background-color:var(--line-color);
padding:calc(0.5 * var(--line-size));
}
slot {
display:none;
}
</style>
<div></div>
<slot></slot>
`
    });
}
