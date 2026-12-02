/*!
 * Web UI MyFi Dev Settings - https://webui.stoicdreams.com/components#webui-myfi-dev-settings
 * A component for managing MyFi development settings within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const content = `
### Coming Soon!
`;
    webui.define("webui-myfi-dev-settings", {
        content: true,
        watchVisibility: false,
        isInput: false,
        preload: '',
        connected() {
            this.setupComponent();
        },
        setupComponent: function () {
            const t = this;
            t.innerHTML = webui.parseWebuiMarkdown(content);
        }
    });
}
