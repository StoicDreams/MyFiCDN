/*!
 * Web UI Gallery - https://webui.stoicdreams.com/components#webui-gallery
 * A component for displaying and managing image and video galleries within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2026 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const videoFile = /\.(mp4|webm|ogv|mov)([?#]|$)/i;
    const fileName = src => {
        const name = `${src || ''}`.split(/[?#]/)[0].split('/').pop() || '';
        try {
            return decodeURIComponent(name);
        } catch {
            // A name with a plain % in it, such as 100%.png, is shown as it is.
            return name;
        }
    };
    /** A gallery item from JSON: `{ name, src, poster, type }`, where `type: 'video'` or a video file makes it a video. */
    const fromJson = item => ({
        name: `${item.name ?? fileName(item.src)}`,
        src: `${item.src || ''}`,
        poster: item.poster ? `${item.poster}` : '',
        video: item.type === 'video' || (item.type !== 'image' && videoFile.test(item.src || '')),
    });
    /** A gallery item from an `<img>`, `<video>`, `<webui-loop-video>`, or `<webui-image-stack>` written inside the gallery. */
    const fromElement = el => {
        const tag = el.localName;
        if (tag === 'webui-image-stack') {
            // The stack itself is shown in the viewer; its first image is its card.
            const first = el.querySelector(':scope > img');
            const src = first?.getAttribute('src') || '';
            const name = el.getAttribute('title') || el.getAttribute('aria-label') || first?.getAttribute('alt') || fileName(src);
            return { name, src, poster: '', video: false, stack: el };
        }
        const src = el.getAttribute('src') || el.querySelector('source')?.getAttribute('src') || '';
        const name = el.getAttribute('title') || el.getAttribute('alt') || el.getAttribute('aria-label') || fileName(src);
        return { name, src, poster: el.getAttribute('poster') || '', video: tag !== 'img' };
    };
    // The tallest the viewer gets, and the height an image stack is shown at.
    const viewerCap = 'calc(0.65 * var(--main-height))';
    const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
    webui.define("webui-gallery", {
        preload: 'flex cards card',
        attr: ['src', 'card-width'],
        constructor() {
            const t = this;
            // The viewer (the shown item and its name) stays in view while the cards below it are scrolled through.
            t.viewer = webui.create('div', { class: 'gallery-viewer' });
            t.flexImage = webui.create('webui-flex');
            t.flexName = webui.create('webui-flex');
            t.cards = webui.create('webui-cards');
        },
        /** The items written inside the gallery, which it shows in their place. */
        childItems() {
            return Array.from(this.querySelectorAll(':scope > img, :scope > video, :scope > webui-loop-video, :scope > webui-image-stack'))
                .map(fromElement)
                .filter(item => item.src);
        },
        async loadItems() {
            const t = this;
            let items = t.childItems();
            if (!items.length && !t.src) {
                // Children parsed after the gallery was connected are there by the next frame.
                await nextFrame();
                items = t.childItems();
            }
            if (items.length || !t.src) return items;
            try {
                const result = await fetch(t.src);
                if (!result.ok) return [];
                const list = await result.json();
                return Array.isArray(list) ? list.filter(item => item && item.src).map(fromJson) : [];
            } catch {
                return [];
            }
        },
        cardHeight() {
            const t = this;
            if (!t.cardWidth) return '100px';
            const dim = parseFloat(t.cardWidth);
            return `${dim}` === `${t.cardWidth}` ? `calc(${dim}px - (2 * var(--padding)))` : `calc(${t.cardWidth} - (2 * var(--padding)))`;
        },
        /** Shows an item in the main viewer: an image, or a video with controls. */
        show(item) {
            const t = this;
            t.currentImage = item;
            // An image stack fills the room it is given, so it gets the whole cap.
            t.flexImage.style.height = item.stack ? viewerCap : '';
            t._img.hidden = item.video || !!item.stack;
            t._video.hidden = !item.video;
            // Only the shown stack is in the viewer.
            t.flexImage.querySelectorAll(':scope > webui-image-stack').forEach(s => { if (s !== item.stack) s.remove(); });
            if (item.stack) {
                t._video.pause();
                t._video.removeAttribute('src');
                t._img.removeAttribute('src');
                if (item.stack.parentNode !== t.flexImage) {
                    // The viewer's room, which the stack's images share.
                    item.stack.style.height = '100%';
                    item.stack.style.width = '100%';
                    item.stack.style.maxWidth = '100%';
                    t.flexImage.appendChild(item.stack);
                }
                if (!item.stack.hasAttribute('aria-label')) item.stack.setAttribute('aria-label', item.name);
            } else if (item.video) {
                t._img.removeAttribute('src');
                if (t._video.getAttribute('src') !== item.src) {
                    t._video.poster = item.poster || '';
                    t._video.src = item.src;
                }
                t._video.setAttribute('aria-label', item.name);
            } else {
                t._video.pause();
                t._video.removeAttribute('src');
                t._video.load();
                t._img.src = item.src;
                // The image's name doubles as its description for screen readers.
                t._img.alt = item.name;
            }
            t._name.innerText = item.name;
            t._cardList.forEach(({ card, item: cardItem }) => card.setAttribute('aria-pressed', cardItem === item ? 'true' : 'false'));
        },
        async loadGallery() {
            const t = this;
            const items = await t.loadItems();
            if (!items.length) {
                t.replaceChildren();
                return;
            }
            t.style.display = 'block';
            // The viewer covers the cards that scroll under it, so it takes the background the gallery sits on.
            t.style.background = 'inherit';
            Object.assign(t.viewer.style, { position: 'sticky', top: '0', zIndex: '1', background: 'inherit' });

            t.flexImage.setAttribute('justify', 'center');
            t.flexImage.setAttribute('align', 'center');
            t.flexImage.setAttribute('column', 'true');
            t.flexImage.classList.add('pa-2');
            // Images and videos set the viewer's height, so it has no empty bands above and below them, up to a cap that
            // leaves room below the viewer for a row of cards to choose from.
            const fit = `max-width:100%;max-height:${viewerCap};object-fit:contain;`;
            // height:auto overrides img:not(:only-child) in webui.css, which sizes images in text to 1em, since
            // the viewer's image sits beside its video.
            t._img = webui.create('img', { style: `${fit}height:auto;`, alt: '' });
            t._video = webui.create('video', { style: fit, controls: '', playsinline: '', preload: 'metadata', hidden: '' });
            t.flexImage.appendChild(t._img);
            t.flexImage.appendChild(t._video);

            t.flexName.setAttribute('justify', 'center');
            t.flexName.classList.add('pa-1', 'ma-1');
            t._name = webui.create('p');
            t.flexName.appendChild(t._name);

            t.cards.classList.add('mb-5');
            if (t.cardWidth) {
                t.cards.setAttribute('card-width', t.cardWidth);
            }

            const height = t.cardHeight();
            t._cardList = items.map(item => {
                const card = webui.create('webui-card', { title: item.name, role: 'button', tabindex: '0', 'aria-label': item.name });
                card.style.cursor = 'pointer';
                const thumb = item.video && !item.poster
                    ? webui.create('video', { src: item.src, muted: '', preload: 'metadata', 'aria-hidden': 'true' })
                    : webui.create('div');
                thumb.style.height = height;
                thumb.style.width = '100%';
                if (thumb.localName === 'video') {
                    thumb.style.objectFit = 'cover';
                } else {
                    thumb.style.backgroundImage = `url("${(item.video ? item.poster : item.src).replace(/"/g, '%22')}")`;
                    thumb.style.backgroundRepeat = 'no-repeat';
                    thumb.style.backgroundSize = 'cover';
                    thumb.style.backgroundPosition = 'center center';
                }
                card.appendChild(thumb);
                if (item.video) {
                    card.appendChild(webui.create('webui-icon', { icon: 'circle_play|backing', 'aria-hidden': 'true' }));
                }
                card.addEventListener('click', () => t.show(item));
                card.addEventListener('keydown', ev => {
                    if (ev.key !== 'Enter' && ev.key !== ' ') return;
                    ev.preventDefault();
                    t.show(item);
                });
                t.cards.appendChild(card);
                return { card, item };
            });

            // Built off the page, then put in place of the items it was given, at once.
            const content = document.createDocumentFragment();
            t.viewer.append(t.flexImage, t.flexName);
            content.append(t.viewer, t.cards);
            t.replaceChildren(content);
            t.show(items[0]);
        },
        connected() {
            this.loadGallery();
        }
    });
}
