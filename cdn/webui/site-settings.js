/*!
 * Web UI Site Settings - https://webui.stoicdreams.com/components#webui-site-settings
 * A visitor's own settings for the site: text size, less movement, and whatever the site puts inside, such as its themes.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const SIZES = [[100, 'Normal'], [115, 'Large'], [130, 'Larger'], [150, 'Largest']];
    webui.define('webui-site-settings', {
        preload: 'icon toggle-icon',
        constructor() {
            const t = this;
            t._motion = t.template.querySelector('webui-toggle-icon');
            t._sizes = t.template.querySelector('.sizes');
            SIZES.forEach(([percent, name]) => {
                const button = webui.create('button', { type: 'button', text: name, 'data-size': percent });
                button.style.fontSize = `${percent / 100}em`;
                button.addEventListener('click', () => webui.setTextSize(percent));
                t._sizes.appendChild(button);
            });
            t._motion.addEventListener('change', () => {
                if (t._motion.value !== t.lessMotion()) webui.setReduceMotion(t._motion.value);
            });
        },
        connected() {
            this.addDataset('subscribe', 'session-text-size:showSize|session-reduce-motion:showMotion');
            this.showSize();
            this.showMotion();
        },
        lessMotion() { return webui.getData('session-reduce-motion') === true; },
        showSize() {
            const size = Number(webui.getData('session-text-size')) || 100;
            this._sizes.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', `${Number(button.dataset.size) === size}`));
        },
        showMotion() {
            if (this._motion.value !== this.lessMotion()) this._motion.setValue(this.lessMotion());
        },
        shadowTemplate: `
<section>
<h3><webui-icon icon="eye"></webui-icon> Accessibility</h3>
<p id="size">Text size</p>
<div class="sizes" role="group" aria-labelledby="size"></div>
<webui-toggle-icon label="Less movement" title-on="Turn animations back on" title-off="Turn animations down"></webui-toggle-icon>
</section>
<slot></slot>
<style type="text/css">
:host {
display:grid;
grid-template-columns:minmax(0, 1fr);
gap:1.5em;
}
section {
display:grid;
grid-template-columns:minmax(0, 1fr);
gap:0.6em;
justify-items:start;
}
h3 {
display:flex;
align-items:center;
gap:0.4em;
margin:0;
}
p {
margin:0;
}
.sizes {
display:flex;
flex-wrap:wrap;
align-items:stretch;
gap:0.5em;
}
button {
font-family:inherit;
min-height:44px;
padding:0.3em 0.8em;
color:inherit;
background:none;
border:2px solid rgb(127 127 127 / 60%);
border-radius:var(--corners, 8px);
cursor:pointer;
}
button[aria-pressed="true"] {
color:var(--color-active-offset, #fff);
background-color:var(--color-active, #0b78ce);
border-color:currentColor;
}
button:focus-visible {
outline:var(--focus-outline, 2px solid currentColor);
outline-offset:var(--focus-offset, 2px);
}
webui-toggle-icon {
min-height:44px;
}
</style>
`
    });
}
