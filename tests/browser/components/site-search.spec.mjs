import { test, expect, mount } from '../support/webui.mjs';

// Meaning search needs WebAssembly and the real model from cdn/webui/search, which only a real browser runs.
const INDEX = {
    version: 1,
    passages: [
        { url: '/uuid-generator', page: 'UUID Generator', heading: 'What is the difference between a UUID and a GUID?', text: 'They are the same thing. GUID is the name Microsoft uses for a UUID. Both are 128-bit identifiers written as 32 hexadecimal digits.' },
        { url: '/password-generator', page: 'Password Generator', heading: '', text: 'Create strong random passwords with letters, numbers, and symbols.' },
        { url: '/word-counter', page: 'Word Counter', heading: '', text: 'Count the words and characters in your writing.' },
    ],
};
async function openSearch(page) {
    await page.route('**/search-index.json', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(INDEX) }));
    const root = await mount(page, '<webui-site-search></webui-site-search>');
    const el = root.locator('webui-site-search');
    await el.locator('button.bubble').click();
    await expect.poll(() => el.evaluate(node => node.isOpen())).toBe(true);
    return el;
}
const titles = el => el.locator('.results .title');

test('finds a passage by its meaning when none of its words were typed', async ({ page }) => {
    const el = await openSearch(page);
    // None of these words, nor a word starting with the last one, is in the passage.
    await expect.poll(() => el.evaluate(async node => (await node.search('unique id please')).map(r => r.url)))
        .toEqual(['/uuid-generator']);
    await el.locator('input').fill('unique id please');
    await expect(titles(el)).toHaveText(['UUID Generator › What is the difference between a UUID and a GUID?']);
});

test('a question about nothing on the site finds nothing', async ({ page }) => {
    const el = await openSearch(page);
    await expect.poll(() => el.evaluate(async node => (await node.search('quantum physics lecture')).length)).toBe(0);
});

test('searches by words when the meaning model cannot load', async ({ page }) => {
    await page.route('**/webui/search/*.wuie', route => route.fulfill({ status: 404, body: '' }));
    const el = await openSearch(page);
    await expect.poll(() => el.evaluate(async node => (await node.search('passwords')).map(r => r.url))).toEqual(['/password-generator']);
    expect(await el.evaluate(async node => (await node.search('unique id please')).length)).toBe(0);
});
