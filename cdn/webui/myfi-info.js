/*!
 * Web UI MyFi Info - https://webui.stoicdreams.com/components#webui-myfi-info
 * Display button for opening My Fidelity Account Info panel.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const domain = location.hostname;
    const flowGrow = `
<webui-flex grow></webui-flex>`;
    const accountUrl = 'https://www.stoicdreams.com/account';
    const panelBottomButtons = [
        {
            name: 'site-settings', theme: 'info', display: 'Site Settings', click: _ => {
                webui.closeSharedDrawer();
                webui.dialog({
                    title: 'Site Settings',
                    minWidth: '80%',
                    content: '<webui-site-settings></webui-site-settings>',
                    cancel: null,
                    confirm: 'Close'
                });
            }
        },
        {
            name: 'signout', theme: 'danger', display: 'Sign-Out', click: async _ => {
                webui.closeSharedDrawer();
                if (webui.isLocalhost) {
                    webui.setData('session-user-role', 0);
                } else {
                    const signedOut = await webui.fetchApi('user/signout').then(resp => resp.ok, () => false);
                    await webui.loadRoles();
                    if (!signedOut && webui.isSignedIn) {
                        webui.alert('You could not be signed out. Please try again later.', 'danger');
                        return;
                    }
                }
                webui.alert('You have been signed out.', 'success');
            }
        },
    ];
    if (webui.isLocalhost) {
        panelBottomButtons.push({
            name: 'dev', theme: 'warning', display: 'Dev Settings', click: _ => {
                webui.closeSharedDrawer();
                webui.dialog({
                    title: 'Developer Settings',
                    minWidth: '80%',
                    content: '<webui-myfi-dev-settings></webui-myfi-dev-settings>',
                    cancel: null,
                    confirm: 'Close'
                });
            }
        });
    }
    webui.define('webui-myfi-info', {
        constructor() {
            const t = this;
            t._icon = t.template.querySelector('webui-icon');
            t._label = t.template.querySelector('.label');
            t._slotContent = t.template.querySelector('slot[name="panel-content"]');
            t.addEventListener('click', async ev => {
                ev.stopPropagation();
                ev.preventDefault();
                if (webui.isSignedIn) {
                    const template = t._slotContent.assignedElements()[0];
                    let content = template ? template.innerHTML : '';
                    const excludes = (t.exclude || '').split('|').map(e => e.trim());
                    if (excludes.indexOf('grow') === -1) {
                        content = `${content}${flowGrow}`;
                    }
                    const title = t.getAttribute('header') || 'Account Panel';
                    content = await webui.openSharedDrawer(
                        title,
                        content
                    );
                    if (!content) return;
                    panelBottomButtons.map(cfg => {
                        if (excludes.indexOf(cfg.name) === -1) {
                            var btn = webui.create('webui-button', { theme: cfg.theme, name: cfg.name, html: cfg.display });
                            btn.addEventListener('click', cfg.click);
                            content.appendChild(btn);
                        }
                    });
                    if (excludes.indexOf('account') === -1) {
                        // Last in the panel: the account page on the sign-in hub, for subscriptions and sign-in permissions on every site.
                        content.appendChild(webui.create('webui-link', { href: accountUrl, icon: 'user-gear', text: 'Manage your Stoic Dreams Account' }));
                    }
                } else {
                    if (webui.isLocalhost) {
                        webui.setData('session-user-role', 1);
                        webui.alert('Simulated sign-in for LocalHost testing.', 'success');
                    } else {
                        location.href = t.signinUrl();
                    }
                }
            });
        },
        /**
         * The address that signs this site in on www.stoicdreams.com, and comes back to `path` (this page by default)
         * once signed in. stoicdreams.com only sends visitors back to a path on this same site.
         */
        signinUrl(path = location.pathname + location.search) {
            const url = `https://www.stoicdreams.com/signin?domain=${encodeURIComponent(domain)}`;
            return path && path !== '/' ? `${url}&return=${encodeURIComponent(path)}` : url;
        },
        attr: ['exclude', 'sign-in-label'],
        attrChanged(property, value) {
            const t = this;
            if (property === 'signInLabel') {
                // Shown beside the icon while signed out, so visitors can see how to sign in.
                t._label.innerText = value || '';
            }
        },
        connected() {
            this.setupComponent();
        },
        setupComponent() {
            const t = this;
            // This opens the sign-in or account panel when clicked, so keyboard users need it to work as a button too.
            if (!t.hasAttribute('role')) t.setAttribute('role', 'button');
            if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '0');
            if (!t._keyboardReady) {
                t._keyboardReady = true;
                t.addEventListener('keydown', ev => {
                    if (ev.key !== 'Enter' && ev.key !== ' ') return;
                    ev.preventDefault();
                    t.click();
                });
            }
            t.addDataset('subscribe', 'session-user-role:render');
            t.render();
        },
        render() {
            const t = this;
            if (t._lastRender == webui.isSignedIn) return;
            const isSignedIn = webui.isSignedIn;
            t._lastRender = isSignedIn;
            t.toggleAttribute('signed-out', !isSignedIn);
            if (isSignedIn) {
                t._icon.setAttribute('icon', 'circle_person|fill|bordered|shade:tri|backing|rotate:0');
                t._icon.setAttribute('theme', 'success');
                t.setAttribute('title', 'Toggle Account Panel');
            } else {
                // A circle with a light backing, so the arrow stands out on the button's color.
                t._icon.setAttribute('icon', 'circle_arrow-side-into-square|rotate:180|backing');
                t._icon.setAttribute('theme', 'warning');
                if (webui.isLocalhost) {
                    t.setAttribute('title', 'Simulate Sign-In for Dev Testing');
                } else {
                    t.setAttribute('title', 'Sign-In through Stoic Dreams account');
                }
            }
            // The button's name follows its title, which changes when the visitor signs in or out.
            t.setAttribute('aria-label', t.getAttribute('title'));
        },
        shadowTemplate: `
<webui-icon icon="circle_arrow-side-into-square|rotate:180|backing"></webui-icon>
<span class="label"></span>
<slot name="panel-content"></slot>
<style type="text/css">
:host {
display:inline-flex;
cursor:pointer;
padding:1px;
align-items:center;
justify-content:center;
}
.label {
display:none;
}
:host([signed-out][sign-in-label]) {
gap:0.4em;
padding:0.25em 0.75em;
border-radius:var(--corners);
background-color:var(--color-primary);
color:var(--color-primary-offset);
}
:host([signed-out][sign-in-label]) .label {
display:inline;
}
:host(:focus-visible) {
outline:var(--focus-outline, 2px solid currentColor);
outline-offset:var(--focus-offset, 2px);
}
</style>
`
    });
}