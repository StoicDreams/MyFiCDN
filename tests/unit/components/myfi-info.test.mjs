import { test, expect, mount } from '../support/webui.mjs';

const info = async page => {
    const root = await mount(page, '<webui-dialogs></webui-dialogs><webui-drawer class="shared"></webui-drawer><webui-myfi-info><template slot="panel-content"><p>Panel</p></template></webui-myfi-info>');
    return { root, el: root.locator('webui-myfi-info') };
};

test('shows the sign in icon when signed out', async ({ page }) => {
    const { el } = await info(page);
    const icon = el.locator('webui-icon').first();
    await expect(icon).toHaveAttribute('theme', 'warning');
    // A circle with a backing, not a filled arrow, which was hard to see on the button's color.
    await expect(icon).toHaveAttribute('icon', 'circle_arrow-side-into-square|rotate:180|backing');
    await expect(icon).toHaveAttribute('backing');
    await expect(icon).not.toHaveAttribute('fill');
    await expect.poll(() => el.evaluate(c => c.getAttribute('title') || c.getAttribute('aria-label'))).toContain('Sign-In');
});
test('sign-in-label shows a labeled button while signed out, and only the icon once signed in', async ({ page }) => {
    const root = await mount(page, '<webui-myfi-info sign-in-label="Sign In"></webui-myfi-info>');
    const el = root.locator('webui-myfi-info');
    const label = el.locator('.label');
    await expect(label).toHaveText('Sign In');
    await expect(label).toBeVisible();
    await expect(el).toHaveAttribute('signed-out', '');
    await page.evaluate(() => webui.setData('session-user-role', 1));
    await expect(el).not.toHaveAttribute('signed-out');
    await expect(label).toBeHidden();
});
test('signing in goes to stoicdreams.com for this site, and comes back to the page it was on', async ({ page }) => {
    const { el } = await info(page);
    const urls = await el.evaluate(c => ({
        page: c.signinUrl('/remote/?desk=1'),
        home: c.signinUrl('/'),
        here: c.signinUrl(),
        domain: location.hostname,
        path: location.pathname + location.search,
    }));
    const signin = `https://www.stoicdreams.com/signin?domain=${encodeURIComponent(urls.domain)}`;
    expect(urls.page).toBe(`${signin}&return=${encodeURIComponent('/remote/?desk=1')}`);
    expect(urls.home).toBe(signin);
    expect(urls.here).toBe(urls.path === '/' ? signin : `${signin}&return=${encodeURIComponent(urls.path)}`);
});
test('on localhost, clicking simulates sign in and updates the icon', async ({ page }) => {
    const { el } = await info(page);
    await el.evaluate(c => c.click());
    await expect.poll(() => page.evaluate(() => webui.isSignedIn)).toBe(true);
    await expect(el.locator('webui-icon').first()).toHaveAttribute('theme', 'success');
});
test('when signed in, clicking opens the panel with its buttons', async ({ page }) => {
    const { root, el } = await info(page);
    await page.evaluate(() => webui.setData('session-user-role', 1));
    await expect(el.locator('webui-icon').first()).toHaveAttribute('theme', 'success');
    await el.evaluate(c => c.click());
    const drawer = root.locator('webui-drawer.shared');
    await expect(drawer).toHaveClass(/open/);
    await expect(drawer.locator('p')).toHaveText('Panel');
    await expect(drawer.locator('webui-button[name="signout"]')).toBeAttached();
    await expect(drawer.locator('webui-button[name="site-settings"]')).toBeAttached();
    await expect(drawer.locator('webui-button[name="dev"]')).toBeAttached();
});
test('signing out from the panel clears the role', async ({ page }) => {
    const { root, el } = await info(page);
    await page.evaluate(() => {
        webui.setData('session-user-role', 1);
        webui.alert = () => {};
    });
    await el.evaluate(c => c.click());
    const signout = root.locator('webui-drawer.shared webui-button[name="signout"]');
    await expect(signout).toBeAttached();
    await signout.evaluate(b => b.click());
    await expect.poll(() => page.evaluate(() => webui.isSignedIn)).toBe(false);
});
test('the panel ends with a link to the Stoic Dreams account page, and no Coming Soon notice', async ({ page }) => {
    const root = await mount(page, '<webui-dialogs></webui-dialogs><webui-drawer class="shared"></webui-drawer><webui-myfi-info></webui-myfi-info>');
    await page.evaluate(() => webui.setData('session-user-role', 1));
    await root.locator('webui-myfi-info').evaluate(c => c.click());
    const drawer = root.locator('webui-drawer.shared');
    const link = drawer.locator('webui-link');
    await expect(link).toHaveAttribute('href', 'https://www.stoicdreams.com/account');
    await expect(link).toHaveText('Manage your Stoic Dreams Account');
    await expect(drawer).not.toContainText('Coming Soon');
    // Below the panel's own buttons.
    await expect.poll(() => link.evaluate(a => a.previousElementSibling?.getAttribute('name'))).toBe('dev');
    await expect.poll(() => link.evaluate(a => !a.nextElementSibling)).toBe(true);
});
test('exclude hides panel buttons', async ({ page }) => {
    const root = await mount(page, '<webui-drawer class="shared"></webui-drawer><webui-myfi-info exclude="signout|grow"></webui-myfi-info>');
    await page.evaluate(() => webui.setData('session-user-role', 1));
    await root.locator('webui-myfi-info').evaluate(c => c.click());
    const drawer = root.locator('webui-drawer.shared');
    await expect(drawer.locator('webui-button[name="site-settings"]')).toBeAttached();
    await expect(drawer.locator('webui-button[name="signout"]')).toHaveCount(0);
    await expect(drawer.locator('webui-link')).toHaveCount(1);
});
test('exclude account leaves out the account page link', async ({ page }) => {
    const root = await mount(page, '<webui-drawer class="shared"></webui-drawer><webui-myfi-info exclude="account"></webui-myfi-info>');
    await page.evaluate(() => webui.setData('session-user-role', 1));
    await root.locator('webui-myfi-info').evaluate(c => c.click());
    const drawer = root.locator('webui-drawer.shared');
    await expect(drawer.locator('webui-button[name="signout"]')).toBeAttached();
    await expect(drawer.locator('webui-link')).toHaveCount(0);
});
test('without a shared drawer it uses a dialog and does not throw', async ({ page }) => {
    const root = await mount(page, '<webui-dialogs></webui-dialogs><webui-myfi-info></webui-myfi-info>');
    await page.evaluate(() => webui.setData('session-user-role', 1));
    await root.locator('webui-myfi-info').evaluate(c => c.click());
    await expect(root.locator('webui-dialogs dialog')).toBeVisible();
});
test('works as a button from the keyboard', async ({ page }) => {
    const root = await mount(page, '<webui-dialogs></webui-dialogs><webui-myfi-info title="Open it"></webui-myfi-info>');
    const el = root.locator('webui-myfi-info');
    await expect(el).toHaveAttribute('role', 'button');
    await expect(el).toHaveAttribute('tabindex', '0');
    await expect(el).toHaveAttribute('aria-label', /.+/);
    await el.evaluate(c => { window.__clicks = 0; c.addEventListener('click', () => window.__clicks++, true); });
    await el.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => window.__clicks)).toBe(2);
});
test('a sign-out that fails says so', async ({ page }) => {
    const { root, el } = await info(page);
    await page.evaluate(() => {
        Object.defineProperty(webui, 'isLocalhost', { configurable: true, value: false });
        webui.setData('session-user-role', 1);
        window.__alerts = [];
        webui.alert = (message, variant) => { window.__alerts.push([message, variant]); };
        webui.fetchApi = async () => new Response('Down', { status: 500 });
        webui.loadRoles = async () => {};
    });
    await el.evaluate(c => c.click());
    const signout = root.locator('webui-drawer.shared webui-button[name="signout"]');
    await expect(signout).toBeAttached();
    await signout.evaluate(b => b.click());
    await expect.poll(() => page.evaluate(() => window.__alerts)).toEqual([['You could not be signed out. Please try again later.', 'danger']]);
});
test('always-open shows the panel signed out, with settings and Sign In last', async ({ page }) => {
    const root = await mount(page, '<webui-dialogs></webui-dialogs><webui-drawer class="shared"></webui-drawer><webui-myfi-info always-open header="Player Panel" sign-in-label="Sign In"><template slot="panel-content"><p>Panel</p></template><template slot="settings-content"><b>Themes</b></template></webui-myfi-info>');
    const el = root.locator('webui-myfi-info');
    await expect(el).toHaveAttribute('title', 'Toggle Player Panel');
    await el.evaluate(c => c.click());
    const drawer = root.locator('webui-drawer.shared');
    await expect(drawer.locator('p')).toHaveText('Panel');
    await expect(drawer.locator('header')).toHaveText('Player Panel');
    await expect(drawer.locator('webui-button[name="signout"]')).toHaveCount(0);
    await expect(drawer.locator('webui-link')).toHaveCount(0);
    const signin = drawer.locator('webui-button[name="signin"]');
    await expect.poll(() => signin.evaluate(b => !b.nextElementSibling)).toBe(true);
    await drawer.locator('webui-button[name="site-settings"]').evaluate(b => b.click());
    await expect(root.locator('webui-dialogs webui-site-settings b')).toHaveText('Themes');
    await signin.evaluate(b => b.click());
    await expect.poll(() => page.evaluate(() => webui.isSignedIn)).toBe(true);
});
/** Loads the page again as a person's browser would, where the loader doesn't see that a test is driving it. */
const reloadAsPerson = async page => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0' }));
    await page.reload();
};
const role = page => page.evaluate(() => webui.getData('session-user-role'));
test('on localhost, a simulated sign-in lasts through a page refresh, with roles added to it, until signed out', async ({ page }) => {
    let asked = 0;
    await reloadAsPerson(page);
    await page.route('https://api.myfi.ws/user/roles', route => {
        asked++;
        return route.fulfill({
            status: 200,
            body: '0',
            headers: { 'access-control-allow-origin': 'http://localhost:3199', 'access-control-allow-credentials': 'true' },
        });
    });
    const { el } = await info(page);
    await el.evaluate(c => c.click());
    await expect.poll(() => role(page)).toBe(1);
    await page.evaluate(() => webui.setData('session-user-role', 17));
    await page.reload();
    await page.evaluate(() => webui.loadRoles());
    expect(await role(page)).toBe(17);

    const again = await info(page);
    await again.el.evaluate(c => c.click());
    const signout = again.root.locator('webui-drawer.shared webui-button[name="signout"]');
    await expect(signout).toBeAttached();
    await signout.evaluate(b => b.click());
    await expect.poll(() => role(page)).toBe(0);
    await page.reload();
    expect(await role(page)).toBe(0);
    // The API has no sign-in for localhost, so it is never asked.
    expect(asked).toBe(0);
});
