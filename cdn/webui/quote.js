/*!
 * Web UI Quote - https://webui.stoicdreams.com/components#webui-quote
 * A component for displaying and managing quotes within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
webui.define("webui-quote", {
    constructor() {
        const t = this;
        t._cite = t.template.querySelector('cite');
    },
    attr: ['cite', 'elevation', 'theme'],
    attrChanged(property, value) {
        const t = this;
        if (property === 'cite') t._cite.innerHTML = value || '';
    },
    shadowTemplate: `
<slot></slot>
<cite></cite>
<style type="text/css">
:host {
display: block;
margin: var(--padding);
padding: var(--padding);
border-left: calc(2 * var(--padding)) solid var(--theme-color);
box-shadow: var(--elevation-10);
box-sizing: border-box;
}
cite {
margin: 0 0 0 auto;
display: block;
width: max-content;
}
cite:before {
content: "— ";
color: var(--theme-color);
}
cite:empty {display:none;}
cite a[href] {
color: var(--color-link);
text-underline-offset:0.18em;
}
</style>`
});
