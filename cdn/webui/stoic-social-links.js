/*!
 * Web UI Stoic Social Links - https://webui.stoicdreams.com/components#webui-stoic-social-links
 * A component for displaying Stoic Dreams's social media links within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
webui.define('webui-stoic-social-links', {
    connected() {
        const t = this;
        if (!t.innerHTML) {
            t.innerHTML = webui.trimLinePreTabs(`
            <webui-paper class="mx-a">
                <a class="pa-1" title="Sponser us to help support development" href="https://github.com/sponsors/StoicDreams">
                <webui-icon icon="badge_dollar|bordered"></webui-icon>
                </a>
                <a class="pa-1" title="Link to Stoic Dreams Discord server" href="https://discord.gg/5X4YSDFdHD">
                <webui-icon icon="circle_discord|stroke:thin|inverted"></webui-icon>
                </a>
                <a class="pa-1" title="Link to Stoic Dreams on Facebook" href="https://www.facebook.com/stoicdreams">
                <webui-icon icon="square_facebook|inverted|fill"></webui-icon>
                </a>
                <a class="pa-1" title="Link to Stoic Dreams on Instagram" href="https://www.instagram.com/stoicdreamsllc">
                <webui-icon icon="instagram"></webui-icon>
                </a>
            </webui-paper>
            `);
        }
    }
});
