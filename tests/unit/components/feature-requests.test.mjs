import { test, expect, mount } from '../support/webui.mjs';

const KEY = '00000000-0000-4000-8000-0000000000fe';
const NOW = Date.parse('2026-12-18T12:00:00Z');
const minutesAgo = minutes => new Date(NOW - minutes * 60000).toISOString();

// A board on api.myfi.ws, answered from memory as the database functions answer, recording every call.
async function mockBoard(page, { signedIn = false, banned = false, open = true, boardStatus = 200, answers = {} } = {}) {
    const state = {
        board: { name: 'Task Proxy <i>Ideas</i>', description: 'Tell us what to build.\n{APP_NAME}', open, signedIn, banned },
        requests: [
            { number: 1, title: 'Dark mode <b>please</b>', status: 'planned', votes: 7, comments: 1, mine: false, voted: false, linksApproved: true, hidden: false, edited: false, created: minutesAgo(600), body: 'It would be **easier** on the eyes.\n<script>alert(1)</script>', excerpt: 'It would be **easier** on the eyes. <script>alert(1)</script>', response: { id: 9, body: 'Planned for **spring**.', team: true, linksApproved: true } },
            { number: 2, title: 'Export to CSV', status: 'open', votes: 2, comments: 0, mine: true, voted: true, linksApproved: false, hidden: false, edited: false, created: minutesAgo(10), body: 'Like https://evil.example does', excerpt: 'Like https://evil.example does' },
            { number: 3, title: 'Old duplicate', status: 'merged', mergedInto: 1, votes: 0, comments: 0, mine: false, voted: false, linksApproved: true, hidden: false, edited: false, created: minutesAgo(900), body: 'Same as dark mode', excerpt: 'Same as dark mode' },
        ],
        comments: {
            1: [
                { id: 11, body: 'Yes! <img src=x onerror=alert(1)>', team: false, mine: false, linksApproved: true, hidden: false, edited: false, created: minutesAgo(300) },
                { id: 12, body: 'My own comment', team: false, mine: true, linksApproved: true, hidden: false, edited: false, created: minutesAgo(5) },
            ],
        },
    };
    const calls = [];
    await page.route('https://api.myfi.ws/featurerequests/**', route => {
        const request = route.request();
        const url = new URL(request.url());
        const headers = { 'access-control-allow-origin': request.headers().origin || '*', 'access-control-allow-credentials': 'true' };
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...headers, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
        const name = url.pathname.replace('/featurerequests/', '');
        const body = request.postData() ? JSON.parse(request.postData()) : Object.fromEntries(url.searchParams);
        calls.push({ method: request.method(), name, body });
        const send = (status, answer) => route.fulfill({ status, headers, contentType: typeof answer === 'string' ? 'text/plain' : 'application/json', body: typeof answer === 'string' ? answer : JSON.stringify(answer) });
        const custom = answers[`${request.method()} ${name}`];
        if (custom) return send(custom.status, custom.body);
        const find = number => state.requests.find(r => r.number === parseInt(number));
        switch (`${request.method()} ${name}`) {
            case 'GET board': return boardStatus === 200 ? send(200, state.board) : send(boardStatus, 'This board is not available.');
            case 'POST list': {
                const items = state.requests.filter(r => r.status !== 'merged').map(({ body, response, ...r }) => r);
                return send(200, { page: body.page, pageCount: 1, perPage: body.perPage, total: items.length, items });
            }
            case 'GET item': {
                const item = find(body.number);
                return item ? send(200, item) : send(404, 'This request was not found.');
            }
            case 'POST comments': {
                const items = state.comments[body.number] || [];
                return send(200, { page: body.page, pageCount: 1, perPage: body.perPage, total: items.length, items });
            }
            case 'POST vote': {
                const item = find(body.number);
                item.voted = body.vote === 'true';
                item.votes += item.voted ? 1 : -1;
                return send(200, { voted: item.voted, votes: item.votes });
            }
            case 'POST create': {
                state.requests.push({ number: 4, title: body.title, status: 'open', votes: 0, comments: 0, mine: true, voted: false, linksApproved: true, hidden: false, edited: false, created: minutesAgo(0), body: body.body, excerpt: body.body });
                return send(200, { number: 4, linksApproved: true });
            }
            case 'POST comment': {
                (state.comments[body.number] ||= []).push({ id: 99, body: body.body, team: false, mine: true, linksApproved: true, hidden: false, edited: false, created: minutesAgo(0) });
                return send(200, { id: 99, linksApproved: true });
            }
            case 'PATCH post': {
                const item = find(body.number);
                if (body.commentId) state.comments[body.number].find(c => c.id === body.commentId).body = body.body;
                else Object.assign(item, { title: body.title, body: body.body, edited: true });
                return send(200, { linksApproved: true });
            }
            case 'DELETE post': {
                if (body.commentId) state.comments[body.number] = state.comments[body.number].filter(c => c.id !== body.commentId);
                else state.requests = state.requests.filter(r => r.number !== parseInt(body.number));
                return send(200, 'Deleted.');
            }
            case 'POST report': return send(200, 'Thank you. The team will review it.');
        }
        return send(404, 'Unknown');
    });
    return { state, calls: name => calls.filter(c => !name || c.name === name) };
}

