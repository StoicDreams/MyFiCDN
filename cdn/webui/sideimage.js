/*!
 * Web UI Side Image - https://webui.stoicdreams.com/components#webui-sideimage
 * A component for displaying an image alongside content within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
webui.define("webui-sideimage", {
    constructor() {
        const t = this;
        t._cWrap = webui.create('webui-flex');
        t._content = webui.create('webui-paper');
        t._cWrap.appendChild(t._content);
        t._sideImage = webui.create('img');
        t._imgContainer = webui.create('webui-flex');
    },
    attr: ['reverse', 'src', 'alt'],
    attrChanged(property, value) {
        const t = this;
        switch (property) {
            case 'alt':
            case 'src':
                {
                    const src = t.getAttribute('src');
                    webui.setOrRemoveAttribute(t._sideImage, 'src', src);
                    // Without alt text, the image is named by its file name.
                    webui.setOrRemoveAttribute(t._sideImage, 'alt', t.getAttribute('alt') ?? src?.split('/').pop());
                }
                break;
            case 'reverse':
                t.reverse = true;
                if (t._imgContainer.parentNode && t._cWrap.parentNode) {
                    t.insertBefore(t._imgContainer, t._cWrap);
                }
                break;
        }
    },
    connected() {
        const t = this;
        t.classList.add('side-by-side');
        t._cWrap.setAttribute('column', true);
        t._cWrap.setAttribute('justify', 'center');
        t._cWrap.setAttribute('align', 'center');
        t._content.classList.add('readable-content');
        t.appendChild(t._cWrap);
        t._imgContainer.setAttribute('align', 'center');
        t._imgContainer.setAttribute('justify', 'center');
        t._imgContainer.setAttribute('align', 'center');
        if (t.reverse) {
            t.insertBefore(t._imgContainer, t._cWrap);
        } else {
            t.appendChild(t._imgContainer);
        }
        t._imgContainer.appendChild(t._sideImage);
        setTimeout(() => {
            const r = [];
            t.childNodes.forEach(node => {
                if (node !== t._cWrap && node !== t._imgContainer) {
                    r.push(node);
                }
            });
            r.forEach(node => {
                node.parentNode.removeChild(node);
                t._content.appendChild(node);
            });
        }, 100);
    }
});
