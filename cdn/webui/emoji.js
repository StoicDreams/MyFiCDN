/*!
 * Web UI Emoji - https://webui.stoicdreams.com/components#webui-emoji
 * A component for displaying and managing emojis within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const emojiSource = `${webui.cdnRoot}i/emojis.json`;
    let emojiMap = {};
    let isLoaded = false;
    let loading = null;
    // The map is large, so it is only downloaded once an emoji actually needs to display.
    function loadEmojiMap() {
        if (!loading) {
            loading = webui.fetchWithCache(emojiSource, true)
                .then(map => { emojiMap = map; })
                .then(() => { isLoaded = true; })
                .catch(err => {
                    console.error("Failed to load emoji map:", err);
                    // Asked for again by the next emoji to show, such as once the connection is back.
                    loading = null;
                });
        }
        return loading;
    }
    webui.define("webui-emoji", {
        content: true,
        watchVisibility: false,
        isInput: false,
        preload: '',
        constructor() {
            const t = this;
        },
        flags: [],
        attr: ['height', 'max-height', 'emoji'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'emoji':
                    t.render();
                    break;
                case 'height':
                    t.style.height = webui.pxIfNumber(value);
                    t.style.width = webui.pxIfNumber(value);
                    break;
                case 'maxHeight':
                    t.style.maxHeight = webui.pxIfNumber(value);
                    break;
            }
        },
        render() {
            const t = this;
            t.innerHTML = '';
            if (!t.emoji) return;
            if (!isLoaded) {
                loadEmojiMap().then(() => { if (isLoaded) t.render(); });
                return;
            }
            if (!Object.hasOwn(emojiMap, t.emoji)) {
                console.error("Emoji map is missing %o", t.emoji);
                return;
            }
            t.innerHTML = emojiMap[t.emoji];
        },
        connected() {
            this.render();
        },
        shadowTemplate: `
<slot></slot>
<style type="text/css">
:host {
display:inline-flex;
align-items:center;
justify-content:center;
vertical-align: middle;
container-type:size;
aspect-ratio:1 / 1;
min-height:1.2em;
}
slot {
display: flex;
align-items: center;
justify-content: center;
font-size:70cqmin;
font-family: var(--font-family-emoji, "Noto Color Emoji");
}
</style>
        `,
    });
}
