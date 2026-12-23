import { test, expect, mount } from '../support/webui.mjs';

/**
 * Mounts the component with a short page in place of each component's docs. Until the tabs are set up, every tab's
 * content counts as visible in jsdom, which has no layout. When that took over half a second, as on a busy machine,
 * they all loaded, and drawing every docs page with its examples took minutes.
 */
const components = async (page, attributes = '') => {
    await page.route('**/d/content/components/*.md', route => route.fulfill({ body: '<p>Docs</p>' }));
    return mount(page, `<webui-components ${attributes}></webui-components>`);
};

test('lists a tab for every entry in components.json', async ({ page }) => {
    const names = await page.evaluate(() => webui.fetchWithCache('/webui/components.json', true));
    const root = await components(page);
    const buttons = root.locator('webui-components > webui-tabs > webui-button');
    await expect(buttons).toHaveCount(names.length);
    await expect(buttons.first()).toHaveAttribute('hash', names[0]);
    await expect(root.locator('webui-components > webui-alert')).toHaveCount(0);
});
test('the list shows names only, with no toggle to icons, since every name starts with webui-', async ({ page }) => {
    const root = await components(page);
    const tabs = root.locator('webui-components > webui-tabs');
    await expect(tabs.locator(':scope > webui-button').first()).toBeAttached();
    await expect(tabs).toHaveAttribute('tab-display', 'label');
    await expect(tabs.locator('.collapse-toggle')).toHaveAttribute('hidden', '');
    await expect(tabs.locator(':scope > webui-button').first()).not.toHaveAttribute('collapsed');
});
test('shows an error when the list cannot load', async ({ page }) => {
    await page.route('**/webui/components.json', route => route.fulfill({ status: 500, body: '' }));
    const root = await components(page);
    await expect(root.locator('webui-alert')).toContainText('Failed to load components');
});
/** The tab button for a component, by its name. */
async function tabButton(root, name) {
    const buttons = root.locator('webui-components > webui-tabs > webui-button');
    await expect(buttons.first()).toBeAttached();
    const index = await buttons.evaluateAll((list, name) => list.findIndex(b => b.textContent.trim() === name), name);
    return index === -1 ? null : buttons.nth(index);
}
test('exclude leaves out the named components', async ({ page }) => {
    const names = await page.evaluate(() => webui.fetchWithCache('/webui/components.json', true));
    const root = await components(page, 'exclude="app-template, webui-app webui-app-config"');
    const buttons = root.locator('webui-components > webui-tabs > webui-button');
    await expect(buttons).toHaveCount(names.length - 3);
    await expect.poll(() => tabButton(root, 'webui-app')).toBeNull();
    await expect.poll(() => tabButton(root, 'webui-alert')).not.toBeNull();
});
test('nohash tabs leave the url alone', async ({ page }) => {
    const root = await components(page, 'nohash');
    const buttons = root.locator('webui-components > webui-tabs > webui-button');
    await expect(buttons.first()).toBeVisible();
    await expect(buttons.first()).not.toHaveAttribute('hash');
    const url = page.url();
    await (await tabButton(root, 'webui-button')).click();
    const tabs = root.locator('webui-components > webui-tabs');
    const target = await tabs.evaluate(el => Array.from(el.querySelectorAll(':scope > [slot="tabs"]')).findIndex(b => b.textContent.trim() === 'webui-button'));
    await expect.poll(() => tabs.evaluate(el => el._index)).toBe(target);
    expect(page.url()).toBe(url);
});
