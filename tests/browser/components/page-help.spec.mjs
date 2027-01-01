import { test, expect, mount } from '../support/webui.mjs';

const HELP = '<webui-page-help heading="Page Help"><p class="content">How to use this page.</p><button class="inside">Inside</button></webui-page-help>';
const ready = async (page, html = HELP) => {
    const root = await mount(page, html);
    const help = root.locator('webui-page-help');
    await help.evaluate(el => customElements.upgrade(el));
    return help;
};
// Where an element is, only to aim the mouse at it, as a person would. Tests check what is saved, shown, and usable,
// never positions: where the help sits is checked by eye.
const box = locator => locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
});
const panel = help => help.locator('.panel');
const saved = (page, key) => page.evaluate(key => JSON.parse(webui.storage.getItem(key) || 'null'), key);
const BUBBLE_KEY = 'webui-page-help-position';
const PANEL_KEY = 'webui-page-help-position-panel';
/** The panel or bubble shows inside the window. Positions are rounded, so a fraction of a pixel can pass the edge. */
const inWindow = locator => expect(locator).toBeInViewport({ ratio: 0.95 });
const isOpen = help => help.evaluate(el => el.isOpen());
// Makes the help content render as the opening animation starts, and records that the animation was playing,
// so a test never has to guess how long after the click the animation is still running.
const renderAsItAnimates = help => help.evaluate(el => {
    const panel = el.shadowRoot.querySelector('.panel');
    const animate = panel.animate;
    window.__renderedWhile = null;
    panel.animate = function (...args) {
        const animation = animate.apply(panel, args);
        if (window.__renderedWhile === null) {
            const late = el.querySelector('.late');
            late.style.height = '2000px';
            late.style.width = '900px';
            window.__renderedWhile = animation.playState;
        }
        return animation;
    };
});
// The element with focus, looking through shadow roots.
const focused = page => page.evaluate(() => {
    let active = document.activeElement;
    while (active && active.shadowRoot && active.shadowRoot.activeElement) active = active.shadowRoot.activeElement;
    return active ? `${active.tagName.toLowerCase()}.${active.className}` : null;
});
// Drags from the middle of an element, or from a point given relative to its top left.
const drag = async (page, help, dx, dy, target = help.locator('button.bubble'), at) => {
    const b = await box(target);
    const x = b.left + (at ? at.x : b.width / 2), y = b.top + (at ? at.y : b.height / 2);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 });
    await page.mouse.move(x + dx, y + dy, { steps: 3 });
    await page.mouse.up();
};

test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1000, height: 700 });
});

