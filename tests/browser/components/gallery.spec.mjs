import { test, expect, mount } from '../support/webui.mjs';

const picture = '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800"><rect width="1280" height="800" fill="#468"/></svg>';
const items = Array.from({ length: 30 }, (_, i) => ({ name: `Shot ${i + 1}`, src: `/shot-${i + 1}.svg` }));

async function tallGallery(page) {
    await page.setViewportSize({ width: 800, height: 600 });
    await page.route('**/shot-*.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: picture }));
    await page.route('**/gallery-many.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(items) }));
    // --main-height is the app's content height, which webui-app sets on a real page.
    const root = await mount(page, '<div style="--main-height:600px"><webui-gallery src="/gallery-many.json" card-width="100"></webui-gallery><p>After the gallery</p><div style="height:2000px"></div></div>');
    await expect(root.locator('webui-card')).toHaveCount(items.length);
    return root;
}

test('the shown image stays in view while the cards below it are scrolled to', async ({ page }) => {
    const root = await tallGallery(page);
    const image = root.locator('.gallery-viewer img');
    await expect(image).toBeInViewport();
    const last = root.locator('webui-card').last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await expect(image).toBeInViewport();
    // A real click, which Playwright refuses when the viewer covers the card.
    await last.click();
    await expect(root.locator('.gallery-viewer p')).toHaveText('Shot 30');
    await expect(image).toHaveAttribute('src', '/shot-30.svg');
    await expect(image).toBeInViewport();
});

test('the viewer leaves with the gallery once the page scrolls past it', async ({ page }) => {
    const root = await tallGallery(page);
    const after = root.locator('p', { hasText: 'After the gallery' });
    await after.scrollIntoViewIfNeeded();
    await expect(after).toBeInViewport();
    // Scrolls until the text after the gallery reaches the top, so the whole gallery is above the window.
    await after.evaluate(p => p.scrollIntoView({ block: 'start' }));
    await expect(root.locator('.gallery-viewer img')).not.toBeInViewport();
});
