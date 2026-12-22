/*!
 * Web UI Alert - https://webui.stoicdreams.com/components#webui-alert
 * Display inline alert message.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
webui.define("webui-alert", {
    preload: 'icon',
    _counter: 1,
    constructor() {
        const t = this;
        t.icon = t.template.querySelector('#icon');
        t.btnClose = t.template.querySelector('#close');
        t.btnClose.addEventListener('click', _ev => {
            t.userclosed = true;
            // Lets whoever added the alert know the user closed it, such as to mark a notification read. A list
            // showing it, such as the alerts panel, can cancel the event to take the alert away itself.
            if (t.dispatchEvent(new CustomEvent('close', { bubbles: true, cancelable: true }))) t.removeAttribute('show');
        });
    },
    attr: ['variant', 'show'],
    attrChanged(property, value) {
        const t = this;
        switch (property) {
            case 'theme':
            case 'variant':
                t.setVariant(value);
                break;
        }
    },
    connected() {
        const t = this;
        if (!t.variant) {
            t.setVariant('warning');
        }
        if (t.innerHTML === '') {
            t.removeAttribute('show');
        }
    },
    setValue(options, variant) {
        const t = this;
        if (typeof options === 'string') {
            const text = options;
            try {
                options = JSON.parse(text);
            } catch {
                options = { text };
            }
            // Text that happens to be JSON, such as a number or a quoted error, is still a message.
            if (text && (options === null || typeof options !== 'object')) options = { text: `${options}` };
        }
        if (!options) {
            t.removeAttribute('show');
            return;
        }
        if (variant) {
            options = { ...options, variant };
        }
        if (options.theme) {
            t.setVariant(options.theme);
        } else if (options.variant) {
            t.setVariant(options.variant);
        }
        // A message set while the page is in use, such as a form's error, is read out as it appears: at once for a
        // problem, and when the reader is free otherwise. A role the page gave it is kept.
        if (!t.hasAttribute('role') || t._liveRole) {
            const variantNow = options.variant || options.theme || t.variant;
            t._liveRole = ['danger', 'warning'].includes(variantNow) ? 'alert' : 'status';
            t.setAttribute('role', t._liveRole);
        }
        if (options.text) {
            t.innerText = options.text;
        } else if (options.html) {
            t.innerHTML = options.html;
        }
        t.setAttribute('show', true);
    },
    display() {
        const t = this;
        if (t.hasAttribute('show')) return;
        t.setAttribute('show', true);
    },
    /** Removes the alert for good, as when what it was about is gone, without a close event. */
    dismiss() {
        const t = this;
        t.userclosed = true;
        t.removeAttribute('show');
        t.remove();
    },
    hide() {
        const t = this;
        if (!t.hasAttribute('show')) return;
        t.removeAttribute('show');
    },
    setVariant(theme) {
        const t = this;
        t.setTheme(theme);
        switch (theme) {
            case "danger":
                t.icon.setAttribute('icon', 'exclamation');
                t.icon.setAttribute('shape', 'octogon');
                break;
            case "success":
                t.icon.setAttribute('icon', 'thumbs-up|fill|shade:tri');
                t.icon.setAttribute('shape', 'circle');
                break;
            case "info":
                t.icon.setAttribute('icon', 'exclamation');
                t.icon.setAttribute('shape', 'circle');
                break;
            default:
                t.icon.setAttribute('icon', 'exclamation');
                t.icon.setAttribute('shape', 'triangle');
                break;
        }
    },
    increment() {
        const t = this;
        t._counter++;
        if (!t._counterEl) {
            t._counterEl = webui.create('span', { class: 'counter' });
            t.appendChild(t._counterEl);
        }
        t._counterEl.innerText = t._counter;
    },
    shadowTemplate: `
<webui-icon id="icon" icon="" bordered backing></webui-icon>
<div><slot></slot></div>
<button id="close" aria-label="Close" title="Close"><webui-icon icon="xmark"></webui-icon></button>
<style type="text/css">
:host {
display:none;
flex-direction:row;
gap:var(--padding);
padding:var(--padding, 1em) calc(1.5 * var(--padding, 1em));
align-items:center;
border-radius:var(--corners);
justify-content:start;
opacity:0;
transform:scaleY(0);
transition:all 0.4s ease-out allow-discrete;
background-color:var(--theme-color, inherit);
color:var(--theme-color-offset, inherit);
--icon-height:2.5ch;
}
:host>div {
flex-grow:1;
}
:host([show]) {
display:flex;
opacity:1;
transform:scaleY(1);
}
:host([fixed]) #close {
display:none;
}
@starting-style {
:host([show]) {
opacity:0;
transform:scaleY(0);
}
}
button {
display:inline-flex;
cursor:pointer;
padding:auto 0em;
align-items:center;
justify-content:center;
border:none;
background:none;
color:inherit;
border-radius:var(--corners);
}
</style>
`
});
