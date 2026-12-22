import { test, expect, mount } from '../support/webui.mjs';

const IMAGE = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/%3E';

test('on a phone the image follows its text, also when reversed, so it never sits under the text before it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await mount(page, `<webui-sideimage src='${IMAGE}' alt="First"><p>First text</p></webui-sideimage>
<webui-sideimage reverse src='${IMAGE}' alt="Second"><p>Second text</p></webui-sideimage>`);
    // What a person reads going down the page.
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('webui-sideimage p, webui-sideimage img')]
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
        .map(el => el.alt || el.textContent))).toEqual(['First text', 'First', 'Second text', 'Second']);
});
