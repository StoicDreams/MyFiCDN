/*!
 * Web UI Condition - https://webui.stoicdreams.com/components#webui-condition
 * A component for managing conditional content display.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    webui.define("webui-condition", {
        constructor() {
            const t = this;
            t._data = {};
            t._slotValid = t.template.querySelector('slot[name="valid"]');
            t._slotInvalid = t.template.querySelector('slot[name="invalid"]');
            // auto-assign unslotted template elements to valid
            t.childNodes.forEach(node => {
                if (!node || !node.hasAttribute) return;
                if (node.nodeName === 'TEMPLATE' && !node.hasAttribute('slot')) {
                    node.setAttribute('slot', 'valid');
                }
            });
            t.querySelectorAll('p > template').forEach(template => {
                if (!template.hasAttribute('slot')) {
                    template.setAttribute('slot', 'valid');
                }
                t.appendChild(template);
            });
            t.querySelectorAll('p').forEach(p => {
                if (p.innerHTML.trim() === '') {
                    p.remove();
                }
            });
        },
        props: {
            'value': {
                get() { return this.dataset.value; },
                set(v) { this.setValue(webui.getDefined(v, ''), 'value'); }
            }
        },
        attr: ['data-subscribe', 'data-bind', 'value'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'dataSubscribe':
                case 'dataBind':
                    t.checkConditions();
                    break;
                case 'value':
                    if (value === null || value === undefined) delete t.dataset.value;
                    else t.dataset.value = value;
                    t.checkConditions();
                    break;
            }
        },
        connected() {
            const t = this;
            t._isConnected = true;
            const content = [], invalid = [];
            t._slotValid.assignedElements().forEach(template => {
                content.push(template.innerHTML);
            });
            t._slotInvalid.assignedElements().forEach(template => {
                invalid.push(template.innerHTML);
            });
            t._cacheContent = content.join('\n');
            t._cacheInvalid = invalid.join('\n');
            t.checkConditions();
        },
        setValue(value, key) {
            const t = this;
            switch (key) {
                case 'value':
                    t.dataset.value = value;
                    break;
            }
            t._data[key] = value === undefined ? '' : value;
            t.checkConditions();
        },
        valueIsGood(val) {
            if (!val || ['0', 'false', 'null', 'undefined', '[]', '{}'].indexOf(val) !== -1 || (val.forEach && val.length === 0)) {
                return false;
            }
            if (typeof val === 'string' && val.startsWith('{TEMPLATE_')) return false;
            return true;
        },
        checkConditions() {
            const t = this;
            if (!t._isConnected) return;
            // The data keys in data-subscribe and data-bind, without any method named after them.
            const keys = [t.dataset.subscribe, t.dataset.bind].filter(Boolean).join('|').split('|')
                .map(ds => ds.split(':')[0].trim()).filter(Boolean);
            if (!keys.length && !t.dataset.value) {
                t.showInvalid();
                return;
            }
            let mustEqual = t.dataset.equals;
            let mustContain = t.dataset.contains;
            let notEqual = t.dataset.unequals;
            const ignoreCase = t.dataset.ignoreCase !== undefined;
            if (ignoreCase) {
                mustEqual = mustEqual?.toLowerCase();
                mustContain = mustContain?.toLowerCase();
                notEqual = notEqual?.toLowerCase();
            }
            const mustMatch = t.dataset.match;
            let isGood = true;
            const isGeneralCheck = mustEqual === undefined && mustContain === undefined && notEqual === undefined && mustMatch === undefined;
            function checkValue(value) {
                let vt = `${value}`;
                if (ignoreCase) {
                    vt = vt.toLowerCase();
                }
                if (isGeneralCheck) {
                    if (!t.valueIsGood(value)) {
                        isGood = false;
                    }
                    return;
                }
                if (mustMatch !== undefined) {
                    try {
                        if (!new RegExp(mustMatch, ignoreCase ? 'i' : '').test(vt)) {
                            isGood = false;
                        }
                    } catch (ex) {
                        console.error('Invalid data-match pattern', mustMatch, ex);
                        isGood = false;
                    }
                }
                if (notEqual !== undefined) {
                    if (value === notEqual || vt === notEqual) {
                        isGood = false;
                    }
                }
                if (mustEqual !== undefined && (value !== mustEqual && vt !== mustEqual)) {
                    isGood = false;
                }
                if (mustContain !== undefined && vt.indexOf(mustContain) === -1) {
                    isGood = false;
                }
            }
            if (keys.length) {
                keys.forEach(key => {
                    const val = webui.getData(key);
                    checkValue(val);
                });
            }
            if (t.dataset.value !== undefined) {
                checkValue(t.dataset.value);
            }
            if (isGood) {
                t.showContent();
            } else {
                t.showInvalid();
            }
        },

        showContent() {
            const t = this;
            t.showHtml(t._cacheContent);
        },
        showInvalid() {
            const t = this;
            t.showHtml(t._cacheInvalid);
        },
        showHtml(template) {
            const t = this;
            const html = template ? webui.applyAppDataToContent(template, t._data) : '';
            // Unchanged output keeps the existing nodes along with any state they hold.
            if (html === t._shownHtml) return;
            t._shownHtml = html;
            webui.removeChildren(t, ch => {
                return !ch || !ch.hasAttribute || !ch.hasAttribute('slot');
            });
            if (html) {
                webui.transferChildren(webui.create('div', { html }), t);
            }
        },
        shadowTemplate: `
<slot></slot>
<slot name="valid"></slot>
<slot name="invalid"></slot>
<style type="text/css">
/* The content shown takes the condition's place in its parent's layout, so a button shown by a condition lines up with
the buttons beside it, and a block fills the width as it would without the condition. */
:host {
display:contents;
}
slot[name] {
display:none;
}
</style>
`
    });
}