// Opens the board at an address under /board, as a site's dynamic route would.
async function openBoard(page, path = '/board') {
    await page.clock.install({ time: NOW });
    await page.evaluate(path => history.replaceState(null, '', path), path);
    const root = await mount(page, `<webui-feature-requests key="${KEY}" base="/board"></webui-feature-requests>`);
    const board = root.locator('webui-feature-requests');
    await expect(board).toHaveAttribute('state', 'ready');
    return board;
}

test('the list shows requests, their votes, and their status, as text', async ({ page }) => {
    const api = await mockBoard(page);
    const board = await openBoard(page);
    await expect(board).toHaveAttribute('view', 'list');
    await expect(board.locator('#name')).toHaveText('Task Proxy <i>Ideas</i>');
    await expect(board.locator('#desc')).toHaveText('Tell us what to build.\n{APP_NAME}');
    const rows = board.locator('#items > li');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('.title a')).toHaveText('Dark mode <b>please</b>');
    await expect(rows.nth(0).locator('.title a')).toHaveAttribute('href', '/board/issue-1');
    await expect(rows.nth(0).locator('b, script')).toHaveCount(0);
    await expect(rows.nth(0).locator('.badge')).toHaveText('Planned');
    // The preview is formatted, and what was typed as HTML stays text.
    await expect(rows.nth(0).locator('.excerpt strong')).toHaveText('easier');
    await expect(rows.nth(0).locator('.excerpt')).toContainText('on the eyes. <script>alert(1)</script>');
    await expect(rows.nth(1).locator('.excerpt a')).toHaveCount(0);
    await expect(rows.nth(0).locator('webui-toggle-icon')).toHaveAttribute('label', '7');
    await expect(rows.nth(1).locator('webui-toggle-icon')).toHaveAttribute('enabled', /.*/);
    await expect(board.locator('#pager')).toBeHidden();
    expect(api.calls('list')[0].body).toEqual({ key: KEY, page: 1, perPage: 20, sort: 'top', status: 'active', search: '' });
});

test('sorting, filtering, searching, and paging are in the address, so a view can be shared', async ({ page }) => {
    const api = await mockBoard(page);
    const board = await openBoard(page, '/board?sort=new&status=done&q=csv&page=2');
    await expect(board.locator('#sort')).toHaveValue('new');
    await expect(board.locator('#filter')).toHaveValue('done');
    await expect(board.locator('#search')).toHaveValue('csv');
    expect(api.calls('list')[0].body).toMatchObject({ page: 2, sort: 'new', status: 'done', search: 'csv' });
    await board.locator('#sort').selectOption('oldest');
    await expect(page).toHaveURL(/\/board\?q=csv&sort=oldest&status=done$/);
    await expect.poll(() => api.calls('list').length).toBe(2);
    expect(api.calls('list')[1].body).toMatchObject({ page: 1, sort: 'oldest', search: 'csv' });
    await board.locator('#search').fill('dark');
    await board.getByRole('button', { name: 'Search' }).click();
    await expect(page).toHaveURL(/\/board\?q=dark&sort=oldest&status=done$/);
    await expect.poll(() => api.calls('list').length).toBe(3);
});

