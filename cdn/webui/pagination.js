/*!
 * Web UI Pagination - https://webui.stoicdreams.com/components#webui-pagination
 * A component for displaying and managing pagination controls within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    // Every pagination offers a page size, and the choice is shared, so picking 50 per page applies to every list.
    const perPageKey = 'session-pagination-per-page';
    const perPageEvent = 'webui-pagination-per-page';
    const defaultPerPageSizes = [10, 20, 50, 100];
    function parseSizes(value) {
        return `${value || ''}`.split(/[\s,|;]+/).map(v => parseInt(v)).filter(v => v > 0);
    }
    webui.define('webui-pagination', {
        preload: "button",
        _page: 1,
        _perPage: 20,
        _pageCount: 0,
        _totalCount: 0,
        constructor() {
            const t = this;
            t._input = t.template.querySelector('input');
            t._slot = t.template.querySelector('slot');
            t._prev = t.template.querySelector('div.prev');
            t._pages = t.template.querySelector('div.pages');
            t._next = t.template.querySelector('div.next');
            t._btnFirst = t.template.querySelector('webui-button.first');
            t._btnPrev = t.template.querySelector('webui-button.prev');
            t._btnNext = t.template.querySelector('webui-button.next');
            t._btnLast = t.template.querySelector('webui-button.last');
            t._total = t.template.querySelector('.total > strong');
            t._perPageSelect = t.template.querySelector('select');
            t._perPageSelect.addEventListener('change', _ => {
                const value = parseInt(t._perPageSelect.value);
                if (!value) return;
                webui.setData(perPageKey, value);
                t.choosePerPage(value);
                document.dispatchEvent(new CustomEvent(perPageEvent, { detail: value }));
            });
            t._onSharedPerPage = ev => t.applySharedPerPage(ev.detail);
            t._data = undefined;
            t._index = 0;
            t._input.value = 1;
            t._btnFirst.addEventListener('click', _ => {
                if (t.page === 1) return;
                t.setValue(1);
            });
            t._btnPrev.addEventListener('click', _ => {
                if (t.page > 1) {
                    t.setValue(t.page - 1);
                } else if (t.loop !== undefined) {
                    t.setValue(t.pageCount);
                }
            });
            t._btnNext.addEventListener('click', _ => {
                if (t.page < t.pageCount) {
                    t.setValue(t.page + 1);
                } else if (t.loop !== undefined) {
                    t.setValue(1);
                }
            });
            t._btnLast.addEventListener('click', _ => {
                if (t.page === t.pageCount) return;
                t.setValue(t.pageCount);
            });
            t._input.addEventListener('input', _ => {
                const typed = parseInt(t._input.value);
                if (!typed) return;
                // A page past the last one goes to the last one.
                const page = t.pageCount > 0 ? Math.min(typed, t.pageCount) : typed;
                if (page !== t.page) t.setValue(page);
                if (typed !== t.page) t._input.value = t.page;
            });
        },
        props: {
            'page': {
                get() { return this._page; },
                set(v) {
                    const t = this;
                    // A number, since text such as "2" would make the next page "21".
                    v = parseInt(v);
                    if (!v || t._page === v) return;
                    t._page = v;
                    t._index = t.page - 1;
                    t.value = t.page;
                    t._input.value = t.page;
                    t.process();
                }
            },
            'perPage': {
                get() { return this._perPage; },
                set(v) {
                    const t = this;
                    v = parseInt(v);
                    if (!v || t._perPage === v) return;
                    t._perPage = v;
                    t.calcPageCount();
                    t.renderPerPageOptions();
                    // A larger page size can leave the current page past the end.
                    if (t._pageCount > 0 && t._page > t._pageCount) {
                        t.page = t._pageCount;
                        return;
                    }
                    t.process();
                }
            },
            'totalCount': {
                get() { return this._totalCount; },
                set(v) {
                    const t = this;
                    if (typeof v !== 'number' || t._totalCount === v) return;
                    t._totalCount = v || 0;
                    t._total.innerText = v.toLocaleString('en-US');
                    t.calcPageCount();
                    // Fewer rows, such as after some were deleted, can leave the current page past the end.
                    if (t._pageCount > 0 && t._page > t._pageCount) {
                        t.page = t._pageCount;
                        return;
                    }
                    t.process();
                }
            },
            'pageCount': {
                get() { return this._pageCount; }
            }
        },
        calcPageCount() {
            const t = this;
            t._pageCount = Math.ceil(t._totalCount / t._perPage);
            t.setAttribute('page-count', t._pageCount);
        },
        attr: ['data-current', 'data-subscribe', 'value', 'page', 'per-page', 'per-page-options', 'hide-per-page', 'hide-prev-next-buttons', 'hide-pages', 'loop', 'max-pages'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'perPage':
                    const num = parseInt(value);
                    if (`${num}` === value) {
                        t.perPage = num;
                    }
                    t.updatePerPage();
                    break;
                case 'hidePerPage':
                    t.updatePerPage();
                    break;
                case 'page':
                case 'value':
                    t.setValue(value || 1);
                    break;
                case 'maxPages':
                    t.maxPages = parseInt(value) || 0;
                    break;
                case 'perPageOptions':
                    t.updatePerPage();
                    break;
            }
        },
        /**
         * Work out the page sizes to offer: per-page-options when set, otherwise 10, 20, 50, and 100, plus the per-page
         * the developer chose. A pagination of one item at a time, or with hide-per-page, has no selector.
         */
        updatePerPage() {
            const t = this;
            if (!t._perPageReady) return;
            const own = parseInt(t.getAttribute('per-page')) || 0;
            const enabled = !t.hasAttribute('hide-per-page') && own !== 1;
            let sizes = parseSizes(t.getAttribute('per-page-options'));
            if (!sizes.length) sizes = [...defaultPerPageSizes];
            if (own > 0 && !sizes.includes(own)) sizes.push(own);
            sizes.sort((a, b) => a - b);
            t._perPageSizes = enabled ? sizes : [];
            t.toggleAttribute('has-per-page', enabled);
            t.renderPerPageOptions();
            if (!enabled) return;
            const saved = parseInt(webui.getData(perPageKey));
            if (sizes.includes(saved)) {
                t.choosePerPage(saved);
            } else if (!sizes.includes(t.perPage)) {
                t.choosePerPage(sizes[0]);
            }
        },
        renderPerPageOptions() {
            const t = this;
            const select = t._perPageSelect;
            if (!select) return;
            const sizes = [...(t._perPageSizes || [])];
            // A size set in code, such as a report's, still shows as the current choice.
            if (sizes.length && !sizes.includes(t.perPage)) sizes.push(t.perPage);
            sizes.sort((a, b) => a - b);
            const key = sizes.join(',');
            if (select._sizes !== key) {
                select._sizes = key;
                select.replaceChildren(...sizes.map(size => webui.create('option', { value: `${size}`, text: `${size}` })));
            }
            if (select.value !== `${t.perPage}`) select.value = `${t.perPage}`;
        },
        /** Change the page size as a person's choice, firing a per-page event so components that load each page, such as webui-report, reload. */
        choosePerPage(value) {
            const t = this;
            if (!value || value === t.perPage) return;
            t.perPage = value;
            t.dispatchEvent(new CustomEvent('per-page', { detail: value, bubbles: true, composed: true }));
        },
        applySharedPerPage(value) {
            const t = this;
            if (!t._perPageSizes?.includes(value)) return;
            t.choosePerPage(value);
        },
        disconnected() {
            document.removeEventListener(perPageEvent, this._onSharedPerPage);
        },
        reconnected() {
            document.addEventListener(perPageEvent, this._onSharedPerPage);
        },
        connected() {
            const t = this;
            document.addEventListener(perPageEvent, t._onSharedPerPage);
            t._perPageReady = true;
            t.updatePerPage();
            let data = '';
            if (t._slot.assignedElements().length) {
                const ch = [];
                t._slot.assignedElements().forEach(node => {
                    ch.push(node.innerText);
                });
                data = ch.join('\n');
                t.setData(data);
            }

            const ds = [t.dataset.subscribe, t.dataset.bind].filter(Boolean).join('|');
            if (!ds) return;
            ds.split('|').forEach(ds => {
                const kt = ds.split(':').map(part => part.trim());
                if (kt.length !== 2) return;
                if (kt[1] === 'setData') {
                    let attempts = 0;
                    function tryGetData() {
                        if (t._data && t._data.length) return;
                        data = webui.getData(kt[0]);
                        if (data) {
                            t.setData(data);
                        } else if (++attempts < 5) {
                            setTimeout(() => tryGetData(), 100 * attempts);
                        }
                    }
                    tryGetData();
                }
            });
            t.process();
        },
        processData() {
            const t = this;
            if (!t._data || !t._data.forEach) return;
            let current = t._currentData || {};
            if (t._data.length === 0) {
                t.page = 1;
                t.totalCount = 0;
                // Nothing is left to show, rather than what was shown last.
                current = t.perPage === 1 ? undefined : [];
                t._currentData = current;
                if (t.dataCurrent) {
                    webui.setData(t.dataCurrent, current);
                }
                t.render();
                return;
            }
            t.totalCount = t._data.length;
            if (t.page > t.pageCount) {
                t.page = t.pageCount;
                t._index = t.page - 1;
                t.value = t.page;
            }
            if (t.perPage === 1) {
                current = t._data[t._index];
            } else {
                current = t._data.slice(t._index * t.perPage, t.page * t.perPage);
            }
            t._currentData = current;
            webui.setData(t.dataCurrent, current);
        },
        process() {
            const t = this;
            const pid = webui.uuid();
            t._pid = pid;
            setTimeout(() => {
                if (t._pid !== pid) return;
                t.processData();
                t.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
                const bound = [t.dataset.subscribe, t.dataset.bind].filter(Boolean).join('|');
                if (bound) {
                    bound.split('|').forEach(ds => {
                        const dk = ds.split(':').map(part => part.trim());
                        if (dk.length === 1) return;
                        if (dk[1] === 'setValue') {
                            webui.setData(dk[0], t.page);
                        }
                    });
                }
                if (t._pid !== pid) return;
                t.render();
            }, 100);
        },
        render() {
            const t = this;
            const rid = webui.uuid();
            t._rid = rid;
            setTimeout(() => {
                if (t._rid !== rid) return;
                if (!t.hasChanges) return;
                if (t.page === 1) {
                    t._btnFirst.setAttribute('disabled', 'true');
                } else {
                    t._btnFirst.removeAttribute('disabled');
                }
                if (t.page === t.pageCount) {
                    t._btnLast.setAttribute('disabled', 'true');
                } else {
                    t._btnLast.removeAttribute('disabled');
                }
                const cw = `${t.page}`.length + 5;
                t._input.style.width = `${cw}ch`;
                t._pages.querySelectorAll('webui-button').forEach(b => b.remove());
                if (!t.hidePages && t.maxPages !== 0) {
                    const mp = t.maxPages === undefined ? 10 : Math.abs(t.maxPages);
                    const pl = Math.floor(mp / 2);
                    let ps = t.page - pl;
                    if (ps < 1) {
                        ps = 1;
                    }
                    let pr = ps + mp - 1;
                    if (pr > t.pageCount) {
                        pr = t.pageCount;
                        if (ps > 1) {
                            ps = Math.max(1, pr - (mp - 1));
                        }
                    }
                    for (let pn = ps; pn <= pr; ++pn) {
                        if (pn === t.page) {
                        } else {
                            const pageNumber = pn;
                            const page = webui.create('webui-button', { html: `${pageNumber}`, 'aria-label': `Page ${pageNumber}` });
                            page.addEventListener('click', _ => {
                                t.setValue(pageNumber);
                            });
                            if (pageNumber < t.page) {
                                t._pages.insertBefore(page, t._input);
                            } else {
                                t._pages.appendChild(page);
                            }
                        }
                    }
                }
                t._hasRendered = true;
            }, 100);
        },
        setValue(value) {
            const t = this;
            value = value || 1;
            if (typeof value === 'string') {
                value = parseInt(value) || 1;
            }
            if (typeof value !== 'number') return;
            if (value < 1) {
                value = 1;
            }
            if (value === t.page) return;
            t.page = value;
        },
        setData(value) {
            const t = this;
            if (typeof value === 'string') {
                try {
                    // Empty text is an empty list, not a list holding one empty row.
                    value = value ? JSON.parse(value) : [];
                } catch (ex) {
                    return;
                }
            }
            if (value === undefined || value === null) {
                if (t._data?.length) {
                    t._data = [];
                    t.process();
                }
                return;
            }
            if (!value.forEach) {
                value = [value];
            }
            if (JSON.stringify(t._data) === JSON.stringify(value)) return;
            if (t._data !== value) {
                t._data = value;
                t.process();
            }
        },
        shadowTemplate: `
<div class="spacer-left"></div>
<div class="prev">
<webui-button class="first" start-icon="caret-line|rotate:270|fill" aria-label="First page"></webui-button>
<webui-button class="prev" start-icon="caret|rotate:270|fill" aria-label="Previous page"></webui-button>
</div>
<div class="pages">
<input type="number" value="1" min="1" aria-label="Page number" />
</div>
<div class="next">
<webui-button class="next" start-icon="caret|rotate:90|fill" aria-label="Next page"></webui-button>
<webui-button class="last" start-icon="caret-line|fill|rotate:90" aria-label="Last page"></webui-button>
</div>
<div class="spacer-right"></div>
<div class="total"><label class="per-page">Per page <select aria-label="Items per page"></select></label><span>Total: </span><strong>0</strong></div>
<pre><slot></slot></pre>
<style type="text/css">
/* hide-prev-next-buttons leaves only the page numbers and the page field. */
:host([hide-prev-next-buttons]) div.prev,
:host([hide-prev-next-buttons]) div.next {
display:none;
}
:host {
display:grid;
/* The page buttons can wrap onto more rows, so the bar is never wider than a narrow drawer it sits in. */
grid-template-columns:auto max-content minmax(0, max-content) max-content 0;
gap:var(--padding);
}
:host([page-count="2"]) .first,
:host([page-count="2"]) .last,
:host([page-count="3"]) .first,
:host([page-count="3"]) .last,
:host([page-count="4"]) .first,
:host([page-count="4"]) .last,
:host([page-count="1"]) .prev,
:host([page-count="1"]) .next,
:host([page-count="0"]),
:host(:not([page-count])) {
display:none;
}
div.prev,
div.pages,
div.next {
display:flex;
gap:var(--padding);
}
div.pages {
flex-wrap:wrap;
justify-content:center;
}
div.total {
display:flex;
flex-wrap:wrap;
row-gap:calc(var(--padding) / 2);
grid-column:1/5;
align-items: center;
justify-content: right;
}
div.total > span {
padding: 0 0.5ch 0 0;
}
label.per-page {
display:none;
align-items:center;
gap:0.5ch;
margin-left:auto;
margin-right:2ch;
}
:host([has-per-page]) label.per-page {
display:flex;
}
/* The native look ignores the background on some systems, such as WebKitGTK, leaving light text on a light box. */
select {
appearance:none;
background-color:color-mix(in srgb, var(--theme-color) 80%, white);
background-image:linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%);
background-position:right calc(var(--padding) + 5px) center, right var(--padding) center;
background-size:5px 5px;
background-repeat:no-repeat;
color:var(--theme-color-offset);
border:none;
border-radius:var(--corners);
padding:calc(var(--padding) / 2) calc(var(--padding) * 2 + 10px) calc(var(--padding) / 2) var(--padding);
font:inherit;
cursor:pointer;
}
select option {
background-color:var(--theme-color);
color:var(--theme-color-offset);
}
select:focus-visible,
input[type="number"]:focus-visible {
outline:2px solid var(--theme-color-offset, currentColor);
outline-offset:2px;
}
input[type="number"] {
background-color:color-mix(in srgb, var(--theme-color) 80%, white);
color:var(--theme-color-offset);
border:none;
box-sizing:border-box;
padding:var(--padding);
text-align:center;
border-radius:var(--corners);
}
:host([page-count="1"]) input[type="number"] {
cursor:default;
pointer-events:none;
}
:host([page-count="1"]) .pages {
display:none;
}
pre {display:none;}
</style>`
    });
}
