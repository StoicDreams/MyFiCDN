/*!
 * Web UI Page Requires - https://webui.stoicdreams.com/components#webui-page-requires
 * A component for managing page requirements within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
/* Place at top of page and subscribe to data that is required for page to be viewed.
 - Data must pass through setter process (i.e. webui.setData('key',value))
 - If data equates to false (e.g. 0, -1, '', null, undefined) then component will redirect user to home ('/').
 - Example usage:
   - Have authentication that sets "account" data when user is logged in, and undefined when user is not logged in.
   - Use this component `<webui-page-requires data-subscribe="account"></webui-page-requires>` at the start of any page content that you want to restrict to only logged in users.
*/
"use strict"
{
    webui.define("webui-page-requires", {
        constructor() {
            const t = this;
            Object.keys(t.dataset).forEach(key => {
                const subTo = t.dataset[key];
                const setter = webui.toCamel(`set-${subTo}`);
                t[setter] = (value) => {
                    if (!value) {
                        webui.navigateTo('/');
                    }
                }
            });
        }
    });
}