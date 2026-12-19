/*!
 * Web UI User Text - https://webui.stoicdreams.com/components#webui-user-text
 * Shows text that visitors wrote (posts, comments) with basic markdown, and never as HTML.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2026 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    // Everything here is built with createElement and textContent. Text is never parsed as HTML (no innerHTML, no
    // insertAdjacentHTML, no mdparse, no webui.sanitize), so a <script> or <img onerror> someone typed shows as the
    // characters they typed. It goes into this component's shadow root, where the loader's {PLACEHOLDER} replacement
    // and data-* handling never reach. Only these elements are ever made, and only links get attributes.
    const ELEMENTS = new Set(['p', 'br', 'strong', 'em', 'code', 'pre', 'ul', 'ol', 'li', 'blockquote', 'a', 'span']);
    const LINK_REL = 'nofollow ugc noopener noreferrer';
    const MAX_DEPTH = 3;
    const PENDING_NOTE = 'Links in this post will work once the team has reviewed them.';

    function make(tag, text) {
        if (!ELEMENTS.has(tag)) throw new Error(`webui-user-text never makes <${tag}>`);
        const el = document.createElement(tag);
        if (text) el.textContent = text;
        return el;
    }

    // An address a link may go to: http or https only, with a host that has a dot, and no user name or password, which
    // could make https://bank.example@evil.example read as the bank.
    function safeUrl(raw) {
        let url;
        try { url = new URL(raw); } catch (_) { return null; }
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
        if (url.username || url.password) return null;
        if (!url.hostname.includes('.')) return null;
        return url;
    }

    function link(url, label) {
        const a = make('a');
        a.setAttribute('href', url.href);
        a.setAttribute('rel', LINK_REL);
        a.setAttribute('target', '_blank');
        // The real host is always shown, in punycode for look-alike letters (URL.hostname gives it that way), so
        // [your bank](https://evil.example) can't hide where it goes.
        if (label === undefined) {
            a.textContent = url.href;
        } else {
            a.textContent = label;
            const host = make('span', ` (${url.hostname})`);
            host.className = 'host';
            a.append(host);
        }
        return a;
    }

    const isWordChar = ch => !!ch && /[\p{L}\p{N}_]/u.test(ch);
    const MD_LINK = /\[([^\[\]\n]{1,300})\]\(([^()\s]{1,2000})\)/y;
    const AUTO_LINK = /https?:\/\/[^\s<>()"'`]+/iy;

    // Inline markdown: `code`, [text](https://...), https://..., **bold**, *italic* and _italic_. Anything else, and
    // anything unclosed, is kept as typed.
    function inline(text, options, depth = 0) {
        const out = document.createDocumentFragment();
        let plain = '';
        const flush = () => {
            if (plain) out.append(document.createTextNode(plain));
            plain = '';
        };
        const add = node => {
            flush();
            out.append(node);
        };
        let i = 0;
        while (i < text.length) {
            const ch = text[i];
            if (ch === '`') {
                const end = text.indexOf('`', i + 1);
                if (end > i + 1) {
                    add(make('code', text.slice(i + 1, end)));
                    i = end + 1;
                    continue;
                }
            } else if (ch === '[') {
                MD_LINK.lastIndex = i;
                const m = MD_LINK.exec(text);
                if (m) {
                    // ![image](...) stays as typed, address and all: a post never loads an image, which would tell its
                    // host who read it, and isn't a link either.
                    const url = options.links && text[i - 1] !== '!' ? safeUrl(m[2]) : null;
                    if (url) add(link(url, m[1]));
                    else plain += m[0];
                    i += m[0].length;
                    continue;
                }
            } else if ((ch === 'h' || ch === 'H') && !isWordChar(text[i - 1])) {
                AUTO_LINK.lastIndex = i;
                const m = AUTO_LINK.exec(text);
                if (m) {
                    // A sentence's last full stop or comma is not part of its address.
                    const raw = m[0].replace(/[.,;:!?]+$/, '');
                    const url = options.links ? safeUrl(raw) : null;
                    if (url) add(link(url));
                    else plain += raw;
                    i += raw.length;
                    continue;
                }
            } else if (ch === '*' && text[i + 1] === '*' && depth < MAX_DEPTH) {
                const end = text.indexOf('**', i + 2);
                if (end > i + 2) {
                    const strong = make('strong');
                    strong.append(inline(text.slice(i + 2, end), options, depth + 1));
                    add(strong);
                    i = end + 2;
                    continue;
                }
            } else if ((ch === '*' || (ch === '_' && !isWordChar(text[i - 1]))) && depth < MAX_DEPTH && text[i + 1] && text[i + 1] !== ' ' && text[i + 1] !== ch) {
                let end = text.indexOf(ch, i + 1);
                // snake_case stays as typed: a closing _ must end a word.
                while (ch === '_' && end !== -1 && isWordChar(text[end + 1])) end = text.indexOf(ch, end + 1);
                if (end > i + 1 && text[end - 1] !== ' ') {
                    const em = make('em');
                    em.append(inline(text.slice(i + 1, end), options, depth + 1));
                    add(em);
                    i = end + 1;
                    continue;
                }
            }
            plain += ch;
            i++;
        }
        flush();
        return out;
    }

    // Lines that belong together, separated by line breaks.
    function lines(parent, list, options) {
        list.forEach((line, index) => {
            if (index) parent.append(make('br'));
            parent.append(inline(line, options));
        });
        return parent;
    }

    const FENCE = /^\s*```/;
    const QUOTE = /^\s*>\s?(.*)$/;
    const BULLET = /^\s*[-*+]\s+(.*)$/;
    const NUMBER = /^\s*\d{1,9}[.)]\s+(.*)$/;
    const CONTINUED = /^\s{2,}\S/;

    // Paragraphs, ``` code blocks, > quotes, and - or 1. lists. Headings, tables, images, and HTML are kept as typed.
    function blocks(text, options, depth = 0) {
        const out = document.createDocumentFragment();
        const rows = text.split('\n');
        let paragraph = [];
        const flush = () => {
            if (paragraph.length) out.append(lines(make('p'), paragraph, options));
            paragraph = [];
        };
        let i = 0;
        while (i < rows.length) {
            const row = rows[i];
            if (FENCE.test(row)) {
                flush();
                const code = [];
                i++;
                while (i < rows.length && !FENCE.test(rows[i])) code.push(rows[i++]);
                i++;
                const pre = make('pre');
                pre.append(make('code', code.join('\n')));
                out.append(pre);
                continue;
            }
            if (!row.trim()) {
                flush();
                i++;
                continue;
            }
            if (depth < MAX_DEPTH && QUOTE.test(row)) {
                flush();
                const quoted = [];
                while (i < rows.length && QUOTE.test(rows[i])) quoted.push(QUOTE.exec(rows[i++])[1]);
                const quote = make('blockquote');
                quote.append(blocks(quoted.join('\n'), options, depth + 1));
                out.append(quote);
                continue;
            }
            const kind = BULLET.test(row) ? BULLET : NUMBER.test(row) ? NUMBER : null;
            if (kind) {
                flush();
                const list = make(kind === BULLET ? 'ul' : 'ol');
                while (i < rows.length && kind.test(rows[i])) {
                    const item = [kind.exec(rows[i++])[1]];
                    while (i < rows.length && CONTINUED.test(rows[i]) && !BULLET.test(rows[i]) && !NUMBER.test(rows[i])) item.push(rows[i++].trim());
                    list.append(lines(make('li'), item, options));
                }
                out.append(list);
                continue;
            }
            paragraph.push(row);
            i++;
        }
        flush();
        return out;
    }

    // Drops the last of a marker that has no partner, such as the opening ** of bold a preview's cut ended inside, so
    // it isn't shown as typed.
    function dropUnpaired(text, marker) {
        const count = text.split(marker).length - 1;
        if (count % 2 === 0) return text;
        const at = text.lastIndexOf(marker);
        return text.slice(0, at) + text.slice(at + marker.length);
    }

    // One line for a list of posts: block markers become plain text (a list item starts with •), code fences go, and in
    // a post cut short (ending with …), bold, italic, or code the cut left open loses its marker. Links never work here.
    function preview(text) {
        const parts = [];
        let fenced = false;
        text.split('\n').forEach(row => {
            if (FENCE.test(row)) { fenced = !fenced; return; }
            let line = row.trim();
            if (!line) return;
            if (!fenced) {
                while (QUOTE.test(line)) line = QUOTE.exec(line)[1].trim();
                const item = BULLET.exec(line) || NUMBER.exec(line);
                if (item) line = `• ${item[1]}`;
            }
            if (line) parts.push(line);
        });
        let value = parts.join(' ');
        const cut = value.endsWith('…');
        if (cut) value = value.slice(0, -1);
        // Only a cut post is tidied: a * someone typed in a whole post, such as 2 * 3, stays as typed.
        if (cut) {
            value = dropUnpaired(value, '**');
            // A single * once the ** pairs are counted out, then `.
            const singles = value.replace(/\*\*/g, '');
            if ((singles.split('*').length - 1) % 2) {
                const at = value.search(/(?<!\*)\*(?!\*)[^*]*$/);
                if (at !== -1) value = value.slice(0, at) + value.slice(at + 1);
            }
            value = dropUnpaired(value, '`');
        }
        const p = make('p');
        p.append(inline(value.trimEnd() + (cut ? '…' : ''), { links: false }));
        return p;
    }

    /**
     * Visitors' text as elements: basic markdown, and nothing else. options.links lets links work, which is only for
     * text whose links a person has approved. options.preview makes it one line for a list (see preview).
     */
    function render(text, options = {}) {
        const value = `${text ?? ''}`.replace(/\r\n?/g, '\n');
        if (options.preview === true) return preview(value);
        return blocks(value, { links: options.links === true });
    }

    webui.define('webui-user-text', {
        flags: ['links', 'pending', 'preview'],
        constructor() {
            const t = this;
            t._text = t.template.querySelector('#text');
            t._note = t.template.querySelector('#note');
            t._note.textContent = PENDING_NOTE;
            t._value = '';
        },
        attrChanged(property) {
            const t = this;
            if (property === 'links' || property === 'pending' || property === 'preview') t.update();
        },
        props: {
            text: {
                get() { return this._value; },
                set(value) { this.setText(value); }
            }
        },
        /**
         * Show text. options.links lets its links work, once a person has approved them. options.pending says its links
         * wait for review. Without options, the links and pending flags decide.
         */
        setText(text, options) {
            const t = this;
            t._value = `${text ?? ''}`;
            if (options) {
                t.toggleAttribute('links', options.links === true);
                t.toggleAttribute('pending', options.pending === true);
            }
            t.update();
        },
        /** For data-subscribe: text, or { text, links, pending }. */
        setValue(value) {
            const t = this;
            if (value && typeof value === 'object') {
                t.setText(value.text, { links: value.links === true, pending: value.pending === true });
            } else {
                t.setText(value);
            }
        },
        update() {
            const t = this;
            // Built off the page, then put in once.
            t._text.replaceChildren(render(t._value, { links: t.hasAttribute('links'), preview: t.hasAttribute('preview') }));
            t._note.hidden = !t.hasAttribute('pending');
        },
        shadowTemplate: `
<div id="text" part="text"></div>
<p id="note" part="note" hidden></p>
<style type="text/css">
:host {
display:block;
overflow-wrap:anywhere;
}
#text > :first-child { margin-top:0; }
#text > :last-child { margin-bottom:0; }
p, ul, ol, pre, blockquote {
margin:0 0 var(--padding, 8px);
unicode-bidi:plaintext;
}
ul, ol { padding-inline-start:1.5em; }
code {
font-family:var(--font-family-mono, monospace);
font-size:0.92em;
background:var(--color-field, rgba(127,127,127,0.12));
border-radius:calc(var(--corners, 8px) / 2);
padding:0 0.25em;
}
pre {
overflow:auto;
background:var(--color-field, rgba(127,127,127,0.12));
border-radius:var(--corners, 8px);
padding:var(--padding, 8px);
white-space:pre;
}
pre code { background:none; padding:0; }
blockquote {
border-inline-start:3px solid var(--color-line, rgba(127,127,127,0.4));
padding-inline-start:var(--padding, 8px);
color:var(--color-muted, inherit);
}
a { color:var(--color-link, inherit); }
a:focus-visible {
outline:var(--focus-outline, 2px solid currentColor);
outline-offset:var(--focus-offset, 2px);
}
.host { opacity:0.75; }
#note {
margin:var(--padding, 8px) 0 0;
font-size:0.85em;
color:var(--color-muted, inherit);
}
</style>
`
    });
}