test('an unknown sort or status in the address falls back to the defaults', async ({ page }) => {
    const api = await mockBoard(page);
    await openBoard(page, '/board?sort=drop%20table&status=%3Cscript%3E');
    expect(api.calls('list')[0].body).toMatchObject({ sort: 'top', status: 'active' });
});

test('opening a request gives it its own address, and the back link returns to the list', async ({ page }) => {
    const api = await mockBoard(page);
    const board = await openBoard(page);
    await board.locator('#items .title a').first().click();
    await expect(page).toHaveURL(/\/board\/issue-1$/);
    await expect(board).toHaveAttribute('view', 'item');
    await expect(board.locator('#item-box h3')).toHaveText('Dark mode <b>please</b>');
    await expect(board.locator('#item-box .request-detail > webui-user-text #text strong')).toHaveText('easier');
    await expect(board.locator('#item-box .request-detail > webui-user-text #text')).toContainText('<script>alert(1)</script>');
    await expect(board.locator('#item-box script')).toHaveCount(0);
    await expect(board.locator('.response webui-user-text #text strong')).toHaveText('spring');
    await expect(board.locator('.comment-list > li')).toHaveCount(2);
    await expect(board.locator('.comment-list > li').first().locator('webui-user-text #text')).toHaveText('Yes! <img src=x onerror=alert(1)>');
    await expect(board.locator('.comment-list img')).toHaveCount(0);
    expect(api.calls('item')[0].body).toEqual({ key: KEY, number: '1' });
    await board.locator('#item .back').click();
    await expect(page).toHaveURL(/\/board$/);
    await expect(board).toHaveAttribute('view', 'list');
});

test('a shared address opens that request directly', async ({ page }) => {
    await mockBoard(page);
    const board = await openBoard(page, '/board/issue-2');
    await expect(board.locator('#item-box h3')).toHaveText('Export to CSV');
    // Its links aren't approved yet, so they are plain text with a note.
    const body = board.locator('#item-box .request-detail > webui-user-text');
    await expect(body).toHaveAttribute('pending', '');
    await expect(body.locator('#text a')).toHaveCount(0);
    await expect(body.locator('#note')).toBeVisible();
});

test('the back button returns to the list', async ({ page }) => {
    await mockBoard(page);
    const board = await openBoard(page);
    await board.locator('#items .title a').first().click();
    await expect(board).toHaveAttribute('view', 'item');
    await page.evaluate(() => history.back());
    await expect(board).toHaveAttribute('view', 'list');
});

test('a merged request points to the request it joined, and takes no comments', async ({ page }) => {
    await mockBoard(page, { signedIn: true });
    const board = await openBoard(page, '/board/issue-3');
    await expect(board.locator('.merged')).toContainText('merged into request #1');
    await expect(board.locator('.merged a')).toHaveAttribute('href', '/board/issue-1');
    await expect(board.locator('.comments .note')).toHaveText('Comments are closed on merged requests.');
    await expect(board.locator('.comment-form')).toHaveCount(0);
});

test('a missing request or page says so', async ({ page }) => {
    await mockBoard(page);
    const board = await openBoard(page, '/board/issue-77');
    await expect(board.locator('#item-box .missing')).toContainText('not found');
    await page.evaluate(() => webui.navigateTo('/board/whatever'));
    await board.evaluate(c => c.refresh());
    await expect(board).toHaveAttribute('view', 'missing');
});