test('a bubble shows in the window, and nothing shows without content', async ({ page }) => {
    const help = await ready(page);
    const bubble = help.locator('button.bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveText('Help');
    await inWindow(bubble);
    await expect(help.locator('p.content')).toBeHidden();
    const empty = await ready(page, '<webui-page-help> </webui-page-help>');
    await expect(empty.locator('button.bubble')).toBeHidden();
});
test('a footer along the bottom of the window stays usable beside the bubble', async ({ page }) => {
    const help = await ready(page, `<footer style="position:fixed;left:0;right:0;bottom:0;height:60px;background:#333"><button id="footer-end" style="position:absolute;right:4px;bottom:4px">End</button></footer>${HELP}`);
    // Real clicks, which Playwright refuses when another element, such as the bubble, would take them.
    await page.locator('#footer-end').click();
    await help.locator('button.bubble').click();
    await expect.poll(() => isOpen(help)).toBe(true);
});
test("what fills the app's bottom slot stays usable beside the bubble", async ({ page }) => {
    const bar = '<webui-app><div slot="bottom" style="height:48px;display:flex;justify-content:flex-end;align-items:center"><button id="bar-end">End</button></div></webui-app>';
    const help = await ready(page, `${bar}${HELP}`);
    // Real clicks, which Playwright refuses when another element, such as the bubble, would take them.
    await page.locator('#bar-end').click();
    await help.locator('button.bubble').click();
    await expect.poll(() => isOpen(help)).toBe(true);
});
test('a docked drawer\'s buttons stay usable beside the bubble', async ({ page }) => {
    const drawer = '<webui-drawer slot="right" class="shared" data-dockable docked="true" style="position:fixed;right:0;top:0;height:100%;width:300px">Panel</webui-drawer>';
    const help = await ready(page, `${drawer}${HELP}`);
    // A real click on the drawer's close button, at the bottom right where the bubble starts.
    await page.locator('webui-drawer .drawer-close').click();
    await expect(page.locator('webui-drawer')).not.toHaveAttribute('docked');
    await help.locator('button.bubble').click();
    await expect.poll(() => isOpen(help)).toBe(true);
});
test('an open drawer over the page hides the bubble under it, and one that is docked, closed, or elsewhere leaves it', async ({ page }) => {
    const drawer = (slot, side) => `<webui-drawer slot="${slot}" style="position:fixed;${side}:0;top:0;height:100%;width:300px">Panel</webui-drawer>`;
    const help = await ready(page, `${drawer('right', 'right')}${drawer('left', 'left')}${HELP}`);
    const bubble = help.locator('.bubble');
    const change = (slot, change) => page.locator(`webui-drawer[slot="${slot}"]`).evaluate((el, change) => {
        if ('open' in change) el.classList.toggle('open', change.open);
        if ('docked' in change) el.toggleAttribute('docked', change.docked);
    }, change);
    await change('left', { open: true });
    await expect(bubble).toBeVisible();
    await change('right', { open: true });
    await expect(bubble).toBeHidden();
    await change('right', { docked: true });
    await expect(bubble).toBeVisible();
    await change('right', { docked: false });
    await expect(bubble).toBeHidden();
    await change('right', { open: false });
    await expect(bubble).toBeVisible();
});

test('label, heading, and icon can be set', async ({ page }) => {
    const help = await ready(page, '<webui-page-help label="Guide" icon="messages-question"><p>x</p></webui-page-help>');
    await expect(help.locator('button.bubble')).toHaveText('Guide');
    await expect(help.locator('button.bubble webui-icon')).toHaveAttribute('icon', 'messages-question');
    await help.locator('button.bubble').click();
    await expect(help.locator('.panel h2')).toHaveText('Guide');
    await help.evaluate(el => el.setAttribute('heading', 'All About Guides'));
    await expect(help.locator('.panel h2')).toHaveText('All About Guides');
});
test('clicking the bubble opens the content in a panel', async ({ page }) => {
    const help = await ready(page);
    await help.locator('button.bubble').click();
    await expect(panel(help)).toBeVisible();
    await expect(help.locator('.panel h2')).toHaveText('Page Help');
    await expect(help.locator('p.content')).toBeVisible();
    await expect(help.locator('button.bubble')).toHaveCSS('opacity', '0');
    // Content stays usable, since it is shown in place rather than copied.
    await page.evaluate(() => { window.__clicked = 0; document.querySelector('button.inside').addEventListener('click', () => window.__clicked++); });
    await help.locator('button.inside').click();
    await expect.poll(() => page.evaluate(() => window.__clicked)).toBe(1);
});
test('the page stays usable while the panel is open', async ({ page }) => {
    const help = await ready(page, `<button id="page-button" style="position:fixed;left:20px;top:20px">Page</button><input id="page-input" style="position:fixed;left:20px;top:60px" />${HELP}`);
    await page.evaluate(() => { window.__pageClicks = 0; document.getElementById('page-button').addEventListener('click', () => window.__pageClicks++); });
    await help.locator('button.bubble').click();
    await page.locator('#page-button').click();
    await expect.poll(() => page.evaluate(() => window.__pageClicks)).toBe(1);
    await page.locator('#page-input').fill('typing while reading');
    await expect(page.locator('#page-input')).toHaveValue('typing while reading');
    // Neither clicking the page nor Escape from the page closes it.
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(help)).toBe(true);
    await expect(panel(help)).toBeVisible();
});
test('the close button and Escape in the panel close it, and focus returns to the bubble', async ({ page }) => {
    const help = await ready(page);
    await help.locator('button.bubble').click();
    await help.locator('.panel button.close').click();
    await expect.poll(() => isOpen(help)).toBe(false);
    await expect(panel(help)).toBeHidden();
    await expect.poll(() => focused(page)).toBe('button.bubble');
    await page.keyboard.press('Enter');
    await expect.poll(() => isOpen(help)).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(help)).toBe(false);
});
test('closing from code leaves focus on the page', async ({ page }) => {
    const help = await ready(page, `<input id="page-input" style="position:fixed;left:20px;top:60px" />${HELP}`);
    await help.evaluate(el => el.open());
    await page.locator('#page-input').focus();
    await help.evaluate(el => el.close());
    await expect.poll(() => isOpen(help)).toBe(false);
    await expect.poll(() => focused(page)).toBe('input.');
});
test('the panel first opens whole, inside the window', async ({ page }) => {
    const help = await ready(page);
    await help.locator('button.bubble').click();
    await inWindow(panel(help));
});
test('the panel can be dragged by its header, and opens where it was left', async ({ page }) => {
    const help = await ready(page);
    await help.locator('button.bubble').click();
    await expect.poll(() => saved(page, PANEL_KEY)).toBeNull();
    await drag(page, help, -200, -150, help.locator('.panel header'), { x: 20, y: 10 });
    await expect.poll(() => isOpen(help)).toBe(true);
    await expect.poll(() => saved(page, PANEL_KEY)).toEqual({ left: expect.any(Number), top: expect.any(Number) });
    const place = await saved(page, PANEL_KEY);
    await help.locator('.panel button.close').click();
    await expect.poll(() => isOpen(help)).toBe(false);
    // The help on another page opens where the panel was left.
    const next = await ready(page, '<webui-page-help><p>Next page</p></webui-page-help>');
    await next.locator('button.bubble').click();
    await expect.poll(() => panel(next).evaluate(el => [el.style.left, el.style.top])).toEqual([`${place.left}px`, `${place.top}px`]);
    await inWindow(panel(next));
});
test('dragging the panel or bubble across the page does not select text', async ({ page }) => {
    const words = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ');
    const help = await ready(page, `<p id="page-text" style="position:fixed;left:0;top:0;width:900px">${words}</p>${HELP}`);
    await page.evaluate(() => { document.documentElement.style.userSelect = 'text'; });
    const selectionDuring = async (target, at) => {
        const b = await box(target);
        await page.mouse.move(b.left + at.x, b.top + at.y);
        await page.mouse.down();
        await page.mouse.move(60, 40, { steps: 6 });
        await page.mouse.move(20, 20, { steps: 6 });
        const during = await page.evaluate(() => ({
            selected: window.getSelection().toString(),
            selectStartAllowed: document.dispatchEvent(new Event('selectstart', { cancelable: true })),
        }));
        await page.mouse.up();
        return during;
    };
    await help.locator('button.bubble').click();
    const panelDrag = await selectionDuring(help.locator('.panel header'), { x: 20, y: 10 });
    expect(panelDrag).toEqual({ selected: '', selectStartAllowed: false });
    await help.locator('.panel button.close').click();
    await expect.poll(() => isOpen(help)).toBe(false);
    const bubbleDrag = await selectionDuring(help.locator('button.bubble'), { x: 10, y: 10 });
    expect(bubbleDrag).toEqual({ selected: '', selectStartAllowed: false });
    // The page can select text again afterwards.
    await expect.poll(() => page.evaluate(() => document.dispatchEvent(new Event('selectstart', { cancelable: true })))).toBe(true);
});
test('pressing the close button does not drag the panel', async ({ page }) => {
    const help = await ready(page);
    await help.locator('button.bubble').click();
    const close = await box(help.locator('.panel button.close'));
    await page.mouse.move(close.left + close.width / 2, close.top + close.height / 2);
    await page.mouse.down();
    await page.mouse.move(close.left - 100, close.top - 100, { steps: 3 });
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => webui.storage.getItem('webui-page-help-position-panel'))).toBe('');
});
test('the panel cannot be dragged out of the window, and stays in view when the window shrinks', async ({ page }) => {
    const help = await ready(page);
    await help.locator('button.bubble').click();
    await drag(page, help, -3000, -3000, help.locator('.panel header'), { x: 20, y: 10 });
    await inWindow(panel(help));
    await drag(page, help, 3000, 3000, help.locator('.panel header'), { x: 20, y: 10 });
    await inWindow(panel(help));
    await page.setViewportSize({ width: 500, height: 350 });
    await inWindow(panel(help));
});
test('the panel can be resized from its corner, and keeps that size', async ({ page }) => {
    const help = await ready(page);
    await help.locator('button.bubble').click();
    await drag(page, help, -300, -300, help.locator('.panel header'), { x: 20, y: 10 });
    // Only a size the user chose is saved.
    await expect.poll(async () => Object.keys(await saved(page, PANEL_KEY) || {})).toEqual(['left', 'top']);
    const panelBox = await box(panel(help));
    await drag(page, help, 120, 90, panel(help), { x: panelBox.width - 3, y: panelBox.height - 3 });
    const sized = { left: expect.any(Number), top: expect.any(Number), width: expect.any(Number), height: expect.any(Number) };
    await expect.poll(() => saved(page, PANEL_KEY)).toEqual(sized);
    const size = await saved(page, PANEL_KEY);
    await help.locator('.panel button.close').click();
    await expect.poll(() => isOpen(help)).toBe(false);
    // Opened again, it has the size chosen.
    await help.locator('button.bubble').click();
    await expect.poll(() => panel(help).evaluate(el => [el.style.width, el.style.height])).toEqual([`${size.width}px`, `${size.height}px`]);
});
test('content that renders after opening leaves the panel whole inside the window, scrolling inside it', async ({ page }) => {
    const help = await ready(page, '<webui-page-help heading="Page Help"><div class="late">Loading</div></webui-page-help>');
    await help.locator('button.bubble').click();
    // Help content often loads after the panel opens, such as markdown from a file.
    await help.locator('.late').evaluate(el => { el.style.height = '2000px'; el.style.width = '900px'; });
    await inWindow(panel(help));
    // The content scrolls inside the panel instead.
    await expect.poll(() => help.locator('.panel .body').evaluate(el => { el.scrollTop = 100000; return el.scrollTop > 0; })).toBe(true);
});
test('content that renders while the panel animates open still leaves it whole inside the window', async ({ page }) => {
    // Apps play the opening animation, and their help content often renders during it.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const help = await ready(page, '<webui-page-help heading="Page Help"><div class="late">Loading</div></webui-page-help>');
    await renderAsItAnimates(help);
    await help.locator('button.bubble').click();
    await expect.poll(() => page.evaluate(() => window.__renderedWhile)).toBe('running');
    // Once the animation ends, the panel is whole and inside the window.
    await expect.poll(async () => (await panel(help).evaluate(el => el.getAnimations().length))).toBe(0);
    await inWindow(panel(help));
});
test('a panel opened where it was left stays in view when content renders while it animates open', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Where a small panel was left, near the bottom right of the window.
    await page.addInitScript(() => sessionStorage.setItem('webui-page-help-position-panel', JSON.stringify({ left: 780, top: 640 })));
    const help = await ready(page, '<webui-page-help heading="Page Help"><div class="late">Loading</div></webui-page-help>');
    await help.evaluate(() => webui.storage.setItem('webui-page-help-position-panel', JSON.stringify({ left: 780, top: 640 })));
    await renderAsItAnimates(help);
    await help.locator('button.bubble').click();
    await expect.poll(() => page.evaluate(() => window.__renderedWhile)).toBe('running');
    await expect.poll(async () => (await panel(help).evaluate(el => el.getAnimations().length))).toBe(0);
    await inWindow(panel(help));
});
test('the panel can be resized from its top left corner and its edges, but not past the window or below its smallest size', async ({ page }) => {
    const help = await ready(page);
    await help.locator('button.bubble').click();
    await drag(page, help, -250, -200, help.locator('.resize[data-edge="nw"]'));
    // Resizing saves the size chosen.
    await expect.poll(() => saved(page, PANEL_KEY)).toEqual({ left: expect.any(Number), top: expect.any(Number), width: expect.any(Number), height: expect.any(Number) });
    await drag(page, help, -5000, 0, help.locator('.resize[data-edge="w"]'));
    await inWindow(panel(help));
    await drag(page, help, 0, -5000, help.locator('.resize[data-edge="n"]'));
    await inWindow(panel(help));
    // It cannot shrink below its smallest size, which the component keeps at 120px high.
    await drag(page, help, 0, 5000, help.locator('.resize[data-edge="n"]'));
    await expect.poll(async () => (await saved(page, PANEL_KEY)).height).toBe(120);
});
test('dragging moves the bubble without opening it, and the position is remembered', async ({ page }) => {
    const help = await ready(page);
    await expect.poll(() => saved(page, BUBBLE_KEY)).toBeNull();
    await drag(page, help, -400, -300);
    await expect.poll(() => isOpen(help)).toBe(false);
    await expect.poll(() => saved(page, BUBBLE_KEY)).toEqual({ right: expect.any(Number), bottom: expect.any(Number) });
    const place = await saved(page, BUBBLE_KEY);
    // A help bubble on the next page starts where this one was left.
    const next = await ready(page, '<webui-page-help><p>Next page</p></webui-page-help>');
    await expect.poll(() => next.locator('.float').evaluate(el => [el.style.right, el.style.bottom])).toEqual([`${place.right}px`, `${place.bottom}px`]);
    await next.locator('button.bubble').click();
    await expect.poll(() => isOpen(next)).toBe(true);
});
test('a small movement is still a click', async ({ page }) => {
    const help = await ready(page);
    await drag(page, help, 2, 1);
    await expect.poll(() => isOpen(help)).toBe(true);
});
test('it cannot be dragged out of the window, and stays in view when the window shrinks', async ({ page }) => {
    const help = await ready(page);
    // Checked on its wrapper, since the bubble grows a little while the mouse is over it, as it is after a drag.
    await drag(page, help, -2000, -2000);
    await inWindow(help.locator('.float'));
    await drag(page, help, 900, 300);
    await page.setViewportSize({ width: 600, height: 400 });
    await inWindow(help.locator('.float'));
});
test('a separate storage key keeps a separate position, and resetPosition forgets it', async ({ page }) => {
    const help = await ready(page, '<webui-page-help storage-key="demo-help"><p>x</p></webui-page-help>');
    await drag(page, help, -300, -200);
    await expect.poll(() => page.evaluate(() => webui.storage.getItem('demo-help'))).toContain('right');
    await expect.poll(() => page.evaluate(() => webui.storage.getItem('webui-page-help-position'))).toBe('');
    await help.locator('button.bubble').click();
    await drag(page, help, -100, -100, help.locator('.panel header'), { x: 20, y: 10 });
    await expect.poll(() => page.evaluate(() => webui.storage.getItem('demo-help-panel'))).toContain('left');
    await help.evaluate(el => el.resetPosition());
    await expect.poll(() => page.evaluate(() => webui.storage.getItem('demo-help'))).toBe('');
    await expect.poll(() => page.evaluate(() => webui.storage.getItem('demo-help-panel'))).toBe('');
    // Both show whole, back where they start.
    await inWindow(help.locator('button.bubble'));
    await inWindow(panel(help));
});
test('a damaged saved position is ignored', async ({ page }) => {
    await page.evaluate(() => webui.storage.setItem('webui-page-help-position', '{not json'));
    const help = await ready(page);
    await inWindow(help.locator('button.bubble'));
});
test('a transformed ancestor does not hide the bubble', async ({ page }) => {
    const help = await ready(page, `<div style="transform: translateX(0); position: absolute; top: 50px; left: 50px; width: 300px; height: 300px;">${HELP}</div>`);
    await inWindow(help.locator('button.bubble'));
    await help.locator('button.bubble').click();
    await expect.poll(() => isOpen(help)).toBe(true);
});
test('open, close, and toggle can be called directly', async ({ page }) => {
    const help = await ready(page);
    await help.evaluate(el => el.open());
    await expect.poll(() => isOpen(help)).toBe(true);
    await help.evaluate(el => el.close());
    await expect.poll(() => isOpen(help)).toBe(false);
    await help.evaluate(el => el.toggle());
    await expect.poll(() => isOpen(help)).toBe(true);
    await help.evaluate(el => el.toggle());
    await expect.poll(() => isOpen(help)).toBe(false);
});
test('leaving the page removes an open panel', async ({ page }) => {
    const help = await ready(page);
    await help.locator('button.bubble').click();
    await page.evaluate(() => document.getElementById('test-root').innerHTML = '');
    await expect.poll(() => help.count()).toBe(0);
    await expect.poll(() => page.evaluate(() => document.querySelectorAll(':popover-open').length)).toBe(0);
});

