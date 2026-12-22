/*!
 * Web UI Nav - https://webui.stoicdreams.com/components#webui-nav
 * A component for displaying and managing navigation links within the web UI.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    const show = {};
    const sessionKey = 'session-nav-show';
    webui.define('webui-nav', {
        preload: 'paper nav-group nav-link',
        attr: ['routes', 'nav-routes'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'routes':
                    t.loadRoutes(value);
                    break;
                case 'navRoutes':
                    t.buildNav(value);
                    break;
            }
        },
        connected() {
            const t = this;
            // A navigation landmark lets screen reader users jump to the menu, or past it.
            if (!t.hasAttribute('role')) t.setAttribute('role', 'navigation');
            if (!t.hasAttribute('aria-label')) t.setAttribute('aria-label', 'Site menu');
            t.userRole = webui.getData('session-user-role') || 0;
            t.addDataset('subscribe', 'session-user-role:setUserRole');
            const cachedShow = webui.getData(sessionKey);
            if (cachedShow) {
                Object.keys(cachedShow).forEach(key => {
                    show[key] = cachedShow[key];
                });
            }
            t._buildNav();
        },
        setUserRole(userRole) {
            const t = this;
            const role = userRole || 0;
            // Told its role as it connects, when the menu is already built for it.
            if (role === t.userRole) return;
            t.userRole = role;
            t._buildNav();
        },
        setNavRoutes(data) {
            this.buildNav(data);
        },
        async loadRoutes(url) {
            if (!url) return;
            try {
                const loaded = await fetch(url);
                if (!loaded.ok) return;
                const data = await loaded.text();
                this.buildNav(data);
            } catch (ex) {
                webui.log.warn(`Failed loading navigation from ${url}`, ex);
            }
        },
        /** Adds a link or group. Returns whether it was added, since some only show for certain roles. */
        buildLink(parent, link) {
            const t = this;
            let el = null;
            if (link.role && link.role > 0 && (link.role & t.userRole) === 0) {
                return false;
            }
            if (link.url) {
                el = webui.create('webui-nav-link');
                el.setAttribute('url', link.url);
            } else if (link.children) {
                el = webui.create('webui-nav-group');
                if (show[link.name] === undefined) {
                    show[link.name] = false;
                }
                if (show[link.name]) {
                    customElements.whenDefined('webui-nav-group').then(() => {
                        // One off the page when its script loads is only upgraded when asked.
                        customElements.upgrade(el);
                        el.setShow?.(true);
                    });
                }
                el.addEventListener('change', _ => {
                    show[link.name] = el.isOpen;
                    webui.setData(sessionKey, show);
                });
                const added = link.children.map(child => t.buildLink(el, child));
                // A group whose links are all for other roles would open to nothing.
                if (added.length && !added.includes(true)) return false;
            } else {
                console.error('Invalid nav item', link);
                return false;
            }
            if (link.icon) {
                el.setAttribute('icon', link.icon);
                if (link.iconFamily) {
                    el.setAttribute('family', link.iconFamily);
                }
            }
            el.setAttribute('name', link.name);
            parent.appendChild(el);
            return true;
        },
        buildNav(navJson) {
            if (!navJson) return;
            const nav = typeof navJson === 'string' ? JSON.parse(navJson) : typeof navJson.forEach === 'function' ? navJson : [];
            const t = this;
            t._navData = nav;
            t._buildNav();
        },
        _buildNav() {
            const t = this;
            const nav = t._navData;
            if (!nav) return;
            t.classList.add('building');
            t.innerHTML = '';
            nav.forEach(link => {
                t.buildLink(t, link);
            });
            setTimeout(() => {
                t.classList.remove('building');
            }, 100);
        }
    });

}