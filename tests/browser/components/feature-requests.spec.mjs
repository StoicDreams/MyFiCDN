import { test, expect, mount } from '../support/webui.mjs';

// A native select on WebKitGTK ignores the background, and showed light text on a light box (2026-12-18: the board's
// Sort by and Show). The board draws its selects without the native look, so their text can be read.
const appearances = locator => locator.evaluateAll(list => list.map(s => getComputedStyle(s).appearance));

test('the feature request board draws its Sort by and Show without the native look', async ({ page }) => {
    await page.route('https://api.myfi.ws/featurerequests/**', route => {
        const request = route.request();
        const headers = { 'access-control-allow-origin': request.headers().origin || '*', 'access-control-allow-credentials': 'true' };
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...headers, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
        const name = new URL(request.url()).pathname.replace('/featurerequests/', '');
        const answer = name === 'board' ? { name: 'Ideas', description: '', open: true, signedIn: false, banned: false }
            : { page: 1, pageCount: 1, perPage: 20, total: 0, items: [] };
        return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(answer) });
    });
    const root = await mount(page, '<webui-feature-requests key="00000000-0000-4000-8000-0000000000fe"></webui-feature-requests>');
    await expect(root.locator('webui-feature-requests').getByLabel('Sort by')).toBeVisible();
    const selects = root.locator('webui-feature-requests select');
    // Sort by, Show, and any others the board has, such as on its submit form.
    await expect.poll(() => appearances(selects)).toEqual(expect.arrayContaining(['none']));
    expect(new Set(await appearances(selects))).toEqual(new Set(['none']));
});