const TITLE_BAR = `<header slot="header"><button class="menu" aria-label="Menu">≡</button><h1>Title</h1><webui-flex grow></webui-flex>
<button class="alerts" aria-label="Alerts">A</button><button class="account" aria-label="Account">B</button></header>
<webui-page-help place="title-bar" label="Search" icon="search" storage-key="title-bar-test"><p class="content">Search here.</p></webui-page-help>`;
// What a visitor would click at the middle of an element: the element itself when nothing covers it.
const uncovered = locator => locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el;
});

test('place="title-bar" shows the bubble on the title bar without covering its buttons', async ({ page }) => {
    const help = await ready(page, TITLE_BAR);
    const bubble = help.locator('button.bubble');
    await inWindow(bubble);
    await expect.poll(() => uncovered(page.locator('header .account'))).toBe(true);
    await expect.poll(() => uncovered(page.locator('header .alerts'))).toBe(true);
    await expect.poll(() => uncovered(page.locator('header .menu'))).toBe(true);
});

test('place="title-bar" moves aside when a button on the bar grows later, such as Sign In drawn once its check returns', async ({ page }) => {
    await page.clock.install();
    // Laid out as the app's title bar is, so the last button growing moves the others without resizing them.
    const help = await ready(page, TITLE_BAR.replace('<header slot="header">', '<header slot="header" style="display:flex;align-items:center">'));
    const bubble = help.locator('button.bubble');
    await inWindow(bubble);
    // Long after the page loaded, when the bubble no longer checks its place on its own.
    await page.clock.runFor(10000);
    await page.locator('header .account').evaluate(el => { el.textContent = 'Sign in with your account'; });
    const settled = locator => async () => {
        await page.clock.runFor(100);
        return uncovered(locator);
    };
    await expect.poll(settled(page.locator('header .alerts'))).toBe(true);
    await expect.poll(settled(page.locator('header .account'))).toBe(true);
    // Nothing covers the bubble either.
    await bubble.click({ trial: true });
});

