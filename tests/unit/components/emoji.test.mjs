import { test, expect, mount } from '../support/webui.mjs';

test('displays the named emoji', async ({ page }) => {
    const root = await mount(page, '<webui-emoji emoji="grinning"></webui-emoji>');
    await expect(root.locator('webui-emoji')).not.toHaveText('');
});
test('downloads the emoji map once, only when first needed', async ({ page }) => {
    let requests = 0;
    page.on('request', request => { if (request.url().includes('emojis.json')) requests++; });
    const root = await mount(page, '<webui-emoji><i id="unrendered"></i></webui-emoji>');
    // Rendering replaces the content, so the marker going shows the component has rendered with no emoji.
    await expect(root.locator('#unrendered')).toHaveCount(0);
    expect(requests).toBe(0);
    await root.locator('webui-emoji').evaluate(el => el.setAttribute('emoji', 'grinning'));
    await expect(root.locator('webui-emoji')).not.toHaveText('');
    await mount(page, '<webui-emoji emoji="house"></webui-emoji><webui-emoji emoji="gear"></webui-emoji>');
    await expect(root.locator('webui-emoji').nth(1)).not.toHaveText('');
    expect(requests).toBe(1);
});
test('an unknown emoji stays empty and logs the problem', async ({ page }) => {
    const logged = page.waitForEvent('console', m => m.text().includes('Emoji map is missing'));
    const root = await mount(page, '<webui-emoji emoji="not-a-real-emoji"></webui-emoji>');
    await logged;
    await expect(root.locator('webui-emoji')).toHaveText('');
});
test('height sets both dimensions', async ({ page }) => {
    const root = await mount(page, '<webui-emoji height="20"></webui-emoji>');
    await expect.poll(() => root.locator('webui-emoji').evaluate(el => [el.style.height, el.style.width])).toEqual(['20px', '20px']);
});
test('the next emoji asks for the map again when it failed to load', async ({ page }) => {
    let requests = 0;
    await page.route('**/i/emojis.json', route => (++requests === 1 ? route.fulfill({ status: 503, body: '' }) : route.fallback()));
    const failed = page.waitForEvent('console', m => m.text().includes('Failed to load emoji map'));
    const root = await mount(page, '<webui-emoji emoji="grinning"></webui-emoji>');
    await failed;
    await mount(page, '<webui-emoji emoji="grinning"></webui-emoji>');
    await expect(root.locator('webui-emoji')).not.toHaveText('');
    expect(requests).toBe(2);
});
