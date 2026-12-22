import { test, expect, mount } from '../support/webui.mjs';

test('a button with a long page name fits on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const root = await mount(page, '<webui-next-page name="How to Record the Solutions Your Team Rejected" href="/next"></webui-next-page>');
    const button = root.locator('webui-button');
    await expect(button).toContainText('Your Team Rejected');
    await expect(button).toBeInViewport({ ratio: 1 });
});
