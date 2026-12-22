import { test, expect, mount } from '../support/webui.mjs';

const search = async page => {
    const root = await mount(page, '<webui-emoji-search></webui-emoji-search>');
    const el = root.locator('webui-emoji-search');
    await expect(el.locator('.grid button').first()).toBeVisible();
    return el;
};

test('lists one page of emojis', async ({ page }) => {
    const el = await search(page);
    await expect(el.locator('.grid button')).toHaveCount(20);
    await expect.poll(() => el.evaluate(c => c.pageCount)).toBeGreaterThan(1);
});
test('search filters the list', async ({ page }) => {
    const el = await search(page);
    const total = await el.evaluate(c => c.totalCount);
    await el.locator('[label="Search"] input').fill('grinning');
    await expect.poll(() => el.evaluate(c => c.totalCount)).toBeLessThan(total);
    await expect(el.locator('.grid button').first()).toHaveAttribute('title', /grinning/);
});
test('clicking an emoji copies its code', async ({ page }) => {
    const el = await search(page);
    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async v => { window.__copied = v; } }, configurable: true });
    });
    const first = el.locator('.grid button').first();
    await first.evaluate(a => a.click());
    await expect.poll(() => page.evaluate(() => window.__copied)).toMatch(/^:.+:$/);
});
test('each emoji is a button named for the code it copies', async ({ page }) => {
    const el = await search(page);
    await expect(el.getByRole('button', { name: /^Copy :.+:$/ }).first()).toBeVisible();
});
test('opens on the page shown last', async ({ page }) => {
    await page.evaluate(() => webui.setData('session-emoji-search-index', 3));
    const el = await search(page);
    await expect.poll(() => el.evaluate(c => c.page)).toBe(3);
    await expect.poll(() => page.evaluate(() => webui.getData('session-emoji-search-index'))).toBe(3);
});
test('says so when the emojis cannot be loaded', async ({ page }) => {
    await page.route('**/i/emojis.json', route => route.fulfill({ status: 503, body: '' }));
    const root = await mount(page, '<webui-emoji-search></webui-emoji-search>');
    await expect(root.locator('webui-emoji-search .grid')).toHaveText('The emojis could not be loaded. Please try again later.');
});