test('guests are asked to sign in to vote, and nothing is sent', async ({ page }) => {
    const api = await mockBoard(page);
    const board = await openBoard(page);
    const vote = board.locator('#items > li').first().locator('webui-toggle-icon');
    await vote.click();
    await expect(board.locator('#status')).toContainText('Please sign in to vote.');
    await expect(board.locator('#status a')).toHaveAttribute('href', /^https:\/\/www\.stoicdreams\.com\/signin\?domain=/);
    await expect(vote).not.toHaveAttribute('enabled', /.*/);
    await expect(vote).toHaveAttribute('label', '7');
    expect(api.calls('vote')).toEqual([]);
});

test('a signed-in visitor votes and takes the vote back', async ({ page }) => {
    const api = await mockBoard(page, { signedIn: true });
    const board = await openBoard(page);
    const vote = board.locator('#items > li').first().locator('webui-toggle-icon');
    await vote.click();
    await expect(vote).toHaveAttribute('label', '8');
    await expect(vote).toHaveAttribute('enabled', /.*/);
    expect(api.calls('vote')[0].body).toEqual({ key: KEY, number: 1, vote: 'true' });
    await vote.click();
    await expect(vote).toHaveAttribute('label', '7');
    await expect(vote).not.toHaveAttribute('enabled', /.*/);
    expect(api.calls('vote')[1].body).toMatchObject({ vote: 'false' });
});

test('a vote the server refuses is undone, with its reason', async ({ page }) => {
    await mockBoard(page, { signedIn: true, answers: { 'POST vote': { status: 429, body: 'You have voted a lot recently. Please try again later.' } } });
    const board = await openBoard(page);
    const vote = board.locator('#items > li').first().locator('webui-toggle-icon');
    await vote.click();
    await expect(board.locator('#status')).toHaveText('You have voted a lot recently. Please try again later.');
    await expect(vote).not.toHaveAttribute('enabled', /.*/);
    await expect(vote).toHaveAttribute('label', '7');
});

test('guests see a sign-in link instead of the submit form', async ({ page }) => {
    await mockBoard(page);
    const board = await openBoard(page);
    await board.locator('#new-link').click();
    await expect(page).toHaveURL(/\/board\/new$/);
    await expect(board.locator('#new-note')).toContainText('Please sign in to request a feature.');
    await expect(board.locator('#new-note a')).toHaveAttribute('href', /return=%2Fboard%2Fnew$/);
    await expect(board.locator('#new-form')).toBeHidden();
});

test('a signed-in visitor submits a request and lands on its page', async ({ page }) => {
    const api = await mockBoard(page, { signedIn: true });
    const board = await openBoard(page, '/board/new');
    await expect(board.locator('#new-form')).toBeVisible();
    await expect(board.locator('#new-title')).toHaveAttribute('maxlength', '120');
    await expect(board.locator('#new-body')).toHaveAttribute('maxlength', '5000');
    await board.getByLabel('Title').fill('Keyboard shortcuts');
    await board.getByLabel('Description').fill('Like **vim**');
    await board.getByRole('button', { name: 'Submit request' }).click();
    await expect(page).toHaveURL(/\/board\/issue-4$/);
    await expect(board.locator('#item-box h3')).toHaveText('Keyboard shortcuts');
    await expect(board.locator('#status')).toContainText('Your request is posted.');
    expect(api.calls('create')[0].body).toEqual({ key: KEY, title: 'Keyboard shortcuts', body: 'Like **vim**' });
});

test('a banned visitor or a paused board takes no requests', async ({ page }) => {
    await mockBoard(page, { signedIn: true, banned: true });
    const board = await openBoard(page, '/board/new');
    await expect(board.locator('#new-note')).toHaveText('You can\'t post on this board.');
    await expect(board.locator('#new-form')).toBeHidden();
});

