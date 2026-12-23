/*!
 * Web UI Cards - https://webui.stoicdreams.com/components#webui-cards
 * A component for displaying a collection of card elements.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
webui.define("webui-cards", {
    attr: ['elevation', 'card-width', 'src', 'theme'],
    async buildContentFromSource() {
        const t = this;
        if (!t.src) return;
        const src = t.src;
        try {
            const result = await fetch(src);
            if (!result.ok) return;
            const cards = await result.text();
            // Cards asked for since then are the ones to show.
            if (t.src === src) t.setCards(cards);
        } catch (ex) {
            webui.log.warn(`Failed loading cards from ${src}`, ex);
        }
    },
    setCards(json) {
        const t = this;
        t.innerHTML = '';
        try {
            const cards = typeof json === 'string' ? JSON.parse(json) : json;
            cards.forEach(cd => {
                const card = webui.create('webui-card');
                if (cd.theme) { card.setAttribute('theme', cd.theme); }
                else if (t.theme) { card.setAttribute('theme', t.theme); }
                if (cd.name) { card.setAttribute('name', cd.name); }
                if (cd.width) { card.setAttribute('width', cd.width); }
                if (cd.avatar) { card.setAttribute('avatar', cd.avatar); }
                if (cd.image) { card.setAttribute('image', cd.image); }
                if (cd.link) { card.setAttribute('link', cd.link); }
                if (cd.elevation) { card.setAttribute('elevation', cd.elevation); }
                if (cd.class) { cd.class.split(' ').forEach(c => card.classList.add(c)); }
                if (cd.body) { card.innerHTML = webui.applyAppDataToContent(cd.body); }
                t.appendChild(card);
            });
        } catch (ex) {
            t.textContent = `Error parsing card information: ${ex}`;
        }
    },
    attrChanged(property, value) {
        const t = this;
        switch (property) {
            case 'src':
                t.buildContentFromSource();
                break;
            case 'cardWidth':
                t.style.gridTemplateColumns = value ? `repeat(auto-fit, minmax(1em, ${value}px))` : '';
                t.querySelectorAll('webui-card').forEach(n => {
                    webui.setOrRemoveAttribute(n, 'width', value);
                });
                break;
        }
    }
});
