/*!
 * Web UI Dialogs - https://webui.stoicdreams.com/components#webui-dialogs
 * A component for displaying and managing dialogs within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
const webuiDialog = function (data) {
    const promise = openDialog(data);
    // Closing a dialog rejects it with 'canceled'. A caller that awaits it still hears that, and one that only shows
    // something, such as a message, doesn't have to.
    promise.catch(() => { });
    return promise;
}
function openDialog(data) {
    if (webuiDialog._handler) return webuiDialog._handler(data);
    // The handler is set up when webui-dialogs connects, which can be after a page's first call while it starts,
    // so hold the dialog until then. Closing it first means it never opens.
    let opened = null;
    let closed = false;
    const promise = new Promise((resolve, reject) => {
        webuiDialog._pending.push(() => {
            if (closed) return;
            opened = webuiDialog._handler(data);
            opened.then(resolve, reject);
        });
    });
    promise.close = () => {
        closed = true;
        opened?.close();
    };
    return promise;
}
webuiDialog._pending = [];
{
    const defaultDialogOptions = { content: "Missing Content", confirm: "Ok" };
    const defaultWaitOptions = { hideclose: true, ignoreBackdropClick: true, content: 'Loading, please wait!' };
    // The helpers close the dialog unless their callback explicitly returns false, including async callbacks.
    function closeUnlessFalse(result) {
        if (result && result.then) {
            return result.then(closeUnlessFalse);
        }
        return result !== false;
    }
    webui.dialog = webuiDialog;
    webui.dialog.confirm = function (message, onSuccess, onCancel) {
        const dialogPromise = webuiDialog({
            content: message,
            confirm: "Confirm",
            cancel: "Cancel",
            onconfirm: onSuccess ? (...args) => closeUnlessFalse(onSuccess(...args)) : undefined
        });
        if (onCancel) {
            dialogPromise.catch((reason) => {
                if (reason === 'canceled') {
                    onCancel();
                }
            });
        }
        return dialogPromise;
    };
    webui.dialog.prompt = function (message, defaultValue = '', onSubmit, onCancel) {
        const inputHtml = `
            <label style="display:flex; flex-direction:column; gap:0.5em;">
                ${message}
                <input type="text" name="prompt_value" value="${webui.escapeHtml(`${defaultValue}`)}" required autofocus />
            </label>
        `;
        const dialogPromise = webuiDialog({
            content: inputHtml,
            confirm: "Submit",
            cancel: "Cancel",
            onconfirm: (formData) => {
                return closeUnlessFalse(onSubmit ? onSubmit(formData.get('prompt_value')) : true);
            }
        });
        if (onCancel) {
            dialogPromise.catch((reason) => {
                if (reason === 'canceled') onCancel();
            });
        }
        return dialogPromise;
    };
    // Inputs inside components are in their shadow roots, so search those too, in document order.
    const inputSelector = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';
    const skippedInputTypes = ['hidden', 'button', 'submit', 'reset', 'image'];
    function findInputs(root, found = []) {
        for (const el of root.children) {
            if (el.matches(inputSelector)) found.push(el);
            if (el.shadowRoot) findInputs(el.shadowRoot, found);
            findInputs(el, found);
        }
        return found;
    }
    function canFocus(el) {
        if (el.disabled || el.readOnly) return false;
        if (el.tagName === 'INPUT' && skippedInputTypes.includes((el.type || '').toLowerCase())) return false;
        return el.getClientRects().length > 0;
    }
    function getDeepActiveElement() {
        let active = document.activeElement;
        while (active && active.shadowRoot && active.shadowRoot.activeElement) {
            active = active.shadowRoot.activeElement;
        }
        return active;
    }
    webui.dialog.wait = async function (taskPromise, message = 'Loading, please wait...') {
        const dialogPromise = webuiDialog({
            isLoading: true,
            content: message
        });
        try {
            const result = await taskPromise;
            return result;
        } finally {
            if (dialogPromise.close) {
                dialogPromise.close();
            }
        }
    };
    webui.define("webui-dialogs", {
        preload: 'icon alert',
        connected() {
            // Dialogs asked for before this was on the page, which can only open now.
            webuiDialog._pending.splice(0).forEach(open => open());
        },
        constructor() {
            const t = this;
            webuiDialog.alert = webui.alert;
            t.dialog = t.template.querySelector('dialog');
            t.header = t.template.querySelector('dialog>header>section');
            // Content goes in a form in the light DOM, so page styles reach it, and its fields submit together.
            t.content = null;
            t.footer = t.template.querySelector('dialog>footer');
            t.btnClose = t.template.querySelector('#dlg-close');
            t.btnConfirm = t.template.querySelector('#dlg-confirm');
            t.btnCancel = t.template.querySelector('#dlg-cancel');
            // The dialog showing now. Each one closes only itself, since another can open before it is done.
            let current = null;
            const close = canceled => current?.close(canceled);
            // Escape, unless something open inside the dialog, such as a dropdown's list, used it to close itself.
            t.dialog.addEventListener('cancel', ev => {
                // Fields and components inside have cancel events of their own.
                if (ev.target !== t.dialog) return;
                ev.preventDefault();
                if (!t._ignoreBackdropClick) close(true);
            });
            t.btnClose.addEventListener('click', () => close(true));
            t.dialog.addEventListener('click', ev => {
                if (t._ignoreBackdropClick) return;
                // Backdrop clicks target the dialog itself. Keyboard activated buttons report 0,0 coordinates, which would otherwise look like one.
                if (ev.target !== t.dialog) return;
                const rect = t.dialog.getBoundingClientRect();
                const isInDialog = (
                    rect.top <= ev.clientY &&
                    ev.clientY <= rect.top + rect.height &&
                    rect.left <= ev.clientX &&
                    ev.clientX <= rect.left + rect.width
                );
                if (!isInDialog) {
                    close(true);
                }
            });
            if (!webuiDialog._handler) {
                webuiDialog._handler = function (data) {
                    let promiseClose;
                    const promise = new Promise((resolve, reject) => {
                        const previous = current;
                        const self = current = {
                            busy: false,
                            ended: false,
                            end(canceled) {
                                if (self.ended) return;
                                self.ended = true;
                                if (data.onclose) { data.onclose(); }
                                if (canceled) reject('canceled');
                            },
                            close(canceled) {
                                if (current === self) {
                                    content.alert();
                                    current = null;
                                    webuiDialog.alert = webui.alert;
                                    t.dialog.close();
                                }
                                self.end(canceled);
                            },
                        };
                        // One left open is canceled, unless it is waiting for its onconfirm, which may have opened this one.
                        if (previous && !previous.busy) previous.end(true);
                        resetNodes();
                        const content = t.content;
                        t.content.alert = function (message, variant = 'danger') {
                            let alertNode = t.content.querySelector('webui-alert');
                            if (!alertNode && !message) return;
                            if (!alertNode) {
                                alertNode = document.createElement('webui-alert');
                                alertNode.style.marginBottom = 'var(--padding)';
                                t.content.appendChild(alertNode);
                            }
                            alertNode.setAttribute('variant', variant);
                            if (message) {
                                alertNode.setAttribute('show', true);
                            } else {
                                alertNode.removeAttribute('show');
                            }
                            alertNode.innerHTML = message || '';
                        };
                        webuiDialog.alert = t.content.alert;
                        data = data || defaultDialogOptions;
                        const defaultSet = data.isLoading ? defaultWaitOptions : defaultDialogOptions;
                        if (data.isLoading) {
                            data = { ...defaultWaitOptions, ...data };
                        }
                        t._onsubmit = async function () {
                            // A second click or Enter while the first is still being handled must not send it twice.
                            if (self.busy || self.ended) return;
                            const formData = new FormData(content);
                            content.alert();
                            if (data.onconfirm) {
                                self.busy = true;
                                let result = false;
                                try {
                                    result = await data.onconfirm(formData, content);
                                } finally {
                                    self.busy = false;
                                    // Another dialog took its place, so nobody can answer this one again.
                                    if (!result && current !== self) self.end(true);
                                }
                                if (!result) return;
                            }
                            if (self.ended) return;
                            resolve(formData);
                            self.close(false);
                        };
                        t._ignoreBackdropClick = !!data.ignoreBackdropClick;
                        t.dialog.style.minWidth = data.minWidth || '';
                        setContent(t.content, data.content || defaultSet.content);
                        setContent(t.btnCancel, data.cancel || defaultSet.cancel);
                        // confirm: false leaves the button out, for a dialog whose content closes it.
                        setContent(t.btnConfirm, data.confirm === false ? '' : data.confirm || defaultSet.confirm);
                        setContent(t.header, data.title || '');
                        if (data.isLoading) {
                            t.dialog.classList.add('isloading');
                        }
                        else if (data.hideclose) {
                            t.dialog.classList.remove('isloading');
                            t.dialog.setAttribute('data-hideclose', true);
                        } else {
                            t.dialog.classList.remove('isloading');
                            t.dialog.removeAttribute('data-hideclose');
                        }
                        promiseClose = () => self.close();
                        t.btnCancel.addEventListener('click', () => close(true));
                        t.btnConfirm.addEventListener('click', ev => {
                            ev.preventDefault();
                            t._onsubmit();
                        });
                        t.dialog.showModal();
                        focusFirstInput();
                    });
                    promise.close = () => promiseClose();
                    return promise;
                };
            }
            // Components in the content load and render after the dialog opens, so keep looking for a
            // short while. Stop if another dialog opens, this one closes, or the user moves focus.
            function focusFirstInput() {
                const token = t._focusToken = {};
                const content = t.content;
                const startedWith = getDeepActiveElement();
                const started = Date.now();
                const attempt = () => {
                    if (t._focusToken !== token || !t.dialog.open) return;
                    if (getDeepActiveElement() !== startedWith) return;
                    const inputs = findInputs(content).filter(canFocus);
                    const target = inputs.find(el => el.hasAttribute('autofocus')) || inputs[0];
                    if (target) {
                        target.focus();
                        return;
                    }
                    if (Date.now() - started < 3000) setTimeout(attempt, 50);
                };
                attempt();
            }
            function setContent(el, content) {
                content = content || ``;
                if (content.nodeType) {
                    el.appendChild(content);
                    return;
                }
                el.innerHTML = content;
            }
            function resetNodes() {
                t.header = replaceNode(t.header);
                if (t.content) t.content.remove();
                t.content = webui.create('form', { method: 'dialog' });
                t.content.addEventListener('submit', ev => {
                    ev.preventDefault();
                    t._onsubmit();
                });
                t.appendChild(t.content);
                t.btnCancel = replaceNode(t.btnCancel);
                t.btnConfirm = replaceNode(t.btnConfirm);
            }
            function replaceNode(node) {
                const c = node.cloneNode();
                node.parentNode.insertBefore(c, node);
                node.remove();
                return c;
            }
        },
        shadowTemplate: `
<dialog data-stopclick aria-labelledby="dlg-title">
<header>
<section id="dlg-title"></section>
<button id="dlg-close" value="cancel" type="button" aria-label="Close"><webui-icon icon="xmark"></webui-icon></button>
</header>
<section><slot></slot></section>
<footer>
<button id="dlg-cancel" value="cancel" type="button"></button>
<span></span>
<button id="dlg-confirm" value="confirm" type="button"></button>
</footer>
</dialog>
<style type="text/css">
:host {
display:contents;
background-color:inherit;
color:inherit;
}
::slotted(form) {
display:flex;
flex-direction:column;
gap:var(--padding, 1em);
margin:0;
}
dialog {
display:none;
opacity:0;
padding:0;
transform:scaleY(0) scaleX(0) scaleZ(0.8) translateX(-500px) translateY(500px);
border-radius:var(--corners, 0);
border:1px solid var(--color-line, transparent);
box-shadow:var(--shadow-panel, none);
overflow:hidden;
max-width:80%;
max-height:80%;
flex-direction:column;
transition:
opacity 0.4s ease-out,
transform 0.4s ease-out,
overlay 0.4s ease-out allow-discrete,
display 0.4s ease-out allow-discrete;
background-color:inherit;
color:inherit;
}
dialog[open] {
display:flex;
opacity:1;
transform:scaleY(1) scaleX(1) scaleZ(1) translateX(0) translateY(0px);
}
dialog>header,
dialog>section,
dialog>footer {
display:flex;
gap: var(--padding, 1em);
padding:var(--padding, 1em) calc(1.5 * var(--padding, 1em));
}
dialog>section {
padding-top:calc(1.5 * var(--padding, 1em));
padding-bottom:calc(1.5 * var(--padding, 1em));
}
dialog>header,
dialog>footer {
flex-direction:row;
}
dialog>section {
flex-direction:column;
overflow:auto;
max-height:calc(var(--window-height) * 0.8 - 10em);
}
/* On a small screen, or with large text, what the dialog is for gets nearly all of it. */
@media (max-width:480px), (max-height:500px) {
dialog {
max-width:94%;
max-height:94%;
}
dialog>header,
dialog>footer {
flex:none;
padding-block:0.4em;
}
dialog>section {
max-height:none;
min-height:0;
}
dialog>footer button {
font:inherit;
min-height:44px;
}
}
header>section,
footer>span {
flex-grow:1;
}
dialog>header{
background-color:var(--color-header, var(--color-title));
color:var(--color-header-offset, var(--color-title-offset));
--theme-color-offset:currentColor;
}
dialog>footer {
background-color:var(--color-footer);
color:var(--color-footer-offset);
}
dialog::backdrop {
background-color: rgb(0 0 0 / 0%);
backdrop-filter:blur(0);
transition:
display 0.4s allow-discrete,
overlay 0.4s allow-discrete,
background-color 0.4s;
}
dialog[open]::backdrop {
background-color: rgb(0 0 0 / 50%);
backdrop-filter:var(--backdrop-blur, blur(5px));
}
@starting-style {
dialog[open] {
opacity:0;
transform:scaleY(0) scaleX(0) scaleZ(0.8) translateX(500px) translateY(-500px);
}
dialog[open]::backdrop {
background-color: rgb(0 0 0 / 0%);
backdrop-filter:blur(0);
}
}
button {
display:inline-flex;
cursor:pointer;
padding:var(--button-padding, 0.5em 1em);
align-items:center;
justify-content:center;
border:none;
background:none;
color:inherit;
border-radius:var(--corners);
}
button:empty {display:none;}
button:focus-visible {
outline:var(--focus-outline, 2px solid currentColor);
outline-offset:var(--focus-offset, 2px);
}
dialog.isloading header,
dialog.isloading footer,
dialog[data-hideclose] button#dlg-close {
display:none;
}
button#dlg-cancel {
background-color:var(--color-warning, #666);
color:var(--color-warning-offset, #CCC);
}
button#dlg-confirm {
background-color:var(--color-success, #555);
color:var(--color-success-offset, #FFF);
}
</style>
`
    });
}
