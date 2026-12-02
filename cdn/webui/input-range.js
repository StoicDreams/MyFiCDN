/*!
 * Web UI Input Range - https://webui.stoicdreams.com/components#webui-input-range
 * A component for displaying and managing input range sliders within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    // The field's name for screen readers: its label, or without one the host's aria-label, title, or placeholder.
    function nameField(t, field) {
        const label = (t._label.textContent || '').trim();
        const fallback = label ? '' : (t.getAttribute('aria-label') || t.getAttribute('title') || field.getAttribute('placeholder') || '').trim();
        if (fallback) field.setAttribute('aria-label', fallback);
        else field.removeAttribute('aria-label');
    }
webui.define('webui-input-range', {
    isInput: true,
    constructor() {
        const t = this;
        t._field = t.template.querySelector('input');
        t._valueDisplay = t.template.querySelector('span');
        t._label = t.template.querySelector('label');
        // The label names the field, and clicking it focuses the field.
        t._field.id = t._id;
        t._label.htmlFor = t._id;
        t.addEventListener('focus', ev => {
            t._field.focus();
        });
        t.addEventListener('click', _ev => {
            t._field.focus();
        });
        t._field.addEventListener('input', ev => {
            ev.preventDefault();
            ev.stopPropagation();
            t.setValue(t._field.value);
        });
        t._field.addEventListener('change', ev => {
            ev.preventDefault();
            ev.stopPropagation();
            t.setValue(t._field.value);
        });
    },
    attr: ['id', 'label', 'title', 'name', 'autofocus', 'value', 'placeholder', 'min', 'max', 'step', 'onrender', 'readonly'],
    attrChanged(property, value) {
        const t = this;
        switch (property) {
            case 'onrender':
                t.onRender = webui.resolveFunctionFromString(value);
                break;
            case 'id':
                if (value) {
                    t.removeAttribute('id');
                    t._field.setAttribute('id', value);
                    t._label.htmlFor = value;
                }
                break;
            case 'label':
                t._label.innerHTML = value;
                nameField(t, t._field);
                break;
            case 'title':
                nameField(t, t._field);
                break;
            case 'name':
                webui.setOrRemoveAttribute(t._field, 'name', value);
                break;
            case 'autofocus':
                webui.setOrRemoveAttribute(t._field, 'autofocus', value);
                break;
            case 'placeholder':
                webui.setOrRemoveAttribute(t._field, 'placeholder', value);
                break;
            case 'value':
                if (value === undefined) return;
                if (value === t.value) return;
                t.setValue(value);
                break;
            case 'min':
                webui.setOrRemoveAttribute(t._field, 'min', value);
                t.reapplyValue();
                break;
            case 'max':
                webui.setOrRemoveAttribute(t._field, 'max', value);
                t.reapplyValue();
                break;
            case 'step':
                webui.setOrRemoveAttribute(t._field, 'step', value);
                t.reapplyValue();
                break;
            case 'readonly':
                // A range field ignores readonly, so a read-only slider is turned off, which still shows its value.
                t._readonly = value !== null && value !== undefined;
                t._field.disabled = t._readonly || !!t._formDisabled;
                break;
        }
    },
    formDisabledCallback(isDisabled) {
        this._formDisabled = isDisabled;
        this._field.disabled = isDisabled || !!this._readonly;
    },
    props: {
        'value': {
            get() { return webui.getDefined(this._field.value, ''); },
            set(v) { this.setValue(v); }
        }
    },
    setValue(value) {
        const t = this;
        if (value === undefined) return;
        value = webui.getDefined(value, '');
        if (value === t._eventValue) return;
        t._eventValue = value;
        if (t._field.value !== value) {
            t._field.value = value;
        }
        t.renderValue();
        // When the attribute is the source of this value, writing it back would change what the attribute asked for.
        if (t.getAttribute('value') !== value) {
            t.setAttribute('value', t._field.value);
        }
    },
    reapplyValue() {
        const t = this;
        // A value applied before min, max, or step gets clamped by the field's defaults.
        if (t._eventValue === undefined) return;
        t._field.value = t._eventValue;
        t.renderValue();
    },
    connected() {
        const t = this;
        nameField(t, t._field);
        t.renderValue();
    },
    renderValue() {
        const t = this;
        if (typeof t.onRender === 'function') {
            t._valueDisplay.innerText = t.onRender(t._field.value);
        } else {
            t._valueDisplay.innerText = t._field.value;
        }
    },
    shadowTemplate: `
<label></label>
<span></span>
<input type="range" value="0"></input>
<style type="text/css">
:host {
display:flex;
gap:var(--padding);
width:100%;
max-width:100%;
position:relative;
box-sizing:border-box;
align-items:center;
/* Clipped sideways rather than scrolling, so a slider that rounds a pixel wider than its room shows no scrollbar. */
overflow-x:clip;
overflow-y:visible;
min-width:0;
background-color:var(--theme-color);
color:var(--theme-color-offset);
padding-bottom:1em;
}
:host([vertical]),
:host([compact]) {
grid-template-columns:1fr;
}
:host([compact]) {
display:grid;
gap:0.1em;
}
:host([compact])>label {
font-size:var(--font-size-small, 0.8em);
}
:host(:disabled)>input,
:host([readonly])>input {
opacity: 0.5;
outline:none;
}
label {
overflow:hidden;
width:max-content;
max-width:50%;
padding-left: var(--padding);
white-space:nowrap;
text-overflow: ellipsis;
}
input {
height:max-content;
display:block;
position:relative;
flex-grow:1;
/* A range input asks for a width of its own, which would overflow a narrow slider rather than shrink with it. */
min-width:0;
line-height:normal;
box-sizing:border-box;
font:inherit;
accent-color:var(--color-info, auto);
}
label:empty {
display:none;
}
span {
position:absolute;
right:0;
bottom:0.2em;
font-size:0.9em;
}
@container container (max-width:400px) {
:host {
display:grid;
gap:0.1em;
}
}
</style>
`
});
}
