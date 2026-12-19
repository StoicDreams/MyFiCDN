import { test, expect, mount } from '../support/webui.mjs';

// A native select on WebKitGTK ignores the background, and showed light text on a light box (2026-12-18). The viewer
// draws its selects without the native look, so their text can be read.
const appearances = locator => locator.evaluateAll(list => list.map(s => getComputedStyle(s).appearance));

test('the OpenAPI viewer draws its server list without the native look', async ({ page }) => {
    const doc = { openapi: '3.0.0', info: { title: 'Test', version: '1' }, servers: [{ url: 'https://one.example' }, { url: 'https://two.example' }], paths: {} };
    await page.route('**/openapi-test.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(doc) }));
    const root = await mount(page, '<webui-openapi src="http://localhost:3199/openapi-test.json"></webui-openapi>');
    const selects = root.locator('webui-openapi select');
    await expect(selects).toHaveCount(1);
    await expect.poll(() => appearances(selects)).toEqual(['none']);
});
