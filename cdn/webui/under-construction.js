/*!
 * Web UI Under Construction - https://webui.stoicdreams.com/components#webui-under-construction
 * Placeholder page content for pages under construction.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
webui.define("webui-under-construction", {
    connected() {
        const t = this;
        const container = webui.create('webui-sideimage');
        container.setAttribute('src', webui.cdnRoot + 'v/Vecteezy/people-are-building-a-spaceship-rocket-cohesive-teamwork-in.svg');
        container.innerHTML = webui.applyAppDataToContent(`
        <webui-flex column data-subscribe="app-under-construction:innerHTML">
            <p>{APP_NAME} <span data-subscribe="domain"></span> is under construction.</p>
        </webui-flex>
        `);
        t.parentNode.insertBefore(container, t);
        t.remove();
    }
});
