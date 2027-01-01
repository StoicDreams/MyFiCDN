import { test, expect, mount } from '../support/webui.mjs';

// Needs real layout: a compact field's label used to stay on one line, which pushed the field past its box and over the
// one beside it. A box that scrolls has nothing to scroll to when its field fits.
test('a compact field with a long label fits in its box', async ({ page }) => {
    const root = await mount(page, '<div id="box" style="width:180px;overflow:auto"><webui-input-text compact label="Employer\'s retirement contribution as a share of your pay"></webui-input-text></div>');
    await expect(root.locator('input')).toBeVisible();
    await expect.poll(() => root.locator('#box').evaluate(box => {
        box.scrollLeft = 1000;
        return box.scrollLeft;
    })).toBe(0);
});