test('place="title-bar" opens the panel inside the window, and growing content keeps it there', async ({ page }) => {
    const help = await ready(page, TITLE_BAR.replace('<p class="content">Search here.</p>', '<p class="content">Search here.</p><div class="late"></div>'));
    await help.locator('button.bubble').click();
    await expect.poll(() => isOpen(help)).toBe(true);
    await inWindow(panel(help));
    await help.evaluate(el => { el.querySelector('.late').style.height = '2000px'; });
    await expect(panel(help).locator('header button.close')).toBeInViewport();
    await inWindow(panel(help));
});

test('place="title-bar" keeps only the icon on a narrow window, still named for screen readers', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 700 });
    const help = await ready(page, TITLE_BAR);
    await inWindow(help.locator('button.bubble'));
    await expect(help.locator('button.bubble .label')).toBeHidden();
    await expect(help.locator('button.bubble')).toHaveAttribute('aria-label', 'Search');
    await expect.poll(() => uncovered(page.locator('header .account'))).toBe(true);
});

// Laid out as the app's title bar is, with the spacer pushing the icons to the end.
const CENTER_BAR = `<header slot="header" style="display:flex;align-items:center;white-space:nowrap"><button class="menu" aria-label="Menu">≡</button><h1>Title</h1><webui-flex grow></webui-flex>
<button class="alerts" aria-label="Alerts">A</button><button class="account" aria-label="Account">B</button></header>
<webui-page-help place="title-bar-center" label="Search" icon="search" storage-key="center-test"><p class="content">Search here.</p></webui-page-help>`;
// Whether something is what a visitor finds in the middle of the title bar. The place is the setting under test.
const inMiddle = locator => locator.evaluate(el => {
    const bar = document.querySelector('header[slot="header"]').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return Math.abs((r.left + r.right) / 2 - (bar.left + bar.right) / 2) <= 1;
});

