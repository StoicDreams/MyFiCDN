import { test, expect, mount } from '../support/webui.mjs';

// webui-select in jsdom: what needs layout or the mouse is in tests/browser/components/select.spec.mjs.
test('removing start-icon, mid-icon, or end-icon clears it, rather than naming an icon "null"', async ({ page }) => {
    const root = await mount(page, '<webui-select label="Pick" start-icon="gear" mid-icon="star" end-icon="xmark"></webui-select>');
    const el = root.locator('webui-select');
    await expect(el.locator('webui-icon.start')).toHaveAttribute('icon', 'gear');
    await el.evaluate(c => ['start-icon', 'mid-icon', 'end-icon'].forEach(a => c.removeAttribute(a)));
    for (const part of ['start', 'mid', 'end']) await expect(el.locator(`webui-icon.${part}`)).not.toHaveAttribute('icon');
});
test('a select moved out of the page, as webui-content holds hidden content, still takes its saved value when its options load', async ({ page }) => {
    // It used to keep the value pending until it was connected again, which only happens once.
    await page.evaluate(() => webui.setData('session-sel-held', '2'));
    const root = await mount(page, '<div id="holder"><webui-select data-subscribe="session-sel-held" data-trigger="session-sel-held|sel-held-filter.id"></webui-select></div>');
    await expect.poll(() => root.locator('webui-select').evaluate(s => s._connectedInit === true)).toBe(true);
    await page.evaluate(() => {
        const select = document.querySelector('#holder webui-select');
        window.__held = document.createDocumentFragment();
        window.__held.appendChild(select);
        select.setOptions([{ id: '1', display: 'One' }, { id: '2', display: 'Two' }]);
    });
    await expect.poll(() => page.evaluate(() => window.__held.querySelector('webui-select').value)).toBe('2');
});
