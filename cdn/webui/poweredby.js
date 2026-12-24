/*!
 * Web UI Powered By - https://webui.stoicdreams.com/components#webui-poweredby
 * A component for displaying the "Powered By" information within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
webui.define('webui-poweredby', {
    constructor() {
        const t = this;
        t.anchor = webui.create('a');
        t.anchor.setAttribute('href', 'https://webui.stoicdreams.com');
        t.anchor.innerHTML = 'Web UI';
    },
    attr: ['version'],
    attrChanged(property, value) {
        const t = this;
        switch (property) {
            case 'version':
                t.anchor.setAttribute('title', `Web UI version ${value}`);
                break;
        }
    },
    connected() {
        const t = this;
        // Not in the constructor, where adding children makes document.createElement fail.
        t.appendChild(t.anchor);
        if (!t.version) {
            t.setAttribute("version", "0.11.199");
            webui.setData('webui-version', t.getAttribute('version'));
        }
    },
    shadowTemplate: `
<style type="text/css">
:host {
display:inline-grid;
margin-inline-start:auto;
justify-items:end;
line-height:1.1;
white-space:nowrap;
}
.by {
font-size:0.7em;
}
a[href] {
color:inherit;
}
</style>
<span class="by">Powered by</span>
<slot></slot>
`
});