test('place="title-bar-center" shows the bubble in the middle of the title bar, and its panel opens there, also as the window changes', async ({ page }) => {
    const help = await ready(page, CENTER_BAR);
    const bubble = help.locator('button.bubble');
    await inWindow(bubble);
    await expect.poll(() => inMiddle(bubble)).toBe(true);
    await bubble.click();
    await expect.poll(() => isOpen(help)).toBe(true);
    await expect.poll(() => inMiddle(panel(help))).toBe(true);
    await page.setViewportSize({ width: 1200, height: 700 });
    await expect.poll(() => inMiddle(panel(help))).toBe(true);
    await inWindow(panel(help));
});

test('place="title-bar-center" moves off the middle rather than cover a long title or the buttons', async ({ page }) => {
    const help = await ready(page, CENTER_BAR);
    const bubble = help.locator('button.bubble');
    await expect.poll(() => inMiddle(bubble)).toBe(true);
    const clear = other => async () => {
        const a = await box(bubble), b = await box(page.locator(other));
        return a.left >= b.right || a.right <= b.left;
    };
    await page.locator('header h1').evaluate(el => { el.innerHTML = '<span style="display:inline-block;width:650px">A long title</span>'; });
    await expect.poll(clear('header h1')).toBe(true);
    await expect.poll(clear('header .alerts')).toBe(true);
    await expect(bubble.locator('.label')).toBeVisible();
    // With less room than its label needs, it keeps only its icon.
    await page.locator('header h1 span').evaluate(el => { el.style.width = '840px'; });
    await expect(bubble.locator('.label')).toBeHidden();
    await expect.poll(clear('header h1')).toBe(true);
    await expect.poll(clear('header .alerts')).toBe(true);
});

