import { test, expect, mount } from '../support/webui.mjs';

// webui-dropdown in jsdom: what needs layout or the mouse is in tests/browser/components/dropdown.spec.mjs.
test('removing start-icon, mid-icon, or end-icon clears it, rather than naming an icon "null"', async ({ page }) => {
    const root = await mount(page, '<webui-dropdown label="Pick" start-icon="gear" mid-icon="star" end-icon="xmark"></webui-dropdown>');
    const el = root.locator('webui-dropdown');
    await expect(el.locator('webui-icon.start')).toHaveAttribute('icon', 'gear');
    await el.evaluate(c => ['start-icon', 'mid-icon', 'end-icon'].forEach(a => c.removeAttribute(a)));
    for (const part of ['start', 'mid', 'end']) await expect(el.locator(`webui-icon.${part}`)).not.toHaveAttribute('icon');
});
test('removing api stops loading from it, and removing newid and newlabel drops the new option', async ({ page }) => {
    const calls = [];
    await page.route('**/dd-api**', route => { calls.push(route.request().url()); return route.fulfill({ contentType: 'application/json', body: '[{"value":"One"},{"value":"Two"}]' }); });
    const root = await mount(page, '<webui-dropdown label="Pick" api="get|http://localhost:3199/dd-api" newid="new" newlabel="Add new"></webui-dropdown>');
    const el = root.locator('webui-dropdown');
    await expect(el.locator('option')).toHaveText(['Add new', 'One', 'Two']);
    await el.evaluate(c => { c.removeAttribute('api'); c.removeAttribute('newid'); c.removeAttribute('newlabel'); c.setOptions(['Three']); });
    await expect(el.locator('option')).toHaveText(['Three']);
    expect(calls).toHaveLength(1);
    await expect.poll(() => el.evaluate(c => [c.apiUrl, c.apiMethod])).toEqual([undefined, 'GET']);
});
test('a dropdown moved out of the page, as webui-content holds hidden content, still writes its keys when its options load', async ({ page }) => {
    // Its change event can't reach the page's listeners from outside the document, so the data is written directly.
    await page.evaluate(() => webui.setData('session-dd-held', '2'));
    const root = await mount(page, '<div id="holder"><webui-dropdown data-subscribe="session-dd-held" data-trigger="session-dd-held|dd-held-filter.newsletterId"></webui-dropdown></div>');
    await expect.poll(() => root.locator('webui-dropdown').evaluate(d => d._connectedInit === true)).toBe(true);
    await page.evaluate(() => {
        const dropdown = document.querySelector('#holder webui-dropdown');
        window.__held = document.createDocumentFragment();
        window.__held.appendChild(dropdown);
        dropdown.setOptions('One|1,Two|2');
    });
    await expect.poll(() => page.evaluate(() => webui.getData('dd-held-filter.newsletterId'))).toBe('2');
    expect(await page.evaluate(() => webui.getData('session-dd-held'))).toBe('2');
});
test('an api with a query of its own keeps it when data is added', async ({ page }) => {
    const urls = [];
    await page.route('**/dd-query**', route => { urls.push(new URL(route.request().url()).search); return route.fulfill({ contentType: 'application/json', body: '[]' }); });
    await page.evaluate(() => webui.setData('dd-owner', { ownerId: '5' }));
    await mount(page, '<webui-dropdown api="get|http://localhost:3199/dd-query?kind=a" data-api="dd-owner"></webui-dropdown>');
    await expect.poll(() => urls).toEqual(['?kind=a&ownerId=5']);
});
test('two dropdowns on one key with no option in common settle, each on its own first option', async ({ page }) => {
    const root = await mount(page, '<webui-dropdown id="a" data-bind="dd-shared"></webui-dropdown><webui-dropdown id="b" data-bind="dd-shared"></webui-dropdown>');
    await page.waitForFunction(() => !!customElements.get('webui-dropdown'));
    await page.evaluate(() => {
        document.getElementById('a').setOptions(['One', 'Two']);
        document.getElementById('b').setOptions(['Red', 'Blue']);
    });
    await page.evaluate(() => webui.setData('dd-shared', 'Other'));
    await expect.poll(() => root.locator('#a').evaluate(d => d.value)).toBe('One');
    await expect.poll(() => root.locator('#b').evaluate(d => d.value)).toBe('Red');
    await expect.poll(() => page.evaluate(() => ['One', 'Red'].includes(webui.getData('dd-shared')))).toBe(true);
});
test('invalid says what is wrong under the field, and clears it', async ({ page }) => {
    const el = (await mount(page, '<webui-dropdown label="Schedule" options="Days|d, Nights|n"></webui-dropdown>')).locator('webui-dropdown');
    const field = el.locator('select'), problem = el.locator('#problem');
    await expect(field).not.toHaveAttribute('aria-invalid');
    await el.evaluate(t => t.setAttribute('invalid', 'Enter a <b>schedule</b>.'));
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAttribute('aria-describedby', 'problem');
    await expect(problem).toHaveText('Enter a <b>schedule</b>.');
    await el.evaluate(t => t.setAttribute('invalid', ''));
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).not.toHaveAttribute('aria-describedby');
    await el.evaluate(t => t.removeAttribute('invalid'));
    await expect(field).not.toHaveAttribute('aria-invalid');
    await expect(problem).toHaveText('');
});
