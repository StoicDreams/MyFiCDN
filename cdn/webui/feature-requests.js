/*!
 * Web UI Feature Requests - https://webui.stoicdreams.com/components#webui-feature-requests
 * A feature request board backed by My Fidelity (api.myfi.ws): browse, search, vote, comment, and submit requests.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2026 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    // Everything visitors wrote is shown with textContent or webui-user-text, never as HTML.
    const STATUS = { open: 'Open', planned: 'Planned', in_progress: 'In Progress', done: 'Done', declined: 'Declined', merged: 'Merged' };
    const SORTS = [['top', 'Most votes'], ['new', 'Newest'], ['updated', 'Recently updated'], ['oldest', 'Oldest']];
    const FILTERS = [['active', 'Open, planned, and in progress'], ['all', 'All'], ['open', 'Open'], ['planned', 'Planned'], ['in_progress', 'In progress'], ['done', 'Done'], ['declined', 'Declined']];
    const EDIT_WINDOW = 30 * 60 * 1000;
    const LIMITS = { title: 120, body: 5000, comment: 3000, reason: 500 };
    const HELP = 'You can use **bold**, *italic*, `code`, lists, and > quotes. HTML is shown as typed. Links work once the team has reviewed them.';

    /**
     * A board kept in memory, shown on a local or IP address, where My Fidelity never answers (it serves a board
     * only to its company's domains). It takes the same calls and gives the same answers, so every view can be
     * previewed. Nothing is saved: a reload starts it again.
     */
    function previewBoard() {
        const ago = minutes => new Date(Date.now() - minutes * 60000).toISOString();
        const request = (number, title, status, votes, minutes, body, more) => Object.assign({
            number, title, status, votes, voted: false, mine: false, hidden: false, edited: false, linksApproved: true, created: ago(minutes), body,
        }, more);
        const comment = (id, body, minutes, more) => Object.assign({ id, body, team: false, mine: false, hidden: false, edited: false, linksApproved: true, created: ago(minutes) }, more);
        const requests = [
            request(1, 'Dark mode', 'planned', 42, 60 * 24 * 30, 'A dark theme would be **much easier** on the eyes at night.\n\n- Follow the system setting\n- Or let me pick one', { response: { id: 100, body: 'Planned for the next release. Thank you all for the votes!', team: true, linksApproved: true } }),
            request(2, 'Export my data to CSV', 'in_progress', 27, 60 * 24 * 12, 'I keep my records in a spreadsheet too, so an *Export* button would save me copying each row by hand.'),
            request(3, 'Keyboard shortcuts', 'open', 15, 60 * 24 * 5, 'Shortcuts for the actions I use most, such as `Ctrl+K` to search.'),
            request(4, 'A mobile app', 'open', 9, 60 * 24 * 2, 'Something like https://example.com/app would be great on my phone.', { linksApproved: false }),
            request(5, 'Two-factor sign-in', 'done', 31, 60 * 24 * 60, 'An extra step when signing in, to keep accounts safe.', { response: { id: 101, body: 'Done! Turn it on from your account settings.', team: true, linksApproved: true } }),
            request(6, 'Night theme', 'merged', 2, 60 * 24 * 20, 'A darker look for the evening.', { mergedInto: 1 }),
            request(7, 'Sign in with a passkey', 'declined', 4, 60 * 24 * 40, 'Passkeys instead of passwords.', { response: { id: 102, body: 'Not for now: our sign-in provider does not offer them yet.', team: true, linksApproved: true } }),
            request(8, 'Show the time beside each date', 'open', 1, 5, 'My own request, posted a few minutes ago, so its **Edit** and **Delete** buttons show.', { mine: true, voted: true }),
        ];
        const comments = {
            1: [
                comment(1, 'Yes please! My eyes would thank you.', 60 * 24 * 20),
                comment(2, 'Thanks for the update, looking forward to it.', 60 * 24 * 3, { team: true }),
                comment(3, 'My own comment, which I can still edit.', 3, { mine: true }),
            ],
            2: [comment(4, 'Excel files would be welcome too.', 60 * 24 * 6)],
        };
        let nextNumber = requests.length + 1;
        let nextComment = 1000;
        const find = number => requests.find(r => r.number === parseInt(number, 10));
        const ok = json => ({ status: 200, json, message: '' });
        const fail = (status, message) => ({ status, json: null, message });
        const page = (items, data) => {
            const perPage = Math.max(1, parseInt(data.perPage, 10) || 20);
            const pageCount = Math.max(1, Math.ceil(items.length / perPage));
            const current = Math.min(Math.max(1, parseInt(data.page, 10) || 1), pageCount);
            return ok({ page: current, pageCount, perPage, total: items.length, items: items.slice((current - 1) * perPage, current * perPage) });
        };
        const ORDER = {
            top: (a, b) => b.votes - a.votes || b.number - a.number,
            new: (a, b) => b.number - a.number,
            updated: (a, b) => new Date(b.updated || b.created) - new Date(a.updated || a.created),
            oldest: (a, b) => a.number - b.number,
        };
        const summary = ({ body, response, ...item }) => Object.assign(item, { excerpt: body.length > 200 ? `${body.slice(0, 200)}…` : body, comments: (comments[item.number] || []).length });
        return {
            answer(path, data, method) {
                const [name, search] = path.split('?');
                data = Object.assign(Object.fromEntries(new URLSearchParams(search || '')), data || {});
                const signedIn = webui.isSignedIn;
                const item = find(data.number);
                const post = item && Number(data.commentId) ? (comments[item.number] || []).find(c => c.id === Number(data.commentId)) : item;
                const needsSignIn = ['vote', 'create', 'comment', 'post', 'report'].includes(name);
                if (needsSignIn && !signedIn) return fail(401, 'Please sign in first.');
                switch (`${method || 'POST'} ${name}`.toUpperCase()) {
                    case 'GET BOARD':
                        return ok({ name: 'Feature requests (preview)', description: 'Sample requests to preview this board. Changes last until the page reloads.', open: true, signedIn, banned: false });
                    case 'POST LIST': {
                        const q = `${data.search || ''}`.toLowerCase();
                        const status = data.status || 'active';
                        const items = requests
                            .filter(r => r.status !== 'merged' || status === 'all' || status === 'merged')
                            .filter(r => status === 'all' || (status === 'active' ? ['open', 'planned', 'in_progress'].includes(r.status) : r.status === status))
                            .filter(r => !q || `${r.title} ${r.body}`.toLowerCase().includes(q))
                            .sort(ORDER[data.sort] || ORDER.top);
                        return page(items.map(summary), data);
                    }
                    case 'GET ITEM':
                        return item ? ok(Object.assign({}, item, { response: item.response && Object.assign({}, item.response) })) : fail(404, 'This request was not found.');
                    case 'POST COMMENTS':
                        return item ? page(comments[item.number] || [], data) : fail(404, 'This request was not found.');
                    case 'POST VOTE': {
                        if (!item) return fail(404, 'This request was not found.');
                        const vote = data.vote === 'true';
                        if (vote !== item.voted) item.votes += vote ? 1 : -1;
                        item.voted = vote;
                        return ok({ voted: item.voted, votes: item.votes });
                    }
                    case 'POST CREATE': {
                        const title = `${data.title || ''}`.trim();
                        if (!title) return fail(400, 'A title is required.');
                        const added = request(nextNumber++, title.slice(0, LIMITS.title), 'open', 1, 0, `${data.body || ''}`.slice(0, LIMITS.body), { mine: true, voted: true });
                        requests.push(added);
                        return ok({ number: added.number, linksApproved: true });
                    }
                    case 'POST COMMENT': {
                        if (!item) return fail(404, 'This request was not found.');
                        const body = `${data.body || ''}`.trim();
                        if (!body) return fail(400, 'Write a comment first.');
                        (comments[item.number] = comments[item.number] || []).push(comment(nextComment++, body.slice(0, LIMITS.comment), 0, { mine: true }));
                        return ok({ id: nextComment - 1, linksApproved: true });
                    }
                    case 'PATCH POST':
                        if (!post || !post.mine) return fail(403, 'Only your own posts can be changed.');
                        if (post === item && `${data.title || ''}`.trim()) item.title = `${data.title}`.trim().slice(0, LIMITS.title);
                        post.body = `${data.body || ''}`;
                        post.edited = true;
                        post.updated = ago(0);
                        return ok({ linksApproved: true });
                    case 'DELETE POST':
                        if (!post || !post.mine) return fail(403, 'Only your own posts can be deleted.');
                        if (post === item) requests.splice(requests.indexOf(item), 1);
                        else comments[item.number].splice(comments[item.number].indexOf(post), 1);
                        return ok({});
                    case 'POST REPORT':
                        return post ? ok({}) : fail(404, 'This post was not found.');
                }
                return fail(404, 'The preview does not answer this.');
            }
        };
    }

    // Messages from the API are plain text, so they are always shown with textContent.
    async function readBody(resp) {
        let text = '';
        try { text = (await resp.text()).trim(); } catch (_) { }
        let json = null;
        if (text.startsWith('{') || text.startsWith('[')) {
            try { json = JSON.parse(text); } catch (_) { }
        }
        return { status: resp.status, json, message: json && typeof json.message === 'string' ? json.message : (json ? '' : text) };
    }

    const el = (tag, attr) => webui.create(tag, attr);
    const formatDate = iso => {
        const date = new Date(iso);
        return isNaN(date) ? '' : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    };
    const toInt = (value, fallback) => {
        const n = parseInt(value, 10);
        return n > 0 ? n : fallback;
    };

    webui.define('webui-feature-requests', {
        preload: 'user-text toggle-icon pagination icon',
        attr: ['key', 'base', 'per-page'],
        constructor() {
            const t = this;
            const root = t.template;
            t._name = root.querySelector('#name');
            t._desc = root.querySelector('#desc');
            t._status = root.querySelector('#status');
            t._previewNote = root.querySelector('#preview');
            t._views = {
                list: root.querySelector('#list'),
                item: root.querySelector('#item'),
                new: root.querySelector('#new'),
                missing: root.querySelector('#missing'),
            };
            t._search = root.querySelector('#search');
            t._sort = root.querySelector('#sort');
            t._filter = root.querySelector('#filter');
            t._items = root.querySelector('#items');
            t._empty = root.querySelector('#empty');
            t._pager = root.querySelector('#pager');
            t._newLink = root.querySelector('#new-link');
            t._itemBox = root.querySelector('#item-box');
            t._form = root.querySelector('#new-form');
            t._title = root.querySelector('#new-title');
            t._body = root.querySelector('#new-body');
            t._newNote = root.querySelector('#new-note');
            t._backLinks = [...root.querySelectorAll('.back')];
            root.querySelectorAll('.help').forEach(p => p.textContent = HELP);
            t._title.maxLength = LIMITS.title;
            t._body.maxLength = LIMITS.body;
            SORTS.forEach(([value, text]) => t._sort.append(el('option', { value, text })));
            FILTERS.forEach(([value, text]) => t._filter.append(el('option', { value, text })));

            root.querySelector('#search-form').addEventListener('submit', ev => {
                ev.preventDefault();
                t.go(t.listUrl({ q: t._search.value.trim(), page: 1 }));
            });
            t._sort.addEventListener('change', () => t.go(t.listUrl({ sort: t._sort.value, page: 1 })));
            t._filter.addEventListener('change', () => t.go(t.listUrl({ status: t._filter.value, page: 1 })));
            t._pager.addEventListener('change', ev => {
                ev.stopPropagation();
                const page = t._pager.page || 1;
                if (t._route?.view === 'list' && page !== t._route.page) t.go(t.listUrl({ page }));
            });
            t._form.addEventListener('submit', ev => {
                ev.preventDefault();
                t.submitRequest();
            });
            root.querySelector('#new-cancel').addEventListener('click', () => t.go(t.listUrl({})));
            // Links between the board's own addresses stay in the page, so the back button and shared links work.
            t._onClick = ev => {
                if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
                const a = ev.composedPath().find(node => node.localName === 'a');
                if (!a || !a.hasAttribute('data-route')) return;
                ev.preventDefault();
                t.go(a.getAttribute('href'));
            };
            t._onPopState = () => t.refresh();
        },
        attrChanged(property) {
            const t = this;
            if (!t._ready) return;
            if (property === 'key') {
                t._boardInfo = t._boardLoad = null;
                t._preview = null;
                t.refresh(true);
            } else {
                t.refresh(true);
            }
        },
        connected() {
            const t = this;
            t._ready = true;
            t._role = webui.getData('session-user-role');
            t.shadowRoot.addEventListener('click', t._onClick);
            window.addEventListener('popstate', t._onPopState);
            // page-path changes on moves inside the route, as from the list to a request. Signing in or out reloads.
            t.addDataset('subscribe', 'page-path:setPagePath|session-user-role:setUserRole');
            t.refresh(true);
        },
        reconnected() {
            const t = this;
            window.addEventListener('popstate', t._onPopState);
        },
        disconnected() {
            const t = this;
            window.removeEventListener('popstate', t._onPopState);
        },
        setPagePath() {
            this.refresh();
        },
        setUserRole() {
            const t = this;
            if (!t._ready) return;
            // Subscribing passes the role it already has, which needs no second request.
            const role = webui.getData('session-user-role');
            if (role === t._role) return;
            t._role = role;
            t._boardInfo = t._boardLoad = null;
            t.refresh(true);
        },
        props: {
            /** The base path to put before "/new", which is nothing at the site's root, since "//new" is another site. */
            linkRoot: {
                get() { return this.basePath === '/' ? '' : this.basePath; }
            },
            basePath: {
                get() {
                    let base = `${this.base || '/feature-requests'}`.trim();
                    if (!base.startsWith('/')) base = `/${base}`;
                    return base.length > 1 ? base.replace(/\/+$/, '') : base;
                }
            },
            pageSize: {
                get() { return Math.min(100, toInt(this.perPage, 20)); }
            }
        },
        /** Where this page is on the board: the list, the submit form, or one request. */
        readRoute() {
            const t = this;
            const base = t.basePath.toLowerCase();
            const path = location.pathname.replace(/\/+$/, '');
            const query = new URLSearchParams(location.search);
            const rest = path.toLowerCase().startsWith(base) ? path.slice(base.length).replace(/^\/+/, '') : '';
            const route = {
                view: 'list',
                page: toInt(query.get('page'), 1),
                sort: SORTS.some(([v]) => v === query.get('sort')) ? query.get('sort') : 'top',
                status: FILTERS.some(([v]) => v === query.get('status')) ? query.get('status') : 'active',
                q: (query.get('q') || '').slice(0, 100),
                cpage: toInt(query.get('cpage'), 1),
            };
            const issue = /^issue-(\d{1,9})$/i.exec(rest);
            if (issue) {
                route.view = 'item';
                route.number = parseInt(issue[1], 10);
            } else if (rest.toLowerCase() === 'new') {
                route.view = 'new';
            } else if (rest) {
                route.view = 'missing';
            }
            return route;
        },
        listUrl(changes) {
            const t = this;
            const current = t._route?.view === 'list' ? t._route : { page: 1, sort: 'top', status: 'active', q: '' };
            const next = Object.assign({}, current, changes);
            const query = new URLSearchParams();
            if (next.q) query.set('q', next.q);
            if (next.sort && next.sort !== 'top') query.set('sort', next.sort);
            if (next.status && next.status !== 'active') query.set('status', next.status);
            if (next.page > 1) query.set('page', next.page);
            const search = query.toString();
            return `${t.basePath}${search ? `?${search}` : ''}`;
        },
        itemUrl(number, cpage) {
            return `${this.linkRoot}/issue-${number}${cpage > 1 ? `?cpage=${cpage}` : ''}`;
        },
        go(url) {
            const t = this;
            webui.navigateTo(url);
            t.refresh();
        },
        routeLink(href, text) {
            return el('a', { href, 'data-route': '', text });
        },
        setStatus(message, variant, action) {
            const t = this;
            t._status.replaceChildren();
            if (message) t._status.append(document.createTextNode(message));
            if (action) t._status.append(document.createTextNode(' '), action);
            if (message) t._status.setAttribute('data-variant', variant || 'info');
            else t._status.removeAttribute('data-variant');
        },
        signinUrl() {
            // The same sign-in webui-myfi-info uses: www.stoicdreams.com signs in for this site and comes back here.
            const path = location.pathname + location.search;
            return `https://www.stoicdreams.com/signin?domain=${encodeURIComponent(location.hostname)}&return=${encodeURIComponent(path)}`;
        },
        askToSignIn(what) {
            const t = this;
            if (t._preview) {
                t.setStatus(`Please sign in to ${what}. In this preview, use the simulated sign-in.`, 'info');
                return;
            }
            t.setStatus(`Please sign in to ${what}.`, 'info', el('a', { href: t.signinUrl(), text: 'Sign in' }));
        },
        async api(path, data, method) {
            const t = this;
            if (t._preview) return t._preview.answer(path, data, method);
            const resp = await webui.fetchApi(`featurerequests/${path}`, data, method);
            return await readBody(resp);
        },
        /** The board's details. Refreshes started together share one request. */
        board() {
            const t = this;
            if (t._boardLoad) return t._boardLoad;
            const load = t._boardLoad = t.loadBoard().then(info => {
                if (t._boardLoad === load) t._boardInfo = info;
                return info;
            }, ex => {
                if (t._boardLoad === load) t._boardLoad = null;
                throw ex;
            });
            return load;
        },
        async loadBoard() {
            const t = this;
            let info = t._preview ? null : await t.realBoard().catch(ex => {
                // On a local or IP address, where My Fidelity never answers, a developer previews the board with sample requests.
                if (!webui.isLocalhost) throw ex;
                t._preview = previewBoard();
                t._previewNote.textContent = `Preview with sample requests, shown only on local and IP addresses. Nothing is saved. The real board is not shown here: ${ex.message}`;
                return null;
            });
            if (!info) info = t._preview.answer('board', null, 'get').json;
            t._previewNote.hidden = !t._preview;
            t.toggleAttribute('preview', !!t._preview);
            t._name.textContent = info.name || '';
            t._desc.textContent = info.description || '';
            return info;
        },
        async realBoard() {
            const t = this;
            const key = `${t.key || ''}`.trim();
            if (!key) throw new Error('Set the key attribute to a feature request board key from My Fidelity.');
            let answer;
            try {
                answer = await t.api(`board?key=${encodeURIComponent(key)}`, null, 'get');
            } catch (_) {
                throw new Error('My Fidelity could not be reached.');
            }
            if (answer.status !== 200 || !answer.json) throw new Error('This board is not available on this domain.');
            return answer.json;
        },
        markUnavailable(reason) {
            const t = this;
            t.setAttribute('state', 'unavailable');
            // Visitors see nothing, but a developer running the site locally sees why.
            if (webui.isLocalhost) {
                t.setStatus(`Feature requests unavailable: ${reason}`, 'warning');
                return;
            }
            t.setAttribute('unavailable', '');
        },
        showView(view) {
            const t = this;
            Object.entries(t._views).forEach(([name, box]) => { box.hidden = name !== view; });
            t.setAttribute('view', view);
        },
        /** Show what the address asks for. Nothing happens when it is what is already shown, unless force. */
        async refresh(force) {
            const t = this;
            if (!t._ready || !t.isConnected) return;
            const route = t.readRoute();
            const signature = JSON.stringify(route);
            if (!force && signature === t._signature) return;
            // A message about what was just done stays while its page reloads, and goes when the visitor moves on.
            if (signature !== t._signature) t.setStatus('');
            t._signature = signature;
            t._route = route;
            const lid = t._lid = webui.uuid();
            const stale = () => t._lid !== lid;
            t.setAttribute('state', 'loading');
            try {
                const board = await t.board();
                await Promise.all(['webui-user-text', 'webui-toggle-icon', 'webui-pagination'].map(name => customElements.whenDefined(name)));
                if (stale()) return;
                t.removeAttribute('unavailable');
                t._newLink.setAttribute('href', `${t.linkRoot}/new`);
                t._backLinks.forEach(a => a.setAttribute('href', t.listUrl({})));
                t.showView(route.view);
                if (route.view === 'list') await t.loadList(route, stale);
                else if (route.view === 'item') await t.loadItem(route, stale);
                else if (route.view === 'new') t.showNewForm(board);
                if (stale()) return;
                t.setAttribute('state', 'ready');
            } catch (ex) {
                if (stale()) return;
                t.markUnavailable(ex.message || `${ex}`);
            }
        },
        voteToggle(item) {
            const t = this;
            const toggle = el('webui-toggle-icon', {
                class: 'vote',
                'icon-on': 'thumbs-up|fill',
                'icon-off': 'thumbs-up',
                'theme-on': 'primary',
                'title-on': `Take back your vote for request ${item.number}`,
                'title-off': `Vote for request ${item.number}`,
                label: `${item.votes || 0}`,
            });
            toggle.setValue(!!item.voted);
            toggle.addEventListener('change', () => t.vote(item, toggle));
            return toggle;
        },
        async vote(item, toggle) {
            const t = this;
            if (toggle._reverting) return;
            const revert = () => {
                toggle._reverting = true;
                toggle.setValue(!toggle.value);
                toggle._reverting = false;
            };
            const vote = toggle.value;
            if (!t._boardInfo?.signedIn) {
                revert();
                t.askToSignIn('vote');
                return;
            }
            if (vote && item.status === 'merged') {
                revert();
                t.setStatus('This request was merged into another. Please vote there.', 'info');
                return;
            }
            toggle.setAttribute('disabled', '');
            try {
                const answer = await t.api('vote', { key: t.key, number: item.number, vote: vote ? 'true' : 'false' });
                if (answer.status === 200 && answer.json) {
                    item.voted = answer.json.voted;
                    item.votes = answer.json.votes;
                    toggle.setAttribute('label', `${answer.json.votes}`);
                    t.dispatchEvent(new CustomEvent('voted', { detail: { number: item.number, voted: item.voted }, bubbles: true, composed: true }));
                } else {
                    revert();
                    t.setStatus(answer.message || 'Your vote could not be saved. Please try again later.', 'danger');
                }
            } catch (_) {
                revert();
                t.setStatus('We could not reach the server. Please try again later.', 'danger');
            } finally {
                toggle.removeAttribute('disabled');
            }
        },
        statusBadge(status) {
            return el('span', { class: 'badge', 'data-status': status, text: STATUS[status] || status });
        },
        async loadList(route, stale) {
            const t = this;
            t._search.value = route.q;
            t._sort.value = route.sort;
            t._filter.value = route.status;
            const answer = await t.api('list', { key: t.key, page: route.page, perPage: t.pageSize, sort: route.sort, status: route.status, search: route.q });
            if (stale()) return;
            if (answer.status !== 200 || !answer.json) {
                t._items.replaceChildren();
                t._empty.hidden = true;
                t.setStatus(answer.message || 'The requests could not be loaded. Please try again later.', 'danger');
                return;
            }
            const list = answer.json;
            const rows = document.createDocumentFragment();
            (list.items || []).forEach(item => rows.append(t.listRow(item)));
            t._items.replaceChildren(rows);
            t._empty.hidden = (list.items || []).length > 0;
            t._empty.textContent = route.q ? 'No requests match your search.' : 'No requests yet. Be the first to suggest one.';
            t._pager.hidden = (list.total || 0) <= t.pageSize;
            t._pager.perPage = t.pageSize;
            t._pager.totalCount = list.total || 0;
            t._pager.setValue(list.page || 1);
        },
        listRow(item) {
            const t = this;
            const li = el('li', { class: 'request', 'data-number': `${item.number}` });
            li.append(t.voteToggle(item));
            const main = el('div', { class: 'main' });
            const title = el('div', { class: 'title' });
            title.append(t.routeLink(t.itemUrl(item.number), item.title), t.statusBadge(item.status));
            main.append(title);
            if (item.excerpt) {
                // One formatted line, with any formatting the 200 character cut left open tidied away.
                const excerpt = el('webui-user-text', { class: 'excerpt', preview: '' });
                excerpt.setText(item.excerpt);
                main.append(excerpt);
            }
            const meta = [`#${item.number}`, `${item.comments || 0} comment${item.comments === 1 ? '' : 's'}`, formatDate(item.created)];
            if (item.mine) meta.push('Yours');
            if (item.hidden) meta.push('Hidden by the team');
            main.append(el('p', { class: 'meta', text: meta.filter(Boolean).join(' · ') }));
            li.append(main);
            return li;
        },
        async loadItem(route, stale) {
            const t = this;
            const answer = await t.api(`item?key=${encodeURIComponent(t.key)}&number=${route.number}`, null, 'get');
            if (stale()) return;
            if (answer.status !== 200 || !answer.json) {
                t._itemBox.replaceChildren(el('p', { class: 'missing', text: answer.status === 404 ? 'This request was not found. It may have been removed.' : (answer.message || 'This request could not be loaded.') }));
                return;
            }
            const item = answer.json;
            t._item = item;
            const box = document.createDocumentFragment();
            const article = el('article', { class: 'request-detail' });
            if (item.mergedInto) {
                const merged = el('p', { class: 'merged', text: 'This request was merged into ' });
                merged.append(t.routeLink(t.itemUrl(item.mergedInto), `request #${item.mergedInto}`), document.createTextNode('. Vote and comment there.'));
                article.append(merged);
            } else if (item.status === 'merged') {
                article.append(el('p', { class: 'merged', text: 'This request was merged into another request.' }));
            }
            const head = el('div', { class: 'head' });
            head.append(t.voteToggle(item));
            const heading = el('div', { class: 'main' });
            const title = el('h3', { class: 'title', text: item.title });
            heading.append(title, t.statusBadge(item.status));
            const meta = [`#${item.number}`, `Posted ${formatDate(item.created)}`];
            if (item.edited) meta.push('edited');
            if (item.mine) meta.push('Yours');
            heading.append(el('p', { class: 'meta', text: meta.join(' · ') }));
            head.append(heading);
            article.append(head);
            if (item.hidden) article.append(el('p', { class: 'notice', text: 'Only you can see this request: the team has hidden it.' }));
            const body = el('webui-user-text', { class: 'body' });
            body.setText(item.body || '', { links: !!item.linksApproved, pending: !item.linksApproved });
            article.append(body);
            article.append(t.postActions(item, null));
            if (item.response) {
                const response = el('section', { class: 'response', 'aria-label': 'Team response' });
                response.append(el('p', { class: 'label', text: 'Team response' }));
                const text = el('webui-user-text');
                text.setText(item.response.body, { links: !!item.response.linksApproved, pending: !item.response.linksApproved });
                response.append(text);
                article.append(response);
            }
            box.append(article);
            const comments = el('section', { class: 'comments', 'aria-label': 'Comments' });
            comments.append(el('h4', { text: 'Comments' }));
            t._commentList = el('ol', { class: 'comment-list' });
            t._commentPager = el('webui-pagination', { 'hide-per-page': '', 'max-pages': '5' });
            t._commentPager.addEventListener('change', ev => {
                ev.stopPropagation();
                const page = t._commentPager.page || 1;
                if (t._route?.view === 'item' && page !== t._route.cpage) t.go(t.itemUrl(item.number, page));
            });
            comments.append(t._commentList, t._commentPager, t.commentForm(item));
            box.append(comments);
            t._itemBox.replaceChildren(box);
            await t.loadComments(item, route, stale);
        },
        async loadComments(item, route, stale) {
            const t = this;
            const answer = await t.api('comments', { key: t.key, number: item.number, page: route.cpage, perPage: t.pageSize });
            if (stale()) return;
            if (answer.status !== 200 || !answer.json) {
                t._commentList.replaceChildren(el('li', { class: 'empty', text: 'The comments could not be loaded.' }));
                return;
            }
            const list = answer.json;
            const rows = document.createDocumentFragment();
            (list.items || []).forEach(comment => rows.append(t.commentRow(item, comment)));
            if (!(list.items || []).length) rows.append(el('li', { class: 'empty', text: 'No comments yet.' }));
            t._commentList.replaceChildren(rows);
            t._commentPager.hidden = (list.total || 0) <= t.pageSize;
            t._commentPager.perPage = t.pageSize;
            t._commentPager.totalCount = list.total || 0;
            t._commentPager.setValue(list.page || 1);
        },
        commentRow(item, comment) {
            const t = this;
            const li = el('li', { class: 'comment', 'data-id': `${comment.id}` });
            const meta = el('p', { class: 'meta' });
            if (comment.team) meta.append(el('span', { class: 'badge team', text: 'Team' }), document.createTextNode(' '));
            const parts = [formatDate(comment.created)];
            if (comment.edited) parts.push('edited');
            if (comment.mine) parts.push('Yours');
            if (comment.hidden) parts.push('Only you can see this: the team has hidden it');
            meta.append(document.createTextNode(parts.join(' · ')));
            const text = el('webui-user-text', { class: 'body' });
            text.setText(comment.body, { links: !!comment.linksApproved, pending: !comment.linksApproved });
            li.append(meta, text, t.postActions(item, comment));
            return li;
        },
        /** Edit and Delete for the visitor's own post, Report for anyone else's. */
        postActions(item, comment) {
            const t = this;
            const post = comment || item;
            const bar = el('div', { class: 'actions' });
            const signedIn = !!t._boardInfo?.signedIn;
            const noun = comment ? 'comment' : 'request';
            if (post.mine) {
                if (Date.now() - new Date(post.created).getTime() < EDIT_WINDOW) {
                    bar.append(el('button', { type: 'button', text: 'Edit', 'aria-label': `Edit your ${noun}`, click: () => t.openEditor(item, comment, bar) }));
                }
                bar.append(el('button', { type: 'button', text: 'Delete', 'aria-label': `Delete your ${noun}`, click: () => t.confirmDelete(item, comment, bar) }));
            } else if (signedIn && !post.team) {
                bar.append(el('button', { type: 'button', text: 'Report', 'aria-label': `Report this ${noun}`, click: () => t.openReport(item, comment, bar) }));
            }
            return bar;
        },
        textArea(label, max, value) {
            const id = `fr-${webui.uuid()}`;
            const wrap = el('div', { class: 'field' });
            wrap.append(el('label', { for: id, text: label }));
            const input = el('textarea', { id, rows: '5' });
            input.maxLength = max;
            input.value = value || '';
            wrap.append(input);
            return { wrap, input };
        },
        openEditor(item, comment, bar) {
            const t = this;
            const form = el('form', { class: 'editor' });
            let titleInput = null;
            if (!comment) {
                const id = `fr-${webui.uuid()}`;
                const field = el('div', { class: 'field' });
                field.append(el('label', { for: id, text: 'Title' }));
                titleInput = el('input', { id, type: 'text', required: '' });
                titleInput.maxLength = LIMITS.title;
                titleInput.value = item.title;
                field.append(titleInput);
                form.append(field);
            }
            const area = t.textArea(comment ? 'Comment' : 'Description', comment ? LIMITS.comment : LIMITS.body, comment ? comment.body : item.body);
            form.append(area.wrap, el('p', { class: 'help', text: HELP }));
            const buttons = el('div', { class: 'actions' });
            const save = el('button', { type: 'submit', class: 'primary', text: 'Save' });
            buttons.append(save, el('button', { type: 'button', text: 'Cancel', click: () => form.replaceWith(bar) }));
            form.append(buttons);
            form.addEventListener('submit', async ev => {
                ev.preventDefault();
                save.disabled = true;
                try {
                    const answer = await t.api('post', {
                        key: t.key, number: item.number, commentId: comment ? comment.id : 0,
                        title: titleInput ? titleInput.value : '', body: area.input.value,
                    }, 'PATCH');
                    if (answer.status === 200) {
                        t.setStatus(answer.json && answer.json.linksApproved === false ? 'Saved. Its links will work once the team has reviewed them.' : 'Saved.', 'success');
                        t.refresh(true);
                    } else {
                        t.setStatus(answer.message || 'Your changes could not be saved.', 'danger');
                    }
                } catch (_) {
                    t.setStatus('We could not reach the server. Please try again later.', 'danger');
                } finally {
                    save.disabled = false;
                }
            });
            bar.replaceWith(form);
            (titleInput || area.input).focus();
        },
        confirmDelete(item, comment, bar) {
            const t = this;
            const noun = comment ? 'comment' : 'request, with its comments and votes';
            const box = el('div', { class: 'confirm', role: 'group', 'aria-label': 'Confirm delete' });
            box.append(el('span', { text: `Delete this ${noun}? This can't be undone.` }));
            const yes = el('button', { type: 'button', class: 'danger', text: 'Delete' });
            yes.addEventListener('click', async () => {
                yes.disabled = true;
                try {
                    const answer = await t.api('post', { key: t.key, number: item.number, commentId: comment ? comment.id : 0 }, 'DELETE');
                    if (answer.status === 200) {
                        if (comment) t.refresh(true);
                        else t.go(t.listUrl({}));
                        t.setStatus(comment ? 'Your comment was deleted.' : 'Your request was deleted.', 'success');
                    } else {
                        t.setStatus(answer.message || 'It could not be deleted.', 'danger');
                        box.replaceWith(bar);
                    }
                } catch (_) {
                    t.setStatus('We could not reach the server. Please try again later.', 'danger');
                    box.replaceWith(bar);
                }
            });
            box.append(yes, el('button', { type: 'button', text: 'Keep it', click: () => box.replaceWith(bar) }));
            bar.replaceWith(box);
            yes.focus();
        },
        openReport(item, comment, bar) {
            const t = this;
            const form = el('form', { class: 'editor' });
            const area = t.textArea('Why are you reporting this? (optional)', LIMITS.reason, '');
            area.input.rows = 2;
            const send = el('button', { type: 'submit', class: 'primary', text: 'Send report' });
            const buttons = el('div', { class: 'actions' });
            buttons.append(send, el('button', { type: 'button', text: 'Cancel', click: () => form.replaceWith(bar) }));
            form.append(area.wrap, buttons);
            form.addEventListener('submit', async ev => {
                ev.preventDefault();
                send.disabled = true;
                try {
                    const answer = await t.api('report', { key: t.key, number: item.number, commentId: comment ? comment.id : 0, reason: area.input.value });
                    if (answer.status === 200) {
                        form.replaceWith(el('p', { class: 'reported', text: 'Reported. Thank you.' }));
                        t.setStatus(answer.message || 'Thank you. The team will review it.', 'success');
                    } else {
                        t.setStatus(answer.message || 'Your report could not be sent.', 'danger');
                        send.disabled = false;
                    }
                } catch (_) {
                    t.setStatus('We could not reach the server. Please try again later.', 'danger');
                    send.disabled = false;
                }
            });
            bar.replaceWith(form);
            area.input.focus();
        },
        commentForm(item) {
            const t = this;
            const board = t._boardInfo || {};
            if (item.status === 'merged') return el('p', { class: 'note', text: 'Comments are closed on merged requests.' });
            if (!board.signedIn) {
                const p = el('p', { class: 'note', text: 'Sign in to comment. ' });
                p.append(el('a', { href: t.signinUrl(), text: 'Sign in' }));
                return p;
            }
            if (board.banned) return el('p', { class: 'note', text: 'You can\'t comment on this board.' });
            if (!board.open) return el('p', { class: 'note', text: 'This board isn\'t taking new comments right now.' });
            const form = el('form', { class: 'editor comment-form' });
            const area = t.textArea('Add a comment', LIMITS.comment, '');
            area.input.required = true;
            const post = el('button', { type: 'submit', class: 'primary', text: 'Post comment' });
            form.append(area.wrap, el('p', { class: 'help', text: HELP }), post);
            form.addEventListener('submit', async ev => {
                ev.preventDefault();
                if (!area.input.value.trim()) {
                    t.setStatus('Please write a comment first.', 'warning');
                    area.input.focus();
                    return;
                }
                post.disabled = true;
                try {
                    const answer = await t.api('comment', { key: t.key, number: item.number, body: area.input.value });
                    if (answer.status === 200) {
                        area.input.value = '';
                        t.setStatus(answer.json && answer.json.linksApproved === false ? 'Comment posted. Its links will work once the team has reviewed them.' : 'Comment posted.', 'success');
                        t.refresh(true);
                    } else {
                        t.setStatus(answer.message || 'Your comment could not be posted.', 'danger');
                    }
                } catch (_) {
                    t.setStatus('We could not reach the server. Please try again later.', 'danger');
                } finally {
                    post.disabled = false;
                }
            });
            return form;
        },
        showNewForm(board) {
            const t = this;
            const canPost = board.signedIn && !board.banned && board.open;
            t._form.hidden = !canPost;
            t._newNote.replaceChildren();
            if (!board.signedIn) {
                t._newNote.append(document.createTextNode('Please sign in to request a feature. '), el('a', { href: t.signinUrl(), text: 'Sign in' }));
            } else if (board.banned) {
                t._newNote.textContent = 'You can\'t post on this board.';
            } else if (!board.open) {
                t._newNote.textContent = 'This board isn\'t taking new requests right now.';
            }
            t._newNote.hidden = canPost;
            if (canPost) t._title.focus();
        },
        async submitRequest() {
            const t = this;
            if (t._busy) return;
            const title = t._title.value.trim();
            if (!title) {
                t.setStatus('Please give your request a title.', 'warning');
                t._title.focus();
                return;
            }
            t._busy = true;
            const submit = t._form.querySelector('[type="submit"]');
            submit.disabled = true;
            try {
                const answer = await t.api('create', { key: t.key, title, body: t._body.value });
                if (answer.status === 200 && answer.json) {
                    t._title.value = '';
                    t._body.value = '';
                    t.dispatchEvent(new CustomEvent('submitted', { detail: { number: answer.json.number }, bubbles: true, composed: true }));
                    t.go(t.itemUrl(answer.json.number));
                    t.setStatus(answer.json.linksApproved === false ? 'Thank you! Your request is posted. Its links will work once the team has reviewed them.' : 'Thank you! Your request is posted.', 'success');
                } else {
                    t.setStatus(answer.message || 'Your request could not be posted. Please try again later.', 'danger');
                }
            } catch (_) {
                t.setStatus('We could not reach the server. Please try again later.', 'danger');
            } finally {
                t._busy = false;
                submit.disabled = false;
            }
        },
        shadowTemplate: `
<header part="header">
<h2 id="name" part="name"></h2>
<p id="desc" part="description"></p>
</header>
<p id="preview" class="note" part="preview" hidden></p>
<p id="status" role="status" aria-live="polite" part="status"></p>
<section id="list" hidden>
<div class="toolbar">
<form id="search-form" role="search">
<label for="search">Search requests</label>
<div class="row"><input id="search" type="search" maxlength="100" /><button type="submit">Search</button></div>
</form>
<div class="field"><label for="sort">Sort by</label><select id="sort"></select></div>
<div class="field"><label for="filter">Show</label><select id="filter"></select></div>
<a id="new-link" class="button primary" data-route>Request a feature</a>
</div>
<ul id="items" class="request-list"></ul>
<p id="empty" class="note" hidden></p>
<webui-pagination id="pager" hide-per-page max-pages="5" hidden></webui-pagination>
</section>
<section id="item" hidden>
<a class="back" data-route>All requests</a>
<div id="item-box"></div>
</section>
<section id="new" hidden>
<a class="back" data-route>All requests</a>
<h3>Request a feature</h3>
<p id="new-note" class="note" hidden></p>
<form id="new-form" class="editor" hidden>
<div class="field"><label for="new-title">Title</label><input id="new-title" type="text" required /></div>
<div class="field"><label for="new-body">Description</label><textarea id="new-body" rows="8"></textarea></div>
<p class="help"></p>
<div class="actions"><button type="submit" class="primary">Submit request</button><button type="button" id="new-cancel">Cancel</button></div>
</form>
</section>
<section id="missing" hidden>
<p class="note">This page of the board was not found.</p>
<a class="back" data-route>All requests</a>
</section>
<style type="text/css">
:host {
display:block;
overflow-wrap:anywhere;
}
:host([unavailable]) { display:none; }
[hidden] { display:none !important; }
h2, h3, h4 { margin:0 0 var(--padding, 8px); }
#desc { margin:0 0 var(--padding, 8px); white-space:pre-line; color:var(--color-muted, inherit); }
#desc:empty, #status:empty { display:none; }
#status {
padding:var(--padding, 8px);
border-radius:var(--corners, 8px);
background:var(--color-surface, rgba(127,127,127,0.1));
}
#status[data-variant="danger"] { border-inline-start:4px solid var(--color-danger, #c33); }
#status[data-variant="warning"] { border-inline-start:4px solid var(--color-warning, #c93); }
#status[data-variant="success"] { border-inline-start:4px solid var(--color-success, #393); }
.toolbar {
display:flex;
flex-wrap:wrap;
gap:var(--padding, 8px);
align-items:flex-end;
margin-bottom:var(--padding, 8px);
}
#search-form { flex:1 1 16em; }
.row { display:flex; gap:calc(var(--padding, 8px) / 2); }
.row input { flex:1; min-width:0; }
.field { display:flex; flex-direction:column; gap:2px; margin-bottom:var(--padding, 8px); }
.toolbar .field { margin:0; }
label { font-size:0.9em; }
input, select, textarea, button, .button {
font:inherit;
color:inherit;
background:var(--color-field, transparent);
border:1px solid var(--color-line, rgba(127,127,127,0.5));
border-radius:var(--corners, 8px);
padding:calc(var(--padding, 8px) / 2) var(--padding, 8px);
}
textarea { resize:vertical; width:100%; box-sizing:border-box; }
/* The native look ignores the background on some systems, such as WebKitGTK, leaving light text on a light box. */
select { appearance:none; -webkit-appearance:none; cursor:pointer; background-image:linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%); background-position:right calc(var(--padding, 8px) + 5px) center, right var(--padding, 8px) center; background-size:5px 5px; background-repeat:no-repeat; padding-right:calc(var(--padding, 8px) * 2 + 10px); }
select option { background-color:var(--color-field, Canvas); color:var(--color-field-offset, CanvasText); }
.editor input[type="text"] { width:100%; box-sizing:border-box; }
button, .button { cursor:pointer; text-decoration:none; display:inline-block; }
button:disabled { cursor:default; opacity:0.6; }
.primary { background:var(--theme-color, var(--color-primary, #36c)); color:var(--theme-color-offset, #fff); border-color:transparent; }
.danger { background:var(--color-danger, #c33); color:#fff; border-color:transparent; }
a { color:var(--color-link, inherit); }
a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
outline:var(--focus-outline, 2px solid currentColor);
outline-offset:var(--focus-offset, 2px);
}
.request-list, .comment-list { list-style:none; margin:0; padding:0; }
.request, .head {
display:flex;
gap:var(--padding, 8px);
align-items:flex-start;
}
.request {
padding:var(--padding, 8px) 0;
border-bottom:1px solid var(--color-line, rgba(127,127,127,0.3));
}
.main { flex:1; min-width:0; }
.title { display:flex; flex-wrap:wrap; gap:calc(var(--padding, 8px) / 2); align-items:baseline; }
.request .title a { font-weight:600; }
.excerpt, .meta { margin:2px 0 0; }
.meta { font-size:0.85em; color:var(--color-muted, inherit); }
.badge {
font-size:0.75em;
padding:1px 6px;
border-radius:999px;
border:1px solid var(--color-line, rgba(127,127,127,0.5));
white-space:nowrap;
}
.badge[data-status="planned"], .badge[data-status="in_progress"] { border-color:var(--color-info, #39c); }
.badge[data-status="done"] { border-color:var(--color-success, #393); }
.badge[data-status="declined"], .badge[data-status="merged"] { opacity:0.75; }
.badge.team { border-color:var(--theme-color, #36c); }
.back { display:inline-block; margin-bottom:var(--padding, 8px); }
.request-detail .body { margin:var(--padding, 8px) 0; }
.merged, .notice, .note { padding:calc(var(--padding, 8px) / 2) 0; color:var(--color-muted, inherit); }
.response {
margin:var(--padding, 8px) 0;
padding:var(--padding, 8px);
border-inline-start:4px solid var(--theme-color, #36c);
background:var(--color-surface, rgba(127,127,127,0.08));
border-radius:var(--corners, 8px);
}
.response .label { margin:0 0 4px; font-weight:600; }
.comments { margin-top:calc(var(--padding, 8px) * 2); }
.comment { padding:var(--padding, 8px) 0; border-bottom:1px solid var(--color-line, rgba(127,127,127,0.3)); }
.actions, .confirm { display:flex; flex-wrap:wrap; gap:calc(var(--padding, 8px) / 2); align-items:center; margin-top:4px; }
.actions:empty { display:none; }
.actions button { font-size:0.85em; }
.help { font-size:0.85em; color:var(--color-muted, inherit); margin:0 0 var(--padding, 8px); }
.comment-form { margin-top:var(--padding, 8px); }
</style>
`
    });
}