for (const place of ['title-bar', 'title-bar-center']) {
    test(`place="${place}" sits by the buttons when a phone's title bar wraps, leaving the title to read`, async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 700 });
        const wrapping = CENTER_BAR.replace('align-items:center;white-space:nowrap', 'align-items:center;flex-wrap:wrap')
            .replace('<h1>Title</h1>', '<h1 style="width:100%">A title long enough that it takes the whole width of the bar</h1>')
            .replace('title-bar-center', place);
        // Buttons as tall as the ones on a site's title bar, so the bubble fits on their row.
        const sized = `<style>header button { min-width: 44px; min-height: 44px; }</style>${wrapping}`;
        const help = await ready(page, sized);
        const bubble = help.locator('button.bubble');
        await inWindow(bubble);
        for (const other of ['header h1', 'header .menu', 'header .alerts', 'header .account']) {
            await expect.poll(async () => {
                const a = await box(bubble), b = await box(page.locator(other));
                return a.left >= b.right || a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top;
            }, other).toBe(true);
        }
    });
}

// A title that leaves room for the first icons, so only the Sign In button moves to a second row.
for (const place of ['title-bar', 'title-bar-center']) {
    test(`place="${place}" covers neither the title nor the buttons when only the last button wraps`, async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 700 });
        const help = await ready(page, `<style>header button { width: 44px; height: 44px; } header .account { width: 130px; }</style>${CENTER_BAR
            .replace('align-items:center;white-space:nowrap', 'align-items:center;flex-wrap:wrap')
            .replace('<h1>Title</h1>', '<h1 style="width:210px;font-size:20px">Real Wage Calculator</h1>')
            .replace('title-bar-center', place)}`);
        const bubble = help.locator('button.bubble');
        await inWindow(bubble);
        for (const other of ['header h1', 'header .menu', 'header .alerts', 'header .account']) {
            await expect.poll(async () => {
                const a = await box(bubble), b = await box(page.locator(other));
                return a.left >= b.right || a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top;
            }, other).toBe(true);
        }
    });
}