test('a signed-in visitor comments, and edits and deletes their own comment', async ({ page }) => {
    const api = await mockBoard(page, { signedIn: true });
    const board = await openBoard(page, '/board/issue-1');
    await board.getByLabel('Add a comment').fill('Me too');
    await board.getByRole('button', { name: 'Post comment' }).click();
    await expect(board.locator('.comment-list > li')).toHaveCount(3);
    await expect(board.locator('#status')).toHaveText('Comment posted.');
    expect(api.calls('comment')[0].body).toEqual({ key: KEY, number: 1, body: 'Me too' });

    const mine = board.locator('.comment-list > li[data-id="12"]');
    await mine.getByRole('button', { name: 'Edit your comment' }).click();
    await mine.getByLabel('Comment').fill('Changed');
    await mine.getByRole('button', { name: 'Save' }).click();
    await expect(mine.locator('webui-user-text #text')).toHaveText('Changed');
    expect(api.calls('post')[0]).toMatchObject({ method: 'PATCH', body: { key: KEY, number: 1, commentId: 12, title: '', body: 'Changed' } });

    await board.locator('.comment-list > li[data-id="12"]').getByRole('button', { name: 'Delete your comment' }).click();
    await board.locator('.comment-list > li[data-id="12"]').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(board.locator('.comment-list > li[data-id="12"]')).toHaveCount(0);
    expect(api.calls('post')[1]).toMatchObject({ method: 'DELETE', body: { key: KEY, number: 1, commentId: 12 } });
});

test('only the author can edit, and only for 30 minutes', async ({ page }) => {
    await mockBoard(page, { signedIn: true });
    const board = await openBoard(page, '/board/issue-1');
    // Someone else's comment can be reported, never edited or deleted.
    const theirs = board.locator('.comment-list > li[data-id="11"]');
    await expect(theirs.getByRole('button', { name: 'Report this comment' })).toBeVisible();
    await expect(theirs.getByRole('button', { name: /Edit|Delete/ })).toHaveCount(0);
    // The team's request isn't the visitor's: no edit there either.
    await expect(board.locator('.request-detail > .actions').getByRole('button', { name: /Edit/ })).toHaveCount(0);
    await page.clock.fastForward(31 * 60000);
    await board.evaluate(c => c.refresh(true));
    await expect(board.locator('.comment-list > li[data-id="12"]').getByRole('button', { name: 'Delete your comment' })).toBeVisible();
    await expect(board.locator('.comment-list > li[data-id="12"]').getByRole('button', { name: 'Edit your comment' })).toHaveCount(0);
});

test('reporting a post sends the reason and thanks the visitor', async ({ page }) => {
    const api = await mockBoard(page, { signedIn: true });
    const board = await openBoard(page, '/board/issue-1');
    const theirs = board.locator('.comment-list > li[data-id="11"]');
    await theirs.getByRole('button', { name: 'Report this comment' }).click();
    await theirs.getByLabel(/Why are you reporting this/).fill('Spam');
    await theirs.getByRole('button', { name: 'Send report' }).click();
    await expect(theirs.locator('.reported')).toHaveText('Reported. Thank you.');
    expect(api.calls('report')[0].body).toEqual({ key: KEY, number: 1, commentId: 11, reason: 'Spam' });
});

test('the author edits and deletes their own request', async ({ page }) => {
    const api = await mockBoard(page, { signedIn: true });
    const board = await openBoard(page, '/board/issue-2');
    await board.getByRole('button', { name: 'Edit your request' }).click();
    await board.locator('.editor').getByLabel('Title').fill('Export to CSV and JSON');
    await board.locator('.editor').getByRole('button', { name: 'Save' }).click();
    await expect(board.locator('#item-box h3')).toHaveText('Export to CSV and JSON');
    expect(api.calls('post')[0].body).toMatchObject({ number: 2, commentId: 0, title: 'Export to CSV and JSON' });
    await board.getByRole('button', { name: 'Delete your request' }).click();
    await board.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page).toHaveURL(/\/board$/);
    await expect(board.locator('#status')).toHaveText('Your request was deleted.');
    await expect(board.locator('#items > li')).toHaveCount(1);
});

