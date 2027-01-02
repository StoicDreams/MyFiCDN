import { test, expect, mount } from '../support/webui.mjs';

// The `invalid` attribute the field components share.
const fields = [
    ['webui-input-text', 'input', 'label="Schedule"'],
    ['webui-input-message', 'textarea', 'label="Schedule"'],
    ['webui-dropdown', 'select', 'label="Schedule" options="Days|d, Nights|n"'],
];
for (const [tag, inner, attributes] of fields) {
    test(`${tag} says what's wrong under the field, and clears it`, async ({ page }) => {
        const el = (await mount(page, `<${tag} ${attributes}></${tag}>`)).locator(tag);
        const field = el.locator(inner), problem = el.locator('#problem');
        await expect(field).not.toHaveAttribute('aria-invalid');
        await el.evaluate(t => t.setAttribute('invalid', 'Enter a <b>schedule</b>.'));
        await expect(field).toHaveAttribute('aria-invalid', 'true');
        await expect(field).toHaveAttribute('aria-describedby', 'problem');
        await expect(problem).toHaveText('Enter a <b>schedule</b>.');
        await el.evaluate(t => t.setAttribute('invalid', ''));
        await expect(field).toHaveAttribute('aria-invalid', 'true');
        await expect(field).not.toHaveAttribute('aria-describedby');
        await el.evaluate(t => t.removeAttribute('invalid'));
        await expect(field).not.toHaveAttribute('aria-invalid');
        await expect(problem).toHaveText('');
    });
}
