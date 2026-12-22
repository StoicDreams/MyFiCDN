import { test, expect, mount } from '../support/webui.mjs';

const countFetches = page => page.evaluate(() => {
    window.__count = 0;
    const original = window.fetch;
    window.fetch = (url, init) => { if (`${url}`.includes('robots.txt')) window.__count++; return original(url, init); };
});

test('inline html is displayed as loaded', async ({ page }) => {
    const root = await mount(page, '<webui-content><p>Inline</p></webui-content>');
    await expect(root.locator('webui-content')).toHaveClass(/loaded/);
    await expect(root.locator('webui-content p')).toHaveText('Inline');
});
test('src replaces itself with the content by default', async ({ page }) => {
    const root = await mount(page, '<webui-content src="/d/about.md" load-delay="0"></webui-content>');
    await expect(root.locator('webui-page-segment').first()).toBeVisible();
    await expect(root.locator('webui-content')).toHaveCount(0);
});
test('nest keeps the element and renders inside it', async ({ page }) => {
    const root = await mount(page, '<webui-content nest src="/robots.txt" load-delay="0"></webui-content>');
    await expect(root.locator('webui-content')).toContainText('User-agent');
    await expect(root.locator('webui-content')).toHaveClass(/loaded/);
});
test('hiding and showing nested content does not refetch or re-render it', async ({ page }) => {
    await countFetches(page);
    const root = await mount(page, '<webui-content nest src="/robots.txt" load-delay="0"></webui-content>');
    const el = root.locator('webui-content');
    await expect(el).toContainText('User-agent');
    // Counts each time the component finishes checking whether it needs to load, which is what showing it starts.
    await el.evaluate(c => {
        c.firstElementChild.dataset.kept = '1';
        window.__checks = 0;
        const original = c.fetchContent;
        c.fetchContent = async function () { await original.call(c); window.__checks++; };
    });
    for (let i = 0; i < 2; i++) {
        await el.evaluate(c => c.removeAttribute('visible'));
        await el.evaluate(c => c.setAttribute('visible', '1'));
        await expect.poll(() => page.evaluate(() => window.__checks)).toBeGreaterThan(i);
    }
    await expect.poll(() => page.evaluate(() => window.__count)).toBe(1);
    await expect(el.locator('[data-kept]')).toHaveCount(1);
});
test('changing src loads the new content', async ({ page }) => {
    const root = await mount(page, '<webui-content nest src="/robots.txt" load-delay="0"></webui-content>');
    const el = root.locator('webui-content');
    await expect(el).toContainText('User-agent');
    await el.evaluate(c => c.setAttribute('src', '/d/about.md'));
    await expect(el.locator('webui-page-segment').first()).toBeVisible();
});
test('failures show a message and can retry', async ({ page }) => {
    const root = await mount(page, '<webui-content nest src="/missing.md" load-delay="0"></webui-content>');
    const el = root.locator('webui-content');
    await expect(el).toContainText('Failed to load content from /missing.md');
    await expect.poll(() => el.evaluate(c => c._contentLoaded)).toBe(false);
});
test('full html documents are refused', async ({ page }) => {
    await page.route('**/doc.md', route => route.fulfill({ body: '<!DOCTYPE html><html></html>' }));
    const root = await mount(page, '<webui-content nest src="/doc.md" load-delay="0"></webui-content>');
    await expect(root.locator('webui-content')).toContainText('did not return expected');
});
test('setHtml sets content directly', async ({ page }) => {
    const root = await mount(page, '<webui-content></webui-content>');
    const el = root.locator('webui-content');
    await el.evaluate(c => c.setHtml('<p>Direct</p>'));
    await expect(el.locator('p')).toHaveText('Direct');
    await expect.poll(() => el.evaluate(c => c.contentAttached)).toBe(true);
});
test('nodetach keeps children while hidden', async ({ page }) => {
    const root = await mount(page, '<webui-content nodetach><p>Body</p></webui-content>');
    const el = root.locator('webui-content');
    await el.evaluate(c => c.removeAttribute('visible'));
    await expect(el.locator('p')).toHaveCount(1);
});
test('content for an earlier src does not show once the src has changed', async ({ page }) => {
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let slowAsked = false;
    await page.route('**/slow.md', async route => { slowAsked = true; await held; return route.fulfill({ body: '<p>Slow</p>' }); });
    await page.route('**/fast.md', route => route.fulfill({ body: '<p>Fast</p>' }));
    const root = await mount(page, '<webui-content nest src="/slow.md"></webui-content>');
    const el = root.locator('webui-content');
    await expect.poll(() => slowAsked).toBe(true);
    await el.evaluate(c => c.setAttribute('src', '/fast.md'));
    await expect(el).toHaveText('Fast');
    release();
    await page.evaluate(() => fetch('/slow.md').then(r => r.text()));
    await expect(el).toHaveText('Fast');
});
test('content that includes itself says so, rather than loading without end', async ({ page }) => {
    let requests = 0;
    await page.route('**/loop-*.md', route => {
        requests++;
        const next = route.request().url().includes('loop-a') ? 'b' : 'a';
        return route.fulfill({ body: `<p>${next === 'b' ? 'A' : 'B'}</p><webui-content src="/loop-${next}.md" load-delay="0"></webui-content>` });
    });
    const root = await mount(page, '<webui-content src="/loop-a.md" load-delay="0"></webui-content>');
    await expect(root.locator('webui-content')).toHaveText('Source /loop-a.md is not shown here, because it includes itself.');
    expect(requests).toBe(2);
    await mount(page, '<webui-content nest src="/loop-b.md" load-delay="0"></webui-content>');
    await expect(root).toContainText('Source /loop-b.md is not shown here, because it includes itself.');
});
test('the same content can be used twice on a page', async ({ page }) => {
    await page.route('**/pair.md', route => route.fulfill({ body: '<webui-content src="/part.md" load-delay="0"></webui-content><webui-content src="/part.md" load-delay="0"></webui-content>' }));
    await page.route('**/part.md', route => route.fulfill({ body: '<p>Part</p>' }));
    const root = await mount(page, '<webui-content src="/pair.md" load-delay="0"></webui-content>');
    await expect(root.locator('p')).toHaveText(['Part', 'Part']);
});