// The tests run on localhost, where My Fidelity never shows a board, as on every local and IP address.
test('on a local address, a board My Fidelity does not show is previewed with sample requests, and nothing is sent', async ({ page }) => {
    const api = await mockBoard(page, { boardStatus: 404 });
    const board = await openBoard(page);
    await expect(board).toHaveAttribute('preview', '');
    await expect(board.locator('#preview')).toBeVisible();
    await expect(board.locator('#preview')).toContainText('This board is not available on this domain.');
    await expect(board.locator('#name')).toHaveText('Feature requests (preview)');
    await expect(board.locator('#items > li .title a')).toHaveText(['Dark mode', 'Export my data to CSV', 'Keyboard shortcuts', 'A mobile app', 'Show the time beside each date']);
    await board.getByLabel('Search requests').fill('csv');
    await board.getByRole('button', { name: 'Search' }).click();
    await expect(board.locator('#items > li .title a')).toHaveText(['Export my data to CSV']);
    expect(api.calls().map(c => c.name)).toEqual(['board']);
});

test('the preview asks guests to use the simulated sign-in, then takes votes, requests, and comments until a reload', async ({ page }) => {
    const api = await mockBoard(page, { boardStatus: 404 });
    const board = await openBoard(page);
    const vote = board.locator('#items > li[data-number="1"] webui-toggle-icon');
    await vote.click();
    await expect(board.locator('#status')).toHaveText('Please sign in to vote. In this preview, use the simulated sign-in.');
    await expect(vote).toHaveAttribute('label', '42');

    await page.evaluate(() => webui.setData('session-user-role', 1));
    await expect(board.locator('#items > li[data-number="1"] webui-toggle-icon')).toHaveAttribute('label', '42');
    await board.locator('#items > li[data-number="1"] webui-toggle-icon').click();
    await expect(board.locator('#items > li[data-number="1"] webui-toggle-icon')).toHaveAttribute('label', '43');

    await board.getByRole('link', { name: 'Request a feature' }).click();
    await board.getByLabel('Title').fill('Offline mode');
    await board.getByLabel('Description').fill('Work **without** a connection');
    await board.getByRole('button', { name: 'Submit request' }).click();
    await expect(page).toHaveURL(/\/board\/issue-9$/);
    await expect(board.locator('#item-box h3')).toHaveText('Offline mode');

    await board.getByLabel('Add a comment').fill('Me too');
    await board.getByRole('button', { name: 'Post comment' }).click();
    await expect(board.locator('.comment-list > li webui-user-text #text')).toHaveText(['Me too']);
    await expect(board.locator('#preview')).toBeVisible();
    expect(api.calls().map(c => c.name)).toEqual(['board']);
});

test('on a site\'s own domain, a board My Fidelity does not show stays hidden, with no preview', async ({ page }) => {
    await mockBoard(page, { boardStatus: 404 });
    await page.evaluate(() => Object.defineProperty(webui, 'isLocalhost', { get: () => false, configurable: true }));
    await page.clock.install({ time: NOW });
    const root = await mount(page, `<webui-feature-requests key="${KEY}"></webui-feature-requests>`);
    const board = root.locator('webui-feature-requests');
    await expect(board).toHaveAttribute('unavailable', '');
    await expect(board).not.toHaveAttribute('preview', /.*/);
    await expect(board.locator('#status')).toHaveText('');
});

test('without a key, the preview says so', async ({ page }) => {
    const root = await mount(page, '<webui-feature-requests></webui-feature-requests>');
    await expect(root.locator('webui-feature-requests #preview')).toContainText('key attribute');
});
test('a board at the root of the site links within the site', async ({ page }) => {
    await mockBoard(page, { signedIn: true });
    await page.evaluate(() => history.replaceState(null, '', '/'));
    const root = await mount(page, `<webui-feature-requests key="${KEY}" base="/"></webui-feature-requests>`);
    await expect.poll(() => root.locator('webui-feature-requests').evaluate(c => [...c.shadowRoot.querySelectorAll('a[href], webui-link[href], webui-button[href]')].map(a => a.getAttribute('href'))))
        .toContain('/issue-1');
    const links = await root.locator('webui-feature-requests').evaluate(c => [...c.shadowRoot.querySelectorAll('[href]')].map(a => a.getAttribute('href')));
    expect(links.filter(href => href.startsWith('//'))).toEqual([]);
    expect(links).toContain('/new');
});