test('place="title-bar-center" stays where a visitor moved it', async ({ page }) => {
    const help = await ready(page, CENTER_BAR);
    await expect.poll(() => inMiddle(help.locator('button.bubble'))).toBe(true);
    await drag(page, help, 200, 300);
    await expect.poll(() => saved(page, 'center-test')).not.toBeNull();
    await page.setViewportSize({ width: 1010, height: 700 });
    await inWindow(help.locator('button.bubble'));
    expect(await inMiddle(help.locator('button.bubble'))).toBe(false);
});

test('a bubble moved along the title bar never covers a title that grows to reach it, and keeps its saved place', async ({ page }) => {
    const help = await ready(page, CENTER_BAR);
    await expect.poll(() => inMiddle(help.locator('button.bubble'))).toBe(true);
    await drag(page, help, -150, 0);
    await expect.poll(() => saved(page, 'center-test')).not.toBeNull();
    const kept = await saved(page, 'center-test');
    const title = page.locator('header h1');
    await title.evaluate(el => { el.innerHTML = '<span style="display:inline-block;width:600px">A long title</span>'; });
    await expect.poll(async () => {
        const a = await box(help.locator('button.bubble')), b = await box(title);
        return a.left >= b.right || a.right <= b.left;
    }).toBe(true);
    expect(await saved(page, 'center-test')).toEqual(kept);
});

test('page-help-open and page-help-close tell the page when the panel opens and closes', async ({ page }) => {
    const help = await ready(page);
    await page.evaluate(() => {
        window.__helpEvents = [];
        document.addEventListener('page-help-open', () => window.__helpEvents.push('open'));
        document.addEventListener('page-help-close', () => window.__helpEvents.push('close'));
    });
    await help.locator('button.bubble').click();
    await expect.poll(() => page.evaluate(() => window.__helpEvents)).toEqual(['open']);
    await help.locator('button.close').click();
    await expect.poll(() => page.evaluate(() => window.__helpEvents)).toEqual(['open', 'close']);
});

