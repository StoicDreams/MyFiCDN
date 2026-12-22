import { test, expect, mount } from '../support/webui.mjs';

test('a button with an href to another site goes there when clicked', async ({ page }) => {
    await page.route('https://example.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Other site</p>' }));
    const root = await mount(page, '<webui-button href="https://example.com/case">Read</webui-button>');
    await root.locator('webui-button').click();
    await expect(page).toHaveURL('https://example.com/case');
});
test('an email address href opens the email app', async ({ page }) => {
    const root = await mount(page, '<webui-button href="mailto:a@example.com">Email</webui-button>');
    await expect(root.locator('webui-button')).toHaveAttribute('role', 'link');
    // The browser hands the address to another program, so what is seen is the page asking for it.
    const client = await page.context().newCDPSession(page);
    await client.send('Page.enable');
    const asked = [];
    client.on('Page.frameRequestedNavigation', ev => asked.push(ev.url));
    client.on('Page.frameScheduledNavigation', ev => asked.push(ev.url));
    await root.locator('webui-button').click();
    await expect.poll(() => asked).toContain('mailto:a@example.com');
});
