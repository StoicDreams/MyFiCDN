import { test, expect, mount } from '../support/webui.mjs';

test('a title can be read when the theme color is close to the background', async ({ page }) => {
    // This checks the WCAG AA contrast of the title against the card, the accessibility check tests keep.
    const root = await mount(page, '<webui-card name="Dark" theme="primary"></webui-card><webui-card name="Light" theme="secondary"></webui-card>');
    for (const [name, background, offset, theme] of [['Dark', '#14111c', '#ece6f7', 'primary'], ['Light', '#ece7dc', '#2a2824', 'secondary']]) {
        const card = root.locator(`webui-card[name="${name}"]`);
        await expect(card.locator('header section')).toHaveText(name);
        const ratio = await card.evaluate((el, [background, offset, theme]) => {
            const root = document.documentElement.style;
            root.setProperty('--color-background', background);
            root.setProperty('--color-background-offset', offset);
            root.setProperty(`--color-${theme}`, theme === 'primary' ? '#2a2140' : '#d8d1c3');
            // Drawing a color on a canvas gives its rgb values, however the browser writes it.
            const context = document.createElement('canvas').getContext('2d');
            const luminance = color => {
                context.fillStyle = color;
                context.fillRect(0, 0, 1, 1);
                return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
                    .map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
                    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
            };
            const title = luminance(getComputedStyle(el.querySelector('header section')).color);
            const box = luminance(getComputedStyle(el).backgroundColor);
            return (Math.max(title, box) + 0.05) / (Math.min(title, box) + 0.05);
        }, [background, offset, theme]);
        expect(ratio, name).toBeGreaterThanOrEqual(4.5);
    }
});