const MENU_BAR = `<header slot="header"><button class="menu" aria-label="Menu">≡</button><img class="logo" alt="Logo" style="display:block;width:200px;height:60px">
<nav class="site-nav" style="display:flex;justify-content:center;gap:40px"><a class="home" href="/">Home</a><a class="about" href="/about">About</a></nav></header>
<webui-page-help place="title-bar" beside=".site-nav .home" label="Search" icon="search" storage-key="beside-test"><p class="content">Search here.</p></webui-page-help>`;

test('beside puts the bubble on the title bar without covering the element it names or the menu', async ({ page }) => {
    const help = await ready(page, MENU_BAR);
    await inWindow(help.locator('button.bubble'));
    await expect.poll(() => uncovered(page.locator('header .home'))).toBe(true);
    await expect.poll(() => uncovered(page.locator('header .about'))).toBe(true);
    await expect.poll(() => uncovered(page.locator('header .menu'))).toBe(true);
});

test('beside keeps the bubble on the title bar when the element it names is hidden', async ({ page }) => {
    const help = await ready(page, MENU_BAR);
    await page.locator('header .site-nav').evaluate(nav => { nav.style.display = 'none'; });
    await page.setViewportSize({ width: 999, height: 700 });
    await inWindow(help.locator('button.bubble'));
    await expect.poll(() => uncovered(page.locator('header .menu'))).toBe(true);
    await expect.poll(() => uncovered(page.locator('header .logo'))).toBe(true);
});

test('beside keeps only the icon when there is no room for the label, and moves along the bar when there is no room at all', async ({ page }) => {
    // The menu starts near the left edge: room for the icon beside Home, but not the label.
    const crowded = MENU_BAR.replace('style="display:block;width:200px;height:60px"', 'style="display:none"')
        .replace('justify-content:center', 'justify-content:flex-start;padding-left:70px');
    const help = await ready(page, crowded);
    await inWindow(help.locator('button.bubble'));
    await expect(help.locator('button.bubble .label')).toBeHidden();
    await expect(help.locator('button.bubble')).toHaveAttribute('aria-label', 'Search');
    await expect.poll(() => uncovered(page.locator('header .home'))).toBe(true);
    await page.locator('header .site-nav').evaluate(nav => { nav.style.paddingLeft = '0'; });
    await page.setViewportSize({ width: 998, height: 700 });
    await inWindow(help.locator('button.bubble'));
    await expect.poll(() => uncovered(page.locator('header .home'))).toBe(true);
});

test('the bubble icon follows the bubble text color when a site restyles it', async ({ page }) => {
    // The icon's color is checked because a mismatched one is invisible: white on a light restyled bubble.
    const help = await ready(page, `<style>webui-page-help::part(bubble) { background: rgb(250, 247, 242); color: rgb(51, 56, 47); }</style>${HELP}`);
    const bubble = help.locator('button.bubble');
    await inWindow(bubble);
    const colors = () => bubble.evaluate(el => {
        const icon = el.querySelector('webui-icon');
        // The icon's outline and fill take the svg's color; its first paths are a mask, drawn in black.
        const svg = icon.shadowRoot?.querySelector('svg');
        return { text: getComputedStyle(el).color, icon: svg ? getComputedStyle(svg).fill : null };
    });
    await expect.poll(async () => { const c = await colors(); return c.icon === c.text; }).toBe(true);
});

test('--page-help-beside-gap sets the space between the bubble and the element beside it', async ({ page }) => {
    // The space is the setting under test, the way a site matches the bubble to its menu's spacing.
    const help = await ready(page, `<style>webui-page-help { --page-help-beside-gap: 44px; }</style>${MENU_BAR}`);
    const space = () => page.evaluate(() => {
        const bubble = document.querySelector('webui-page-help[beside]').shadowRoot.querySelector('button.bubble').getBoundingClientRect();
        return Math.round(document.querySelector('.home').getBoundingClientRect().left - bubble.right);
    });
    await expect.poll(space).toBe(44);
});
test('moved elsewhere on the page, its bubble still shows and opens the help', async ({ page }) => {
    const help = await ready(page, `${HELP}<section id="elsewhere"></section>`);
    await expect(help.locator('button.bubble')).toBeVisible();
    // Moving it takes it off the page and puts it back, which it handles a moment later.
    await help.evaluate(c => new Promise(resolve => {
        const reconnected = c.reconnected;
        c.reconnected = function () { reconnected.call(this); resolve(); };
        document.querySelector('#elsewhere').append(c);
    }));
    await help.locator('button.bubble').click();
    await expect(panel(help)).toBeVisible();
});
