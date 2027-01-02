/*!
 * Web UI Input Message - https://webui.stoicdreams.com/components#webui-input-message
 * A component for displaying and managing multi-line text input fields.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict";
{
  // The field's name for screen readers: its label, or without one the host's aria-label, title, or placeholder.
  function nameField(t, field) {
    const label = (t._label.textContent || "").trim();
    const fallback = label ? "" : (t.getAttribute("aria-label") || t.getAttribute("title") || field.getAttribute("placeholder") || "").trim();
    if (fallback) field.setAttribute("aria-label", fallback);
    else field.removeAttribute("aria-label");
  }
  function handleKeyDown(ev) {
    if (ev.key !== "Tab" || !ev.shiftKey) {
      return;
    }
    if (!ev.target || ev.target.nodeName !== "TEXTAREA" || ev.target.readOnly || ev.target.disabled) {
      return;
    }
    ev.preventDefault();
    const el = ev.target;
    const text = el.value;
    const postTab = text.slice(el.selectionEnd, text.length);
    let cursorPos = el.selectionStart;
    const tab = el.getAttribute("tab") || "\t";
    ev.target.value = text.slice(0, el.selectionStart) + tab + postTab;
    cursorPos += tab.length;
    el.selectionStart = cursorPos;
    el.selectionEnd = cursorPos;
            // As typing does, so a bound value and the field's height follow.
            el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  }
    // Outlines the field and says what's wrong under it, to screen readers too. An empty value outlines it without words.
    function showInvalid(t, value, ...fields) {
        const on = value !== null && value !== undefined;
        t._problem.textContent = on ? value : '';
        fields.forEach(field => {
            webui.setOrRemoveAttribute(field, 'aria-invalid', on ? 'true' : null);
            webui.setOrRemoveAttribute(field, 'aria-describedby', on && value ? 'problem' : null);
        });
    }
  webui.define("webui-input-message", {
    constructor() {
      const t = this;
      t.addEventListener("click", () => t._field.focus());
      t.addEventListener("focus", () => t._field.focus());
      t._label = t.template.querySelector("label");
      t._problem = t.template.querySelector("#problem");
      t._field = t.template.querySelector("textarea");
      t._wrap = t.template.querySelector(".grow-wrap");
      t._field.setAttribute("name", "message");
      t._field.addEventListener("keydown", handleKeyDown);
      t._field.addEventListener("input", () => {
        if (t.sanitize) {
          const value = webui.sanitizeInput(t._field.value);
          if (value !== t._field.value) {
            t._field.value = value;
          }
        }
        t._wrap.dataset.replicatedValue = t._field.value;
      });
    },
    flags: ['sanitize'],
    attr: [
      "title",
      "name",
      "autofocus",
      "value",
      "label",
      "placeholder",
      "tab",
      "height",
      "max-height",
      "readonly",
      "invalid"
    ],
    attrChanged(property, value) {
      const t = this;
      switch (property) {
        case "height":
          t.style.height = webui.pxIfNumber(value);
          break;
        case "maxHeight":
          t.style.maxHeight = webui.pxIfNumber(value);
          break;
        case "placeholder":
          webui.setOrRemoveAttribute(t._field, "placeholder", value);
          nameField(t, t._field);
          break;
        case "label":
          t._label.innerHTML = value;
          nameField(t, t._field);
          break;
        case "title":
          nameField(t, t._field);
          break;
        case "name":
          webui.setOrRemoveAttribute(t._field, "name", value);
          break;
        case "autofocus":
          webui.setOrRemoveAttribute(t._field, "autofocus", value);
          break;
        case "value":
          t.setValue(value);
          break;
        case "tab":
          // An empty tab attribute indents with two spaces; a removed one goes back to a tab character.
          webui.setOrRemoveAttribute(t._field, "tab", value === "" ? "  " : value);
          break;
        case "invalid":
          showInvalid(t, value, t._field);
          break;
        case "readonly":
          t._field.readOnly = value !== null && value !== undefined;
          break;
      }
    },
    formDisabledCallback(isDisabled) {
      this._field.disabled = isDisabled;
    },
    props: {
      value: {
        get() {
          return webui.getDefined(this._field.value, "");
        },
        set(v) {
          this.setValue(webui.getDefined(v, ""));
        },
      },
    },
    setValue(value) {
      const t = this;
      // Bound data can be undefined or null, such as a page's value before anything is typed, which a textarea
      // would show as the text "undefined".
      value = `${webui.getDefined(value, "")}`;
      if (t._field.value === value) return;
      t._field.value = value;
      t._wrap.dataset.replicatedValue = value;
    },
    connected() {
      const t = this;
      const id = webui.uuid();
      t._label.setAttribute("for", id);
      t._field.setAttribute("id", id);
      nameField(t, t._field);
    },
    shadowTemplate: `
<style type="text/css">
:host(:focus-within) {
    outline: var(--focus-outline, 2px solid currentColor);
    outline-offset: var(--focus-offset, 2px);
}
:host {
    display: block;
    position: relative;
    box-sizing: border-box;
    border: var(--theme-border-width, 1px) solid var(--theme-color);
    border-radius: var(--corners, 0);
    background-color: var(--color-paper, #ecddcb);
    color: var(--color-paper-offset, black);
    cursor: text;
    overflow: auto;
}
label {
    display: block;
    padding: calc(0.5 * var(--padding)) var(--padding);
    margin: 0;
    font-size: var(--font-size-label, 0.9em);
    background-color: var(--theme-color);
    color: var(--theme-color-offset);
}
:host([invalid]) {
    border-color: var(--color-invalid, var(--color-danger, #b70505));
    box-shadow: 0 0 0 1px var(--color-invalid, var(--color-danger, #b70505));
}
small {
    display: block;
    padding: 0 var(--padding) calc(0.5 * var(--padding));
    font-size: var(--font-size-small, 0.8em);
}
label:empty,
small:empty {
    display: none;
}
.grow-wrap {
    display: grid;
    min-height: 3em;
}
.grow-wrap::after {
    content: attr(data-replicated-value) " ";
    white-space: pre-wrap;
    visibility: hidden;
    word-wrap: break-word;
}
textarea, .grow-wrap::after {
    grid-area: 1 / 1 / 2 / 2;
    padding: var(--padding);
    font: inherit;
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    border: none;
}
textarea {
    resize: none;
    outline: none;
    background: transparent;
    /* A textarea's own text color is the browser's field color, which a dark color-scheme makes white on this paper. */
    color: inherit;
    overflow: hidden;
}
</style>
<label></label>
<div class="grow-wrap">
    <textarea spellcheck="true" autocomplete="off" autocorrect="off"></textarea>
</div>
<small id="problem"></small>
`,
  });
}
