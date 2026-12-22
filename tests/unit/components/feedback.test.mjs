import { test, expect, mount } from '../support/webui.mjs';

const feedback = async (page, attributes) => {
    const root = await mount(page, `<webui-dialogs></webui-dialogs><webui-feedback ${attributes}></webui-feedback>`);
    return { root, dialog: root.locator('webui-dialogs dialog'), content: root.locator('webui-dialogs form'), el: root.locator('webui-feedback') };
};

test('without data-post it explains what is missing', async ({ page }) => {
    const { el, dialog, content } = await feedback(page, '');
    await el.evaluate(c => c.click());
    await expect(content).toContainText('data-post');
});
test('an empty message is rejected', async ({ page }) => {
    const { el, dialog, content } = await feedback(page, 'data-post="http://localhost:3199/fb"');
    await el.evaluate(c => c.click());
    await dialog.locator('#dlg-confirm').click();
    await expect(content.locator('#alert')).toContainText('Please provide a message');
    await expect(dialog).toBeVisible();
});
test('a message posts as text, closes, and alerts', async ({ page }) => {
    let sent;
    await page.route('**/fb', route => { sent = [route.request().postData(), route.request().headers()['content-type']]; return route.fulfill({ body: 'Thanks' }); });
    const { el, dialog, content } = await feedback(page, 'data-post="http://localhost:3199/fb"');
    await page.evaluate(() => { window.__alerts = []; webui.alert = message => window.__alerts.push(message); });
    await el.evaluate(c => c.click());
    await content.locator('webui-input-message textarea').fill('Hello');
    await dialog.locator('#dlg-confirm').click();
    await expect(dialog).toBeHidden();
    expect(sent).toEqual(['Hello', 'text/plain']);
    await expect.poll(() => page.evaluate(() => window.__alerts)).toEqual(['Thanks']);
});
test('data-json-name posts json', async ({ page }) => {
    let sent;
    await page.route('**/fb', route => { sent = [route.request().postData(), route.request().headers()['content-type']]; return route.fulfill({ body: '' }); });
    const { el, dialog, content } = await feedback(page, 'data-post="http://localhost:3199/fb" data-json-name="msg"');
    await el.evaluate(c => c.click());
    await content.locator('webui-input-message textarea').fill('Hi');
    await dialog.locator('#dlg-confirm').click();
    await expect(dialog).toBeHidden();
    expect(sent).toEqual(['{"msg":"Hi"}', 'application/json']);
});
test('data-form-name posts multipart with a boundary', async ({ page }) => {
    let type;
    await page.route('**/fb', route => { type = route.request().headers()['content-type']; return route.fulfill({ body: '' }); });
    const { el, dialog, content } = await feedback(page, 'data-post="http://localhost:3199/fb" data-form-name="msg"');
    await el.evaluate(c => c.click());
    await content.locator('webui-input-message textarea').fill('Hi');
    await dialog.locator('#dlg-confirm').click();
    await expect(dialog).toBeHidden();
    expect(type).toMatch(/^multipart\/form-data; boundary=/);
});
test('a server error stays open and shows it', async ({ page }) => {
    await page.route('**/fb', route => route.fulfill({ status: 500, body: 'Broken' }));
    const { el, dialog, content } = await feedback(page, 'data-post="http://localhost:3199/fb"');
    await el.evaluate(c => c.click());
    await content.locator('webui-input-message textarea').fill('Hello');
    await dialog.locator('#dlg-confirm').click();
    await expect(content.locator('#alert')).toContainText('Broken');
});
test('data-click links open it', async ({ page }) => {
    const { root, el, dialog } = await feedback(page, '');
    await expect(el).toHaveAttribute('data-subscribe', 'feedback:click');
    await root.evaluate(r => {
        const link = document.createElement('a');
        link.dataset.click = 'feedback';
        r.appendChild(link);
    });
    await root.locator('a').evaluate(a => a.click());
    await expect(dialog).toBeVisible();
});
test('works as a button from the keyboard', async ({ page }) => {
    const root = await mount(page, '<webui-dialogs></webui-dialogs><webui-feedback title="Open it"></webui-feedback>');
    const el = root.locator('webui-feedback');
    await expect(el).toHaveAttribute('role', 'button');
    await expect(el).toHaveAttribute('tabindex', '0');
    await expect(el).toHaveAttribute('aria-label', /.+/);
    await el.evaluate(c => { window.__clicks = 0; c.addEventListener('click', () => window.__clicks++, true); });
    await el.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.__clicks)).toBe(1);
    // Enter opens a dialog, which takes focus, so Space is sent to the control directly.
    await el.evaluate(c => c.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })));
    await expect.poll(() => page.evaluate(() => window.__clicks)).toBe(2);
});
test('removing its theme removes the theme from its icon', async ({ page }) => {
    const { el } = await feedback(page, 'theme="primary" data-post="/feedback"');
    const icon = el.locator('webui-icon');
    await expect(icon).toHaveAttribute('theme', 'primary');
    await el.evaluate(c => c.removeAttribute('theme'));
    await expect(icon).not.toHaveAttribute('theme');
});
test('an empty message is rejected with data-json-name too, and answers are shown as text', async ({ page }) => {
    let posts = 0;
    await page.route('**/fb', route => { posts++; return route.fulfill({ status: 400, body: '<b>Nope</b>' }); });
    const { el, dialog, content } = await feedback(page, 'data-post="http://localhost:3199/fb" data-json-name="msg"');
    await el.evaluate(c => c.click());
    await dialog.locator('#dlg-confirm').click();
    await expect(content.locator('#alert')).toContainText('Please provide a message');
    await content.locator('webui-input-message textarea').fill('Hi');
    await dialog.locator('#dlg-confirm').click();
    await expect(content.locator('#alert')).toContainText('<b>Nope</b>');
    await expect(content.locator('#alert b')).toHaveCount(0);
    expect(posts).toBe(1);
});
