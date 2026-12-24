import { test, expect, mount } from '../support/webui.mjs';

const share = async (page, attributes = '') => {
    const root = await mount(page, `<webui-share url="/games/flip" heading="Flip" text="Try A & B" ${attributes}></webui-share>`);
    return root.locator('webui-share');
};
/** Stands in for a phone's share sheet, and keeps what it was given in `window.shared`. */
const sheet = (page, { fails = '' } = {}) => page.evaluate(fails => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = query => query === '(pointer: coarse)' ? { matches: true } : real(query);
    Object.defineProperty(navigator, 'canShare', { value: ({ files }) => !!files?.length, configurable: true });
    Object.defineProperty(navigator, 'share', { value: async sent => {
        window.shared = { ...sent, files: sent.files?.map(file => file.name) };
        if (fails) throw new DOMException('no', fails);
    }, configurable: true });
}, fails);

test('without a share sheet, a menu links to each place with the address and words', async ({ page }) => {
    const el = await share(page);
    await el.getByRole('button', { name: 'Share' }).click();
    const facebook = el.getByRole('link', { name: 'Facebook' });
    await expect(facebook).toBeVisible();
    await expect(facebook).toBeFocused();
    const address = await page.evaluate(() => encodeURIComponent(new URL('/games/flip', location.origin).href));
    await expect(facebook).toHaveAttribute('href', `https://www.facebook.com/sharer/sharer.php?u=${address}`);
    await expect(el.getByRole('link', { name: 'X' })).toHaveAttribute('href', `https://x.com/intent/post?url=${address}&text=Try%20A%20%26%20B`);
    for (const link of await el.getByRole('link').all()) await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(el.getByRole('button', { name: 'Save Picture' })).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(facebook).toBeHidden();
    await expect(el.locator('.open')).toHaveAttribute('aria-expanded', 'false');
});

test('opening the menu copies the link and says so, or shows the address where there is no clipboard', async ({ page }) => {
    for (const [works, says] of [[true, 'Link copied'], [false, /\/games\/flip$/]]) {
        const el = await share(page);
        await page.evaluate(works => {
            window.copied = '';
            Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { if (!works) throw new Error('no'); window.copied = text; } }, configurable: true });
        }, works);
        await el.getByRole('button', { name: 'Share' }).click();
        await expect(el.getByRole('status')).toHaveText(says);
        expect(await page.evaluate(() => window.copied)).toMatch(works ? /\/games\/flip$/ : /^$/);
    }
});

test('Copy Link says so, or shows the address where there is no clipboard', async ({ page }) => {
    const el = await share(page);
    await el.getByRole('button', { name: 'Share' }).click();
    for (const [works, says] of [[true, 'Link copied'], [false, /\/games\/flip$/]]) {
        await page.evaluate(works => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { if (!works) throw new Error('no'); window.copied = text; } }, configurable: true }), works);
        await el.getByRole('button', { name: 'Copy Link' }).click();
        await expect(el.getByRole('status')).toHaveText(says);
    }
    expect(await page.evaluate(() => window.copied)).toMatch(/\/games\/flip$/);
});

test('Save Picture downloads the picture made for it', async ({ page }) => {
    const el = await share(page);
    await el.evaluate(e => { e.getPicture = async () => new File(['x'], 'flip.png', { type: 'image/png' }); });
    await el.getByRole('button', { name: 'Share' }).click();
    const saved = page.waitForEvent('download');
    await el.getByRole('button', { name: 'Save Picture' }).click();
    expect((await saved).suggestedFilename()).toBe('flip.png');
    await expect(el.getByRole('status')).toContainText('Instagram');
});

test('a phone shares through its own sheet, with the picture and the address', async ({ page }) => {
    const el = await share(page);
    await sheet(page);
    await el.evaluate(e => { e.getPicture = async () => new File(['x'], 'flip.png', { type: 'image/png' }); });
    await el.getByRole('button', { name: 'Share' }).click();
    await expect.poll(() => page.evaluate(() => window.shared?.files)).toEqual(['flip.png']);
    expect(await page.evaluate(() => window.shared.text)).toMatch(/^Try A & B http.*\/games\/flip$/);
    await expect(el.locator('.menu')).toBeHidden();
});

test('a sheet that fails opens the menu instead', async ({ page }) => {
    const el = await share(page);
    await sheet(page, { fails: 'NotAllowedError' });
    await el.getByRole('button', { name: 'Share' }).click();
    await expect(el.getByRole('link', { name: 'Reddit' })).toBeVisible();
    expect(await page.evaluate(() => window.shared.url)).toMatch(/\/games\/flip$/);
});

test('a picture that fails still shares the page, and closing the sheet does nothing more', async ({ page }) => {
    const el = await share(page);
    await sheet(page, { fails: 'AbortError' });
    await el.evaluate(e => { e.getPicture = async () => { throw new Error('no picture'); }; });
    await el.getByRole('button', { name: 'Share' }).click();
    await expect.poll(() => page.evaluate(() => window.shared?.url)).toMatch(/\/games\/flip$/);
    await expect(el.locator('.menu')).toBeHidden();
});
