import { test, expect, mount } from '../support/webui.mjs';

test('webui.define requires the app- or webui- prefix', async ({ page }) => {
    expect(await page.evaluate(() => {
        webui.define('bad-name', {});
        webui.define(5, {});
        return customElements.get('bad-name') === undefined;
    })).toBe(true);
});
test('webui.define runs the constructor, attrChanged, and connected', async ({ page }) => {
    await page.evaluate(() => {
        window.__calls = [];
        webui.define('app-life', {
            attr: ['my-value'],
            flags: ['my-flag'],
            constructor() { window.__calls.push('constructor'); },
            attrChanged(property, value) { window.__calls.push(`${property}=${value}`); },
            connected() { window.__calls.push('connected'); },
            disconnected() { window.__calls.push('disconnected'); },
            reconnected() { window.__calls.push('reconnected'); },
        });
    });
    const root = await mount(page, '<app-life my-value="5" my-flag></app-life>');
    await expect.poll(() => page.evaluate(() => window.__calls)).toEqual(['constructor', 'myValue=5', 'myFlag=true', 'connected']);
    const state = await root.locator('app-life').evaluate(el => [el.myValue, el.myFlag, el.classList.length]);
    expect(state).toEqual(['5', true, 0]);
    await page.evaluate(() => {
        window.__calls.length = 0;
        const el = document.querySelector('app-life');
        const parent = el.parentNode;
        el.remove();
        parent.appendChild(el);
    });
    await expect.poll(() => page.evaluate(() => window.__calls)).toEqual(['disconnected', 'reconnected']);
});
test('webui.define keeps _isConnected true after an element moves', async ({ page }) => {
    await page.evaluate(() => webui.define('app-moved', {}));
    const root = await mount(page, '<app-moved></app-moved>');
    expect(await root.locator('app-moved').evaluate(el => {
        const parent = el.parentNode;
        el.remove();
        const whileOut = el._isConnected;
        parent.appendChild(el);
        return [whileOut, el._isConnected];
    })).toEqual([false, true]);
});
test('webui.define shadow templates share one stylesheet', async ({ page }) => {
    await page.evaluate(() => webui.define('app-styled', { shadowTemplate: '<slot></slot><style>:host{display:block;margin-top:7px}</style>' }));
    const root = await mount(page, '<app-styled></app-styled><app-styled></app-styled>');
    const [count, same] = await root.evaluate(r => {
        const [a, b] = r.querySelectorAll('app-styled');
        return [a.shadowRoot.querySelectorAll('style').length, a.shadowRoot.adoptedStyleSheets[0] === b.shadowRoot.adoptedStyleSheets[0]];
    });
    expect(count).toBe(0);
    expect(same).toBe(true);
});
test('webui.define linkCss is deprecated: it warns, and still links the stylesheet', async ({ page }) => {
    const warnings = [];
    page.on('console', msg => { if (msg.type() === 'warning') warnings.push(msg.text()); });
    await page.route('https://cdn.myfi.ws/css/webui.min.css', route => route.fulfill({ contentType: 'text/css', body: '' }));
    await page.evaluate(() => webui.define('app-linked', { linkCss: true, shadowTemplate: '<slot></slot>' }));
    const root = await mount(page, '<app-linked></app-linked>');
    await expect(root.locator('app-linked').locator('link[rel=stylesheet]')).toHaveCount(1);
    await expect.poll(() => warnings.some(text => text.includes('app-linked: linkCss is deprecated'))).toBe(true);
});
test('webui.define onResize runs after a debounce and stops once removed', async ({ page }) => {
    await page.evaluate(() => {
        window.__resizes = { removed: 0, kept: 0 };
        webui.define('app-resize', { onResize() { window.__resizes[this.id]++; } });
    });
    const root = await mount(page, '<app-resize id="removed"></app-resize><app-resize id="kept"></app-resize>');
    const resizes = () => page.evaluate(() => window.__resizes);
    await page.evaluate(() => { window.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('resize')); });
    await expect.poll(resizes).toEqual({ removed: 1, kept: 1 });
    await root.locator('#removed').evaluate(el => el.remove());
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    // The element still on the page hears the second resize, which shows it was handled, and the removed one does not.
    await expect.poll(resizes).toEqual({ removed: 1, kept: 2 });
});
test('webui.define form inputs join forms, reset, and disable', async ({ page }) => {
    const root = await mount(page, '<form><fieldset><webui-input-text name="q" value="abc"></webui-input-text></fieldset></form>');
    const input = root.locator('webui-input-text');
    const form = root.locator('form');
    await expect.poll(() => form.evaluate(f => new FormData(f).get('q'))).toBe('abc');
    await form.evaluate(f => f.reset());
    await expect.poll(() => input.evaluate(el => el.value)).toBe('');
    await root.locator('fieldset').evaluate(f => { f.disabled = true; });
    await expect(input.locator('input')).toBeDisabled();
});
for (const tag of ['webui-input-text', 'webui-input-message', 'webui-input-range']) {
    test(`${tag} submits values set from code or data`, async ({ page }) => {
        const root = await mount(page, `<form><${tag} name="q" data-subscribe="form-key:setValue"></${tag}></form>`);
        const input = root.locator(tag);
        const form = root.locator('form');
        const submitted = () => form.evaluate(f => new FormData(f).get('q'));
        await input.evaluate(el => { el.value = '12'; });
        await expect.poll(submitted).toBe('12');
        await input.evaluate(el => el.setValue('34'));
        await expect.poll(submitted).toBe('34');
        await page.evaluate(() => webui.setData('form-key', '56'));
        await expect.poll(submitted).toBe('56');
    });
}
test('a value attribute change updates what the form submits', async ({ page }) => {
    const root = await mount(page, '<form><webui-input-text name="q" value="a"></webui-input-text></form>');
    await root.locator('webui-input-text').evaluate(el => el.setAttribute('value', 'b'));
    await expect.poll(() => root.locator('form').evaluate(f => new FormData(f).get('q'))).toBe('b');
});
test('buttons in a form do not submit a value', async ({ page }) => {
    // The input after the button is in what the form submits once both have joined the form.
    const root = await mount(page, '<form><webui-button name="b" data-value="x">Go</webui-button><webui-input-text name="q" value="a"></webui-input-text></form>');
    await expect.poll(() => root.locator('form').evaluate(f => [...new FormData(f).entries()])).toEqual([['q', 'a']]);
});
test('elements get the addDataset and hasDataset helpers', async ({ page }) => {
    await page.evaluate(() => webui.define('app-ds', {}));
    const root = await mount(page, '<app-ds></app-ds>');
    expect(await root.locator('app-ds').evaluate(el => {
        const none = el.hasDataset('subscribe');
        el.addDataset('subscribe', 'a:b');
        el.addDataset('subscribe', 'a:b');
        el.addDataset('subscribe', 'c');
        return [none, el.dataset.subscribe, el.hasDataset('subscribe'), el.hasDataset('subscribe', 'c'), el.hasDataset('subscribe', 'z')];
    })).toEqual([false, 'a:b|c', true, true, false]);
});
test('elements get the getSlot, isFlagged, setTheme, setHeight, and triggerChange helpers', async ({ page }) => {
    await page.evaluate(() => webui.define('app-helpers', { flags: ['on'] }));
    const root = await mount(page, '<app-helpers on><b slot="x"></b></app-helpers>');
    expect(await root.locator('app-helpers').evaluate(el => {
        const events = [];
        el.addEventListener('input', () => events.push('input'));
        el.addEventListener('change', () => events.push('change'));
        el.triggerChange();
        el.triggerChange(true);
        el.setTheme('info');
        el.setHeight(10);
        return [el.getSlot('x').nodeName, el.isFlagged('on'), el.isFlagged('off'), events, el.style.getPropertyValue('--theme-color'), el.style.height, el.style.minHeight];
    })).toEqual(['B', true, false, ['change', 'input', 'change'], 'var(--color-info)', '10px', '10px']);
});
test('elements get the snapshot and hasChanges helpers', async ({ page }) => {
    await page.evaluate(() => webui.define('app-snap', { attr: ['thing'] }));
    const root = await mount(page, '<app-snap thing="a"></app-snap>');
    expect(await root.locator('app-snap').evaluate(el => {
        const first = el.hasChanges;
        const same = el.hasChanges;
        el.setAttribute('thing', 'b');
        return [first, same, el.hasChanges, JSON.parse(el.snapshot()).thing];
    })).toEqual([true, false, true, 'b']);
});
test('webui.define waits to run connected until an element taken off the page straight away is back on it', async ({ page }) => {
    const root = await mount(page, '<div id="spot"></div>');
    await page.evaluate(() => {
        window.__calls = [];
        const log = name => function () { window.__calls.push(`${this.id} ${name} ${this.isConnected}`); };
        webui.define('app-brief', { connected: log('connected'), reconnected: log('reconnected') });
        const el = window.__brief = document.createElement('app-brief');
        el.id = 'brief';
        document.getElementById('spot').append(el);
        el.remove();
    });
    // One added after it runs after it, so by then the first has had its turn.
    await root.evaluate(r => { const el = document.createElement('app-brief'); el.id = 'next'; r.append(el); });
    await expect.poll(() => page.evaluate(() => window.__calls)).toEqual(['next connected true']);
    await page.evaluate(() => document.getElementById('spot').append(window.__brief));
    await expect.poll(() => page.evaluate(() => window.__calls)).toEqual(['next connected true', 'brief connected true']);
    await page.evaluate(() => { window.__brief.remove(); document.getElementById('spot').append(window.__brief); });
    await expect.poll(() => page.evaluate(() => window.__calls.at(-1))).toBe('brief reconnected true');
});
