/*!
 * Web UI Content - https://webui.stoicdreams.com/components#webui-content
 * This component is used for dynamically loading and grouping page content to lazy-load content when becoming visible and detaching content when not visible.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
webui.define("webui-content", {
    watchVisibility: true,
    fetchCount: 0,
    constructor() {
        const t = this;
        t.loadDelay = 300;
        t._storedNodes = null;
        t._fixedHeight = null;
        t._prevInlineHeight = null;
    },
    contentAttached: false,
    attr: ["src", 'load-delay', 'height', 'width'],
    flags: ['cache', 'nodetach', 'nofix', 'preload'],
    attrChanged(property, value) {
        const t = this;
        switch (property) {
            case 'height':
                t.style.height = webui.pxIfNumber(value);
                break;
            case 'width':
                t.style.width = webui.pxIfNumber(value);
                break;
            case 'loadDelay':
                t.loadDelay = parseInt(value) || 0;
                break;
            case 'visible':
                if (t.visible) {
                    t._reattachChildrenIfNeeded();
                } else {
                    t._detachChildrenIfNeeded();
                }
                t.updateContent();
                break;
            case 'src':
                t.setSrc(value);
                break;
        }
    },
    connected() {
        const t = this;
        if (t.innerHTML) {
            if (!t.src) {
                t.src = 'html';
            }
            t._contentLoaded = 'html';
            t.classList.remove('loading');
            t.classList.add('loaded');
        }
        setTimeout(() => t.updateContent(), 10);
    },
    updateContent() {
        const t = this;
        if (t.preload) {
            t.fetchContent();
            return;
        }
        if (!t.visible) {
            return;
        }
        setTimeout(() => t.fetchContent(), t.loadDelay);
    },
    setHtml(html) {
        const t = this;
        t.src = 'html';
        t._contentLoaded = 'html';
        t.classList.remove('loading');
        t.classList.add('loaded');
        t.innerHTML = html;
        t.contentAttached = true;
    },
    setSrc(value) {
        const t = this;
        t.src = value;
        t._contentLoaded = false;
        t._renderedSrc = undefined;
        t.fetchContent();
    },
    async loadSrc() {
        const t = this;
        const src = t.src;
        if (!src || src === 'html') {
            return;
        }
        if (t._contentLoaded && t._contentLoaded === t.src) {
            while (t._isLoading) {
                await webui.wait(10);
            }
            return;
        };
        t._isLoading = true;
        t._contentLoaded = t.src;
        try {
            let content = null;
            if (t.cache) {
                content = await webui.fetchWithCache(t.src);
            } else {
                content = await fetch(t.src);
                content = content.ok ? await content.text() : null;
            }
            // The src changed while this one loaded, and that one's content is the one to show.
            if (t.src !== src) return;
            if (!content) {
                t._contentLoaded = false;
                content = `Failed to load content from ${t.src}`;
            }
            if (content.startsWith('<!DOCTYPE')) {
                content = `Source ${t.src} did not return expected markdown/html snippet (Full HTML documents are not allowed by this component)`;
            }
            t._content = content;
            t._isLoading = false;
        } catch (ex) {
            if (t.src !== src) return;
            t._contentLoaded = false;
            t._content = `Source ${t.src} failed to load:${ex}`;
            t._isLoading = false;
        }
    },
    async fetchContent() {
        const t = this;
        if (t.fetchCount++ === 0) {
            // Giving time when attached to allow transitions to complete to assure content is truly visible to the user before determining if loading is needed.
            await webui.wait(500);
        }
        if (!t.visible) {
            if (t.preload) {
                setTimeout(() => {
                    t.loadSrc();
                }, 100);
            }
            return;
        }
        if (t.includesItself()) {
            t._content = `Source ${t.src} is not shown here, because it includes itself.`;
            t._contentLoaded = t.src;
            t._renderedSrc = t.src;
            t.textContent = t._content;
            t.contentAttached = true;
            t.classList.add('loaded');
            return;
        }
        t.classList.add('loading');
        const src = t.src;
        try {
            await t.loadSrc();
            if (!t._content || t.src !== src) return;
            if (t.hasAttribute('slot') || t.hasAttribute('nest')) {
                // Rendering again on every reveal would discard the state of everything inside.
                if (t._renderedSrc === t.src && t._contentLoaded) return;
                t._renderedSrc = t.src;
                t.replaceChildren(...t.buildContent().childNodes);
                t.contentAttached = true;
            } else {
                if (!t.parentNode) return;
                const temp = t.buildContent();
                const n = [];
                const p = t.parentNode;
                const b = t;
                temp.childNodes.forEach(node => {
                    n.push(node);
                });
                n.forEach(node => {
                    p.insertBefore(node, b);
                });
                if (t.parentNode !== p) {
                    b.remove();
                }
                t.contentAttached = true;
                t.remove();
            }
        } catch (ex) {
            const src = t.src || 'html';
            t.innerHTML = `Source ${src} failed to load:${ex}`;
            t.contentAttached = true;
        } finally {
            t.classList.remove('loading');
            t.classList.add('loaded');
        }
    },
    /** The addresses this content came from: those of every webui-content it is inside or was put on the page by, then its own. */
    sourceChain() {
        const t = this;
        const chain = [...(t._srcChain || [])];
        for (let node = t.parentNode || t.getRootNode().host; node; node = node.parentNode || node.host) {
            if (node.localName !== 'webui-content') continue;
            chain.push(...(node._srcChain || []));
            if (node.src && node.src !== 'html') chain.push(new URL(node.src, document.baseURI).href);
        }
        return chain;
    },
    /** Whether showing src here would show it inside itself, which would load it again without end. */
    includesItself() {
        const t = this;
        if (!t.src || t.src === 'html') return false;
        try {
            return t.sourceChain().includes(new URL(t.src, document.baseURI).href);
        } catch {
            return false;
        }
    },
    /** The loaded content, off the page, with the content it loads in turn told where it came from. */
    buildContent() {
        const t = this;
        const holder = webui.create('div');
        holder.innerHTML = webui.applyAppDataToContent(t._content);
        const nested = holder.querySelectorAll('webui-content');
        if (nested.length) {
            const chain = [...new Set([...t.sourceChain(), new URL(t.src, document.baseURI).href])];
            nested.forEach(el => { el._srcChain = chain; });
        }
        return holder;
    },
    _detachChildrenIfNeeded() {
        const t = this;
        if (t.nodetach) return;
        if (t._storedNodes) return;
        const hasExplicitHeight = t.nofix || t.hasAttribute("height") ||
            (t.style && t.style.height && t.style.height !== "");
        if (!hasExplicitHeight) {
            const rect = t.getBoundingClientRect();
            t._prevInlineHeight = t.style.height || "";
            t._fixedHeight = rect.height;
            if (t._fixedHeight > 0) {
                t.style.height = t._fixedHeight + "px";
            }
        }
        t.contentAttached = false;
        const frag = document.createDocumentFragment();
        while (t.firstChild) {
            frag.appendChild(t.firstChild);
        }
        t._storedNodes = frag;
    },
    _reattachChildrenIfNeeded() {
        const t = this;
        if (!t._storedNodes) return;
        t.appendChild(t._storedNodes);
        t.contentAttached = true;
        t._storedNodes = null;
        const hadExplicitHeight = t.nofix || t.hasAttribute("height") ||
            (t._prevInlineHeight && t._prevInlineHeight !== "");
        requestAnimationFrame(() => {
            if (!hadExplicitHeight) {
                t.style.height = t._prevInlineHeight || "";
            }
            t._fixedHeight = null;
            t._prevInlineHeight = null;
        });
    },
    shadowTemplate: `
<slot></slot>
<style type="text/css">
:host {
display:block;
overflow:auto;
box-sizing:border-box;
}
:host(:not([theme])) {
--theme-color: var(--color-background);
--theme-color-offset: var(--color-background-offset);
}
:host(:not(.loaded)) slot,
:host(:not([visible])) slot {
visibility:hidden;
}
/* Its own formatting context, so its children's margins stay inside it rather than pushing it past the host, which
   would make content that fits scroll. */
slot {
display:flow-root;
min-width:100%;
min-height:100%;
}
::-webkit-scrollbar,
*::-webkit-scrollbar {
background-color: var(--color-scrollbar, color-mix(in srgb, var(--theme-color-offset, currentColor) 10%, transparent));
}
::-webkit-scrollbar-thumb,
*::-webkit-scrollbar-thumb {
background-color: var(--color-scrollbar-thumb, color-mix(in srgb, var(--theme-color-offset, currentColor) 45%, transparent));
}
:host(:not(.loaded)) {
display:flex;
position:relative;
flex-direction:column;
gap: var(--padding);
align-items: center;
justify-content: center;
}
/* The spinner only runs while it can be seen. Content waiting out of sight, such as in a tab not shown, would
   otherwise keep the page redrawing for as long as it waits, which some browsers do even for what is out of view. */
:host([visible]:not(.loaded)):before {
content: " ";
display:block;
position: absolute;
animation: webui-content-spin 1s infinite linear;
border: 2px solid rgba(30, 30, 30, 0.5);
border-left: 4px solid #fff;
border-radius: 50%;
height: 50px;
margin-bottom: 10px;
width: 50px;
top:50px;
}
:host([visible]:not(.loaded).loading):after {
content: 'Loading';
animation: webui-content-load 2s linear infinite;
}
:host([visible].loaded) {
animation: webui-content-fadein 300ms ease-in;
}
@keyframes webui-content-spin {
from { transform: rotate(0deg); }
to { transform: rotate(360deg); }
}
@keyframes webui-content-load {
0% { content: 'Loading'; }
33% { content: 'Loading.'; }
67% { content: 'Loading..'; }
100% { content: 'Loading...'; }
}
@keyframes webui-content-fadein {
from { opacity: 0; }
to { opacity: 1; }
}
</style>
`
});
