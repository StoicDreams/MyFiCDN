/*!
 * Web UI Site Search - https://webui.stoicdreams.com/components#webui-site-search
 * A Search bubble on the title bar that finds the passages of the site that answer what a visitor types, from the
 * search index the site's publish builds. It works like webui-page-help, which it is built on.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2026 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const defaultSrc = '/search-index.json';
    const defaultStorageKey = 'webui-site-search-position';
    const indexVersion = 1;
    const maxResults = 10;
    const snippetLength = 180;
    const typingDelayMs = 150;
    // Words too common to tell passages apart.
    const stopWords = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'for', 'from', 'how', 'i',
        'if', 'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'so', 'that', 'the', 'this', 'to', 'was', 'what', 'when',
        'where', 'which', 'who', 'why', 'with', 'you', 'your']);
    const wordPattern = /[\p{L}\p{N}]+/gu;
    const words = text => (`${text || ''}`.toLowerCase().match(wordPattern) || []);
    const terms = text => words(text).filter(word => !stopWords.has(word));
    const indexes = new Map();
    /** Loads and prepares a site's index once per page, however many search bubbles use it. */
    function loadIndex(src) {
        if (!indexes.has(src)) {
            const loading = fetch(src)
                .then(resp => {
                    if (!resp.ok) throw new Error(`Search index ${src} answered ${resp.status}`);
                    return resp.json();
                })
                .then(prepareIndex);
            indexes.set(src, loading);
            // A failed load can be tried again on the next search.
            loading.catch(() => indexes.delete(src));
        }
        return indexes.get(src);
    }
    function prepareIndex(data) {
        if (!data || data.version !== indexVersion || !Array.isArray(data.passages)) {
            throw new Error('The search index is missing or from another version');
        }
        const passages = data.passages.filter(p => p && typeof p.url === 'string' && typeof p.text === 'string').map(p => {
            const counts = new Map();
            const count = (word, weight) => counts.set(word, (counts.get(word) || 0) + weight);
            terms(p.text).forEach(word => count(word, 1));
            // Words in a page title or heading say more about a passage than words in its text.
            terms(`${p.page || ''} ${p.heading || ''}`).forEach(word => count(word, 3));
            return { url: p.url, page: `${p.page || ''}`, heading: `${p.heading || ''}`, text: p.text, counts };
        });
        const documents = new Map();
        passages.forEach(p => p.counts.forEach((_, word) => documents.set(word, (documents.get(word) || 0) + 1)));
        const vocabulary = [...documents.keys()];
        return { passages, documents, vocabulary };
    }
    /** Ranks passages for a query: rarer words count more, and the last word also matches as the start of a word. */
    function rank(index, query) {
        const wanted = terms(query);
        if (!wanted.length) return [];
        const total = index.passages.length;
        const weight = word => Math.log(1 + total / (index.documents.get(word) || total));
        const expanded = wanted.map((term, i) => {
            const matches = [[term, 1]];
            // While typing, the last word is likely unfinished.
            if (i === wanted.length - 1 && term.length >= 2) {
                index.vocabulary.forEach(word => {
                    if (word !== term && word.startsWith(term)) matches.push([word, 0.6]);
                });
            }
            return matches;
        });
        const phrase = wanted.join(' ');
        const scored = [];
        index.passages.forEach(passage => {
            let score = 0;
            let found = 0;
            expanded.forEach(matches => {
                let best = 0;
                matches.forEach(([word, closeness]) => {
                    const tf = passage.counts.get(word);
                    if (!tf) return;
                    best = Math.max(best, closeness * weight(word) * (tf / (tf + 1.2)));
                });
                if (best) found++;
                score += best;
            });
            if (!score) return;
            // Passages holding every word, or the words together, come first.
            score *= 1 + found / expanded.length;
            if (wanted.length > 1 && words(passage.text).join(' ').includes(phrase)) score *= 1.5;
            scored.push({ passage, score });
        });
        return scored.sort((a, b) => b.score - a.score).slice(0, maxResults).map(({ passage, score }) => ({
            url: passage.url,
            page: passage.page,
            heading: passage.heading,
            text: passage.text,
            score,
            snippet: snippetFor(passage.text, wanted),
        }));
    }
    /** The part of a passage around its first matching word, split into plain and matched pieces. */
    function snippetFor(text, wanted) {
        const lower = text.toLowerCase();
        let first = -1;
        wanted.forEach(term => {
            const at = findWord(lower, term, 0);
            if (at !== -1 && (first === -1 || at < first)) first = at;
        });
        let start = first > snippetLength / 3 ? text.lastIndexOf(' ', first - snippetLength / 3) + 1 : 0;
        let end = Math.min(text.length, start + snippetLength);
        if (end < text.length) {
            const space = text.lastIndexOf(' ', end);
            if (space > start) end = space;
        }
        const piece = text.slice(start, end);
        const pieceLower = piece.toLowerCase();
        const marks = [];
        wanted.forEach(term => {
            let at = findWord(pieceLower, term, 0);
            while (at !== -1) {
                const wordEnd = at + (pieceLower.slice(at).match(/^[\p{L}\p{N}]+/u)?.[0].length || term.length);
                marks.push([at, wordEnd]);
                at = findWord(pieceLower, term, wordEnd);
            }
        });
        marks.sort((a, b) => a[0] - b[0]);
        const parts = [];
        let at = 0;
        marks.forEach(([from, to]) => {
            if (from < at) return;
            if (from > at) parts.push({ text: piece.slice(at, from) });
            parts.push({ text: piece.slice(from, to), match: true });
            at = to;
        });
        if (at < piece.length) parts.push({ text: piece.slice(at) });
        if (start > 0) parts.unshift({ text: '… ' });
        if (end < text.length) parts.push({ text: ' …' });
        return parts;
    }
    /** Finds a word that starts with the term, not the term inside another word. */
    function findWord(lower, term, from) {
        let at = lower.indexOf(term, from);
        while (at !== -1) {
            if (at === 0 || !/[\p{L}\p{N}]/u.test(lower[at - 1])) return at;
            at = lower.indexOf(term, at + 1);
        }
        return -1;
    }
    webui.define("webui-site-search", {
        preload: 'page-help icon',
        constructor() {
            const t = this;
            t._help = t.template.querySelector('webui-page-help');
            t._form = t.template.querySelector('form');
            t._input = t.template.querySelector('input');
            t._status = t.template.querySelector('.status');
            t._results = t.template.querySelector('.results');
            t._form.addEventListener('submit', ev => {
                ev.preventDefault();
                t.runSearch();
            });
            t._input.addEventListener('input', () => {
                clearTimeout(t._typing);
                t._typing = setTimeout(() => t.runSearch(), typingDelayMs);
            });
            t._help.addEventListener('page-help-open', () => {
                t.prepare();
                // The panel gives its close button focus as it opens; the search box is what a visitor wants, from the
                // first key they type.
                t._input.focus({ preventScroll: true });
            });
            t._results.addEventListener('click', ev => {
                if (ev.target.closest?.('a')) t.close();
            });
        },
        attr: ['src', 'label', 'heading', 'placeholder', 'storage-key'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'label':
                    t._help.setAttribute('label', value || 'Search');
                    break;
                case 'heading':
                    t._help.setAttribute('heading', value || 'Search');
                    break;
                case 'placeholder':
                    t._input.placeholder = value || 'Search this site';
                    t._input.setAttribute('aria-label', value || 'Search this site');
                    break;
                case 'storageKey':
                    t._help.setAttribute('storage-key', value || defaultStorageKey);
                    break;
                case 'src':
                    t._index = null;
                    break;
            }
        },
        connected() { },
        getSrc() {
            return this.getAttribute('src') || defaultSrc;
        },
        /** Starts loading the index, so it is ready by the time a visitor has typed. */
        prepare() {
            const t = this;
            if (!t._index) {
                t._index = loadIndex(t.getSrc());
                t._index.catch(() => { t._index = null; });
            }
            return t._index;
        },
        /**
         * Finds the passages that best answer the query.
         * Resolves to [{url, page, heading, text, score, snippet: [{text, match}]}], best first.
         */
        async search(query) {
            const index = await this.prepare();
            return rank(index, query);
        },
        async runSearch() {
            const t = this;
            clearTimeout(t._typing);
            const query = t._input.value.trim();
            const run = (t._run || 0) + 1;
            t._run = run;
            if (!query) {
                t._results.replaceChildren();
                t._status.textContent = '';
                return;
            }
            let results;
            try {
                if (!t._ready) t._status.textContent = 'Loading search…';
                results = await t.search(query);
                t._ready = true;
            } catch (ex) {
                if (run !== t._run) return;
                webui.log.warn('Site search failed', ex);
                t._results.replaceChildren();
                t._status.textContent = 'Search is not available right now.';
                return;
            }
            // A slower, older search never replaces a newer one.
            if (run !== t._run) return;
            t.showResults(query, results);
        },
        showResults(query, results) {
            const t = this;
            t._status.textContent = results.length
                ? `${results.length} ${results.length === 1 ? 'result' : 'results'}`
                : `Nothing found for “${query}”.`;
            const items = results.map(result => {
                const item = document.createElement('li');
                const link = document.createElement('a');
                link.href = result.url;
                const title = document.createElement('span');
                title.className = 'title';
                title.textContent = result.heading && result.heading !== result.page
                    ? `${result.page} › ${result.heading}`
                    : result.page || result.url;
                const snippet = document.createElement('span');
                snippet.className = 'snippet';
                result.snippet.forEach(part => {
                    if (part.match) {
                        const mark = document.createElement('mark');
                        mark.textContent = part.text;
                        snippet.append(mark);
                    } else {
                        snippet.append(part.text);
                    }
                });
                link.append(title, snippet);
                item.append(link);
                return item;
            });
            t._results.replaceChildren(...items);
        },
        open() {
            this._help.open?.();
        },
        close() {
            return this._help.close?.();
        },
        isOpen() {
            return !!this._help.isOpen?.();
        },
        shadowTemplate: `
<webui-page-help label="Search" heading="Search" icon="search" place="title-bar" storage-key="${defaultStorageKey}" exportparts="bubble, panel">
<form role="search">
<input type="search" placeholder="Search this site" aria-label="Search this site" autocomplete="off" enterkeyhint="search" spellcheck="false" />
</form>
<p class="status" role="status" aria-live="polite"></p>
<ol class="results"></ol>
</webui-page-help>
<style type="text/css">
:host {
display: contents;
}
form {
margin: 0 0 var(--padding, 0.5em);
}
input {
box-sizing: border-box;
width: 100%;
padding: 0.5em 0.75em;
font: inherit;
color: inherit;
background-color: var(--color-field, transparent);
color: var(--color-field-offset, inherit);
border: 1px solid currentColor;
border-radius: var(--corners, 4px);
}
input:focus-visible {
outline: var(--focus-outline, 2px solid currentColor);
outline-offset: var(--focus-offset, 2px);
}
.status {
margin: 0 0 var(--padding, 0.5em);
opacity: 0.8;
font-size: 0.9em;
}
.status:empty {
display: none;
}
.results {
list-style: none;
margin: 0;
padding: 0;
display: flex;
flex-direction: column;
gap: var(--padding, 0.5em);
}
a {
display: flex;
flex-direction: column;
gap: 0.25em;
padding: var(--padding, 0.5em);
border-radius: var(--corners, 4px);
color: inherit;
text-decoration: none;
}
a:hover {
background-color: rgb(127 127 127 / 15%);
}
a:focus-visible {
outline: var(--focus-outline, 2px solid currentColor);
outline-offset: var(--focus-offset, 2px);
}
.title {
font-weight: bold;
color: var(--color-link, inherit);
}
.snippet {
font-size: 0.9em;
}
mark {
background-color: var(--color-highlight, rgb(255 213 0 / 45%));
color: inherit;
border-radius: 2px;
}
</style>
`
    });
}
