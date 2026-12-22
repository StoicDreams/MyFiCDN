/*!
 * Web UI Table - https://webui.stoicdreams.com/components#webui-table
 * A component for displaying data in tables within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
{
    function getAlign(val) {
        let flagStart = 0, flagEnd = 0;
        val = val.trim();
        if (val[0] === ':') {
            flagStart = 1;
            val = val.substr(1);
        }
        if (val.substr(val.length - 1) === ':') {
            flagEnd = 1;
            val = val.substr(0, val.length - 1);
        }
        return [val.trim(), flagStart ? flagEnd ? 'text-center' : 'text-left' : flagEnd ? 'text-right' : 'text-justify'];
    }
    // Row values come from APIs and visitors, so html columns get them escaped. Escaped text decodes back to the
    // original in attributes and shows literally in content. Braces are escaped so a value can't fill other placeholders.
    function escapeText(text) {
        return webui.escapeForHTML(text).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;');
    }
    function escapeValue(val) {
        if (val === undefined || val === null) return '';
        switch (typeof val) {
            case 'number':
            case 'boolean':
            case 'function':
                return val;
            default:
                return escapeText(`${val}`);
        }
    }
    function fillHtmlTemplate(template, row) {
        if (template.includes('{TEMPLATE_ROWDATA}')) {
            const rowData = escapeText(JSON.stringify(row));
            template = template.replaceAll('{TEMPLATE_ROWDATA}', () => rowData);
        }
        const escaped = {};
        Object.keys(row).forEach(key => {
            escaped[key] = escapeValue(row[key]);
        });
        return webui.replaceAppData(template, escaped);
    }
    // Text templates get row values with their braces swapped for private characters, so a value can't fill a
    // placeholder of the template or the page, then put back.
    const OPEN = '\uE000', CLOSE = '\uE001';
    function guardValue(val) {
        return typeof val === 'string' ? val.replace(/\{/g, OPEN).replace(/\}/g, CLOSE) : val;
    }
    function fillTextTemplate(template, row) {
        const guarded = {};
        Object.keys(row).forEach(key => {
            guarded[key] = guardValue(row[key]);
        });
        return webui.replaceAppData(template, guarded).replace(/\uE000/g, '{').replace(/\uE001/g, '}');
    }
    // How many tables show each row, so its page data goes once none does, rather than building up until the page
    // changes in a table whose rows keep updating.
    const rowUses = new Map();
    function keepRow(id) {
        rowUses.set(id, (rowUses.get(id) || 0) + 1);
    }
    function releaseRow(id) {
        const left = (rowUses.get(id) || 1) - 1;
        if (left > 0) {
            rowUses.set(id, left);
            return;
        }
        rowUses.delete(id);
        webui.setData(`page-tr-${id}`, undefined);
    }
    webui.define('webui-table', {
        _columns: [],
        columnFormats: {},
        constructor() {
            const t = this;
            t._table = webui.create('table');
            t._columnTemplates = {};
            webui.removeElements(t, '[slot="column"]', n => {
                const key = n.dataset.name || n.dataset.key || n.getAttribute('name') || n.getAttribute('key');
                if (key === undefined) return;
                t._columnTemplates[key] = n.innerHTML;
            });
        },
        attr: ['angled', 'bordered', 'columns', 'sortable', 'current-sort', 'current-sort-dir', 'column-formats'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'angled':
                    // Column titles lean at 45 degrees, so a column is only as wide as its values (webui.css).
                    t._table.classList.toggle('angled-headers', value !== null);
                    t.reserveOverhang();
                    break;
                case 'bordered':
                    t._table.classList.toggle('bordered', value !== null);
                    break;
                case 'columnFormats':
                    t.columnFormats = {};
                    if (typeof value === 'string') {
                        const cf = {};
                        value.split(';').forEach(c => {
                            const cv = c.split(':');
                            cf[cv[0]] = cv[1] || 'text';
                        });
                        Object.assign(t.columnFormats, cf);
                    }
                    t.render();
                    break;
                case 'columns':
                    t._columns = [];
                    (value || '').split(';').forEach(c => {
                        c = c.trim();
                        if (c) {
                            t._columns.push(webui.replaceAppData(c));
                        }
                    });
                    t.render();
                    break;
            }
        },
        setData(data) {
            const t = this;
            data = data || {};
            if (typeof data === 'string') {
                data = JSON.parse(data);
            }
            const json = JSON.stringify(data);
            if (t._dataJson === json) return;
            t._dataJson = json;
            t._data = data;
            t.render();
        },
        render() {
            const t = this;
            t._table.innerHTML = '';
            const h = webui.create('tr');
            t._table.appendChild(h);
            const sortable = {};
            if (t.sortable) {
                t.sortable.split(';').forEach(col => {
                    col = col.split(':');
                    const dsb = col.length > 1 ? col[1] : 'asc';
                    if (col.length > 2) {
                        t.defaultSort = col[0];
                        t.defaultSortDir = dsb;
                    }
                    const colName = col[0].trim();
                    sortable[colName] = dsb;
                    if (!t.defaultSort) {
                        t.defaultSort = colName;
                        t.defaultSortDir = dsb;
                    }
                });
                if (t.defaultSort && !t.currentSort) {
                    t.currentSort = t.defaultSort;
                    t.currentSortDir = t.defaultSortDir;
                }
            }
            t._columns.forEach(col => {
                const cs = col.split('|');
                const [display, align] = getAlign(cs[0].trim());
                const key = cs.length > 1 ? cs[1].trim() : display;
                const th = webui.create('th', { 'class': align });
                const isSortable = sortable[key];
                if (isSortable) {
                    const flexAlign = align === 'text-center' ? 'center' : align === 'text-right' ? 'right' : 'left';
                    // A button, so the keyboard reaches the sort too, and the header says which way it sorts.
                    const sortButton = webui.create('button', { type: 'button', class: 'no-select', 'data-sort': key });
                    sortButton.style.width = '100%';
                    const c = webui.create('webui-flex', { align: 'center', justify: flexAlign, gap: 1 });
                    sortButton.appendChild(c);
                    c.appendChild(webui.create('span', { html: display }));
                    if (t.currentSort === key) {
                        th.setAttribute('aria-sort', t.currentSortDir === 'asc' ? 'ascending' : 'descending');
                        const ico = webui.create('webui-icon', { icon: t.currentSortDir === 'asc' ? "caret|fill|rotate:0" : "caret|fill|rotate:180" });
                        c.appendChild(ico);
                    }
                    sortButton.addEventListener('click', _ => {
                        const sortDir = t.currentSort === key ? t.currentSortDir === 'asc' ? 'desc' : 'asc' : sortable[key];
                        t.currentSort = key;
                        t.currentSortDir = sortDir;
                        t.setAttribute('current-sort', key);
                        t.setAttribute('current-sort-dir', sortDir);
                        t.render();
                        // The header is drawn again, so focus goes back to this column's button.
                        [...t.querySelectorAll('button[data-sort]')].find(b => b.dataset.sort === key)?.focus();
                        t.dispatchEvent(new Event('update-sort', { bubbles: true, composed: true }));
                    });
                    th.appendChild(sortButton);
                } else {
                    // In a span, which angled headers turn as one.
                    th.appendChild(webui.create('span', { html: webui.replaceAppData(display) }));
                }
                h.appendChild(th);
            });
            const rowIds = new Set();
            if (t._data && t._data.forEach) {
                const columns = t._columns.map(col => {
                    const cd = col.trim().split('|');
                    let [cm, align] = getAlign(cd[0]);
                    if (cd.length === 2) {
                        cm = cd[1].trim();
                    }
                    const cc = webui.toCamel(cm);
                    const pc = webui.toPascel(cm);
                    return {
                        cm, cc, pc, align,
                        template: t._columnTemplates[cm] || t._columnTemplates[cc] || t._columnTemplates[pc],
                        format: webui.getDefined(t.columnFormats[cm], t.columnFormats[cc], t.columnFormats[pc], undefined),
                    };
                });
                // Rows are built off the page so a render is one DOM insert instead of one per cell.
                const rows = document.createDocumentFragment();
                t._data.forEach(row => {
                    // A list from an API can have gaps, which are left out rather than losing the rows after them.
                    if (!row || typeof row !== 'object') return;
                    if (!row._rowId) {
                        row._rowId = webui.toCamel(webui.uuid()).toLowerCase();
                        webui.setData(`page-tr-${row._rowId}`, row);
                    }
                    if (!rowIds.has(row._rowId)) {
                        rowIds.add(row._rowId);
                        keepRow(row._rowId);
                    }
                    const tr = webui.create('tr');
                    rows.appendChild(tr);
                    columns.forEach(({ cm, cc, pc, align, template, format }) => {
                        const td = webui.create('td', { class: align });
                        tr.appendChild(td);
                        let content = '';
                        if (template) {
                            content = format === 'html' ? fillHtmlTemplate(template, row) : fillTextTemplate(template, row);
                        } else {
                            // Values are shown as they are: page placeholders in data from an API or a visitor stay as typed.
                            content = `${webui.getDefined(row[cm], row[cc], row[pc], '')}`;
                        }
                        if (format === 'html') {
                            td.innerHTML = content;
                        } else {
                            td.innerText = content;
                        }
                    });
                });
                t._table.appendChild(rows);
            }
            t._rowIds?.forEach(releaseRow);
            t._rowIds = rowIds;
            t.reserveOverhang();
        },
        /**
         * Angled titles lean out past the right of the table, so a margin as wide as the furthest one keeps them
         * inside whatever holds the table. Measured in the next frame, once the titles are laid out.
         */
        reserveOverhang() {
            const t = this;
            cancelAnimationFrame(t._overhangFrame);
            t._overhangFrame = requestAnimationFrame(() => {
                let overhang = 0;
                if (t._table.classList.contains('angled-headers')) {
                    const edge = t._table.getBoundingClientRect().right;
                    t._table.querySelectorAll('th>:not(button), th>button>*').forEach(title => {
                        overhang = Math.max(overhang, title.getBoundingClientRect().right - edge);
                    });
                }
                const margin = overhang > 0 ? `${Math.ceil(overhang)}px` : '';
                if (t._table.style.marginRight !== margin) t._table.style.marginRight = margin;
            });
        },
        connected() {
            const t = this;
            t.appendChild(t._table);
            t.render();
            // Titles change length as fonts load or the page's text size changes, which changes the header's height.
            t.watchOverhang();
            setTimeout(() => {
                // The first key in data-subscribe or data-bind that is for the rows: with no method, or with setData.
                const entry = [t.dataset.subscribe, t.dataset.bind].filter(Boolean).join('|')
                    .split('|').map(ds => ds.split(':').map(part => part.trim()))
                    .find(([k, m]) => k && (!m || m === 'setData'));
                const key = entry?.[0];
                if (key) {
                    const data = webui.getData(key);
                    if (data !== t._data) {
                        t.setData(data);
                    }
                }
            }, 1);
        },
        watchOverhang() {
            const t = this;
            if (typeof ResizeObserver !== 'function' || t._overhangObserver) return;
            t._overhangObserver = new ResizeObserver(() => t.reserveOverhang());
            t._overhangObserver.observe(t._table);
        },
        reconnected() {
            this.watchOverhang();
        },
        disconnected() {
            const t = this;
            cancelAnimationFrame(t._overhangFrame);
            t._overhangObserver?.disconnect();
            t._overhangObserver = null;
        },
        shadowTemplate: `
<slot name="column"></slot>
<slot></slot>
<style type="text/css">
:host {
display:block;
width:100%;
width:-webkit-fill-available;
}
slot[name="column"] {
display:none;
}
</style>
`
    });
}
