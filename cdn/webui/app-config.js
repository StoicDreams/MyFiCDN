/*!
 * Web UI App Config - https://webui.stoicdreams.com/components#webui-app-config
 * A configuration management solution for web applications.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const appConfig = {};
    webui.define('webui-app-config', {
        constructor() {
            const t = this;
            webui.appConfig = appConfig;
        },
        attr: ['src'],
        connected() {
            const t = this;
            for (const attr of t.attributes) {
                if (['src'].indexOf(attr.name) !== -1) continue;
                appConfig[attr.name] = attr.value;
                appConfig[webui.toCamel(attr.name)] = attr.value;
                webui.setData(attr.name, attr.value);
            }
            if (t.src) {
                fetch(t.src)
                    .then(result => result.json())
                    .then(data => {
                        Object.keys(data).forEach(key => {
                            appConfig[key] = data[key];
                            webui.setData(key, data[key]);
                        });
                        webui.loadRoles();
                    })
                    .catch(err => {
                        console.error('Failed loading app config from src', err);
                    });
            }
        }
    });
}
