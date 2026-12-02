/*!
 * Web UI Site Settings - https://webui.stoicdreams.com/components#webui-site-settings
 * A component for managing site settings within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const content = `
`;
    webui.define("webui-site-settings", {
        content: true,
        watchVisibility: false,
        isInput: false,
        preload: 'input-range',
        constructor() {
            const t = this;
        },
        connected() {
            this.setupComponent();
        },
        setupComponent: function () {
            const t = this;
            t.innerHTML = webui.parseWebuiMarkdown(content);
        }
    });
}
