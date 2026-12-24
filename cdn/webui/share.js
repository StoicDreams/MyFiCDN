/*!
 * Web UI Share - https://webui.stoicdreams.com/components#webui-share
 * A button for sharing a page, or a picture, on social media. It opens the device's own share sheet where there is one,
 * which has the person's own apps, and a menu of places, Copy Link, and Save Picture elsewhere.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2026 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    // Each only opens a page of the site's own, where the person decides what to post. Nothing is loaded from them before that.
    const PLACES = [
        ['Facebook', 'facebook', ({ url }) => `https://www.facebook.com/sharer/sharer.php?u=${url}`],
        ['X', 'x-twitter', ({ url, text }) => `https://x.com/intent/post?url=${url}&text=${text}`],
        ['Reddit', 'reddit', ({ url, title }) => `https://www.reddit.com/submit?url=${url}&title=${title}`],
        ['WhatsApp', 'whatsapp', ({ url, text }) => `https://wa.me/?text=${text}%20${url}`],
        ['Bluesky', 'bluesky', ({ url, text }) => `https://bsky.app/intent/compose?text=${text}%20${url}`],
    ];
    const isTouch = () => !!window.matchMedia?.('(pointer: coarse)').matches;
    let nextId = 1;
    webui.define('webui-share', {
        preload: 'icon',
        attr: ['label', 'heading', 'text', 'url', 'image'],
        constructor() {
            const t = this;
            const find = selector => t.template.querySelector(selector);
            t._button = find('.open');
            t._label = find('.open span');
            t._menu = find('.menu');
            t._places = find('.places');
            t._copy = find('.copy');
            t._save = find('.save');
            t._said = find('output');
            t._menu.id = `share-${nextId++}`;
            t._button.setAttribute('aria-controls', t._menu.id);
        },
        attrChanged(property, value) {
            if (property === 'label') this._label.textContent = value || 'Share';
        },
        connected() {
            const t = this;
            t._button.addEventListener('click', () => t.share());
            t._copy.addEventListener('click', () => t.copyLink());
            t._save.addEventListener('click', () => t.savePicture());
            t._menu.addEventListener('toggle', ev => t._button.setAttribute('aria-expanded', `${ev.newState === 'open'}`));
            t._menu.addEventListener('click', ev => { if (ev.target.closest('a')) t.close(); });
        },
        /* Set this to a function giving a File, or a promise of one, to share a picture made when it's asked for. */
        getPicture: null,
        /* What's shared: this page, unless its attributes say otherwise. */
        details() {
            const t = this;
            const url = new URL(t.getAttribute('url') || location.pathname, location.origin).href;
            const title = t.getAttribute('heading') || document.title;
            return { url, title, text: t.getAttribute('text') || title };
        },
        async picture() {
            const t = this;
            if (t.getPicture) return t.getPicture();
            const src = t.getAttribute('image');
            if (!src) return null;
            const answer = await fetch(src);
            if (!answer.ok) throw new Error(`The picture didn't load: ${answer.status}`);
            const blob = await answer.blob();
            return new File([blob], src.split('/').pop().split('?')[0], { type: blob.type });
        },
        async share() {
            const t = this;
            if (t._menu.matches(':popover-open')) return t.close();
            // Computers have share sheets too, but with few places in them, so only phones and tablets use theirs.
            if (!navigator.share || !isTouch()) return t.open();
            const { url, title, text } = t.details();
            let sent = { title, text, url };
            try {
                const file = await t.picture();
                // (Some apps drop the address when there's a picture, so it's in the words too)
                if (file && navigator.canShare?.({ files: [file] })) sent = { files: [file], title, text: `${text} ${url}` };
            } catch { /* the page is still worth sharing without its picture */ }
            try {
                await navigator.share(sent);
            } catch (error) {
                // (Closing the share sheet is no failure)
                if (error?.name !== 'AbortError') t.open();
            }
        },
        open() {
            const t = this;
            const details = t.details();
            const parts = Object.fromEntries(Object.entries(details).map(([name, value]) => [name, encodeURIComponent(value)]));
            t._places.replaceChildren(...PLACES.map(([name, icon, address]) => {
                const link = webui.create('a', { href: address(parts), target: '_blank', rel: 'noopener noreferrer' });
                link.append(webui.create('webui-icon', { icon }), webui.create('span', { text: name }));
                return link;
            }));
            t._save.hidden = !t.getPicture && !t.getAttribute('image');
            t._said.textContent = '';
            t._menu.showPopover();
            t.place();
            t._places.firstElementChild.focus();
            // Most people who share want the link, so it's copied without another press.
            t.copyLink();
        },
        /* Beside the button: under it, or over it where there's no room, and never past the window's sides. */
        place() {
            const t = this;
            const at = t._button.getBoundingClientRect();
            const { offsetWidth: w, offsetHeight: h } = t._menu;
            const top = at.bottom + 6 + h > innerHeight && at.top - 6 - h > 0 ? at.top - 6 - h : at.bottom + 6;
            t._menu.style.left = `${Math.max(8, Math.min(at.left, innerWidth - w - 8))}px`;
            t._menu.style.top = `${Math.max(8, Math.min(top, innerHeight - h - 8))}px`;
        },
        close() {
            if (this._menu.matches(':popover-open')) this._menu.hidePopover();
        },
        async copyLink() {
            const t = this;
            const { url } = t.details();
            try {
                await navigator.clipboard.writeText(url);
                t._said.textContent = 'Link copied';
            } catch {
                // (There's no clipboard without https, so the address is shown to be copied by hand)
                t._said.textContent = url;
            }
            // (What it says makes the menu taller)
            if (t._menu.matches(':popover-open')) t.place();
        },
        async savePicture() {
            const t = this;
            try {
                const file = await t.picture();
                const link = webui.create('a', { href: URL.createObjectURL(file), download: file.name });
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 60000);
                t._said.textContent = 'Picture saved. Add it to a post in Instagram or any other app.';
            } catch {
                t._said.textContent = 'The picture couldn\'t be made. Copy the link instead.';
            }
        },
        shadowTemplate: `
<button class="open" part="button" type="button" aria-haspopup="true" aria-expanded="false"><webui-icon icon="share"></webui-icon><span>Share</span></button>
<div class="menu" popover role="group" aria-label="Share">
<div class="places"></div>
<button class="copy" type="button"><webui-icon icon="link"></webui-icon><span>Copy Link</span></button>
<button class="save" type="button"><webui-icon icon="download"></webui-icon><span>Save Picture</span></button>
<output></output>
</div>
<style type="text/css">
:host { display:inline-block; }
.open, .menu button { font:inherit; cursor:pointer; display:flex; align-items:center; gap:8px; }
.open { min-height:44px; padding:0 14px; border:0; border-radius:var(--corners, 8px); background:var(--color-button, #0b78ce); color:var(--color-button-offset, #fff); }
.menu { position:fixed; margin:0; box-sizing:border-box; width:min(280px, 100vw - 16px); max-height:calc(100vh - 16px); overflow:auto; padding:8px; border:1px solid rgb(125 125 125 / 45%); border-radius:var(--corners, 8px); background:var(--color-background, #fff); color:var(--color-background-offset, #000); box-shadow:0 8px 28px rgb(0 0 0 / 40%); }
.menu a, .menu button { display:flex; box-sizing:border-box; width:100%; min-height:44px; align-items:center; gap:12px; padding:0 12px; border:0; border-radius:var(--corners, 8px); background:none; color:inherit; text-align:left; text-decoration:none; }
.menu a:hover, .menu button:hover { background:rgb(125 125 125 / 25%); }
.menu webui-icon { font-size:1.3em; }
output { display:block; margin:4px 12px; font-size:0.9em; overflow-wrap:anywhere; }
output:empty { margin:0; }
:host([compact]) .open { justify-content:center; min-width:44px; padding:0; font-size:1.2em; }
:host([compact]) .open span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
[hidden] { display:none !important; }
button:focus-visible, a:focus-visible { outline:var(--focus-outline, 3px solid currentColor); outline-offset:-3px; }
.open:focus-visible { outline-offset:var(--focus-offset, 2px); }
</style>
`
    });
}
