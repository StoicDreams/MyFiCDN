import { test, expect, mount } from '../support/webui.mjs';

const settings = async page => (await mount(page, '<webui-site-settings><p>From the site</p></webui-site-settings>')).locator('webui-site-settings');
const rootSize = page => page.evaluate(() => document.documentElement.style.getPropertyValue('--typography-size'));

test('a text size applies at once, is marked, and is remembered', async ({ page }) => {
    const el = await settings(page);
    const normal = el.locator('button', { hasText: /^Normal$/ });
    const larger = el.locator('button', { hasText: /^Larger$/ });
    await expect(normal).toHaveAttribute('aria-pressed', 'true');
    await larger.click();
    await expect(larger).toHaveAttribute('aria-pressed', 'true');
    await expect(normal).toHaveAttribute('aria-pressed', 'false');
    expect(await rootSize(page)).toBe('20.8px');
    expect(await page.evaluate(() => webui.getData('session-text-size'))).toBe(130);
    await normal.click();
    await expect(normal).toHaveAttribute('aria-pressed', 'true');
    expect(await rootSize(page)).toBe('');
});
test('less movement turns on and off, and is remembered', async ({ page }) => {
    const el = await settings(page);
    const toggle = el.locator('webui-toggle-icon');
    await toggle.click();
    await expect.poll(() => page.evaluate(() => [webui.reducedMotion, webui.getData('session-reduce-motion')])).toEqual([true, true]);
    await toggle.click();
    await expect.poll(() => page.evaluate(() => [webui.reducedMotion, webui.getData('session-reduce-motion')])).toEqual([false, false]);
});
test('shows what was chosen before, and what the site adds', async ({ page }) => {
    await page.evaluate(() => { webui.setTextSize(150); webui.setReduceMotion(true); });
    const el = await settings(page);
    await expect(el.locator('button', { hasText: 'Largest' })).toHaveAttribute('aria-pressed', 'true');
    await expect(el.locator('webui-toggle-icon')).toHaveAttribute('enabled', 'true');
    await expect(el.locator('p', { hasText: 'From the site' })).toBeVisible();
    await page.evaluate(() => { webui.setTextSize(100); webui.setReduceMotion(false); });
});
test('a text size out of range is kept between 100 and 200', async ({ page }) => {
    const sizes = await page.evaluate(() => [50, 900, 'x'].map(size => { webui.setTextSize(size); return webui.getData('session-text-size'); }));
    expect(sizes).toEqual([100, 200, 100]);
});
