import { test, expect, mount } from '../support/webui.mjs';

const INDEX = {
    version: 1,
    passages: [
        { url: '/pricing', page: 'Pricing', heading: 'Refunds', text: 'Ask for a refund within 30 days of a purchase and we return the full amount.' },
        { url: '/about', page: 'About', heading: '', text: 'We build small tools that run in your browser. Refunds are covered on the pricing page.' },
        { url: '/tools/compress', page: 'Compress Images', heading: 'How it works', text: 'Compression happens on your device, so your photos never leave it.' },
        { url: '/safety', page: 'Safety', heading: '', text: 'Text with <img src=x onerror="window.__hacked=1"> in it stays text.' },
    ],
};

// Answers the search index, counting how often it is asked for.
async function serveIndex(page, answer = { status: 200, body: INDEX }) {
    const calls = { count: 0 };
    await page.route('**/search-index.json', route => {
        calls.count++;
        const reply = typeof answer === 'function' ? answer(calls.count) : answer;
        return route.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify(reply.body) });
    });
    return calls;
}
async function openSearch(page, attrs = '') {
    const root = await mount(page, `<webui-site-search ${attrs}></webui-site-search>`);
    const el = root.locator('webui-site-search');
    await el.locator('button.bubble').click();
    await expect.poll(() => el.evaluate(node => node.isOpen())).toBe(true);
    return el;
}
async function searchFor(el, text) {
    const input = el.locator('input[type="search"]');
    await input.fill(text);
    await input.press('Enter');
}
const titles = el => el.locator('.results .title');

test('says Search, and loads the index only once the panel opens', async ({ page }) => {
    const calls = await serveIndex(page);
    const root = await mount(page, '<webui-site-search></webui-site-search>');
    const el = root.locator('webui-site-search');
    await expect(el.locator('button.bubble')).toHaveAttribute('aria-label', 'Search');
    await expect(el.locator('button.bubble .label')).toHaveText('Search');
    expect(calls.count).toBe(0);
    await el.locator('button.bubble').click();
    await expect.poll(() => calls.count).toBe(1);
});

test('shows the passages that answer a query, best first, with links to their pages', async ({ page }) => {
    await serveIndex(page);
    const el = await openSearch(page);
    await searchFor(el, 'refund');
    await expect(titles(el)).toHaveText(['Pricing › Refunds', 'About']);
    await expect(el.locator('.results a').first()).toHaveAttribute('href', '/pricing');
    await expect(el.locator('.status')).toHaveText('2 results');
    await expect(el.locator('.results li').first().locator('mark')).toHaveText(['refund']);
});

test('the last word matches the start of a word while it is typed', async ({ page }) => {
    await serveIndex(page);
    const el = await openSearch(page);
    await searchFor(el, 'compre');
    await expect(titles(el)).toHaveText(['Compress Images › How it works']);
});

test('common words alone find nothing, and say so', async ({ page }) => {
    await serveIndex(page);
    const el = await openSearch(page);
    await searchFor(el, 'the');
    await expect(el.locator('.status')).toHaveText('Nothing found for “the”.');
    await expect(el.locator('.results li')).toHaveCount(0);
});

test('passage text is shown as text, never as markup', async ({ page }) => {
    await serveIndex(page);
    const el = await openSearch(page);
    await searchFor(el, 'stays text');
    await expect(titles(el)).toHaveText(['Safety']);
    await expect(el.locator('.results .snippet')).toContainText('<img src=x');
    await expect(el.locator('.results img')).toHaveCount(0);
    expect(await page.evaluate(() => window.__hacked)).toBeUndefined();
});

test('says when the index cannot be loaded, and tries again on the next search', async ({ page }) => {
    // The first load, started by opening the panel, is held until the search is waiting on it too.
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let count = 0;
    await page.route('**/search-index.json', async route => {
        count++;
        if (count === 1) {
            await held;
            return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(INDEX) });
    });
    const el = await openSearch(page);
    await expect.poll(() => count).toBe(1);
    await searchFor(el, 'refund');
    await expect(el.locator('.status')).toHaveText('Loading search…');
    release();
    await expect(el.locator('.status')).toHaveText('Search is not available right now.');
    await searchFor(el, 'refund');
    await expect(titles(el)).toHaveText(['Pricing › Refunds', 'About']);
    expect(count).toBe(2);
});

test('an index from another version is not used', async ({ page }) => {
    await serveIndex(page, { status: 200, body: { version: 99, passages: INDEX.passages } });
    const el = await openSearch(page);
    await searchFor(el, 'refund');
    await expect(el.locator('.status')).toHaveText('Search is not available right now.');
});

test('choosing a result closes the panel', async ({ page }) => {
    await serveIndex(page);
    const el = await openSearch(page);
    await searchFor(el, 'refund');
    await el.locator('.results a').first().evaluate(link => link.addEventListener('click', ev => ev.preventDefault()));
    await el.locator('.results a').first().click();
    await expect.poll(() => el.evaluate(node => node.isOpen())).toBe(false);
});

test('clearing the box clears the results', async ({ page }) => {
    await serveIndex(page);
    const el = await openSearch(page);
    await searchFor(el, 'refund');
    await expect(el.locator('.results li')).toHaveCount(2);
    await searchFor(el, '');
    await expect(el.locator('.results li')).toHaveCount(0);
    await expect(el.locator('.status')).toHaveText('');
});

test('search() resolves the ranked passages, and src picks the index', async ({ page }) => {
    await page.route('**/other-index.json', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(INDEX) }));
    const root = await mount(page, '<webui-site-search src="/other-index.json" label="Find" placeholder="Find a page"></webui-site-search>');
    const el = root.locator('webui-site-search');
    await expect(el.locator('button.bubble .label')).toHaveText('Find');
    await expect(el.locator('input')).toHaveAttribute('aria-label', 'Find a page');
    await expect.poll(() => el.evaluate(async node => (await node.search('photos device')).map(r => r.url))).toEqual(['/tools/compress']);
});

test('searches by words while the meaning model cannot load', async ({ page }) => {
    // jsdom cannot run the WebAssembly model, so this is the search a visitor gets before it has loaded, or without it.
    await serveIndex(page);
    const el = await openSearch(page);
    await searchFor(el, 'refund');
    await expect(titles(el)).toHaveText(['Pricing › Refunds', 'About']);
});
