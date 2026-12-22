import { test, expect, mount } from '../support/webui.mjs';

const file = (name, type, text = 'x') => ({ name, mimeType: type, buffer: Buffer.from(text) });

test('pdf, json, images, and text are read and sent to data-trigger', async ({ page }) => {
    const root = await mount(page, '<webui-file-select data-trigger="fs-files" multiple></webui-file-select>');
    const el = root.locator('webui-file-select');
    await el.locator('input').setInputFiles([file('a.pdf', 'application/pdf'), file('b.json', 'application/json', '{}'), file('c.png', 'image/png'), file('d.txt', 'text/plain', 'words')]);
    await expect.poll(() => page.evaluate(() => webui.getData('fs-files')?.length)).toBe(4);
    const files = await page.evaluate(() => webui.getData('fs-files'));
    expect(files.map(f => f.name)).toEqual(['a.pdf', 'b.json', 'c.png', 'd.txt']);
    expect(files[0].content).toMatch(/^data:application\/pdf/);
    expect(files[1].content).toBe('{}');
    expect(files[2].content).toMatch(/^data:image\/png/);
    expect(files[3].content).toBe('words');
    await expect(el).toHaveClass(/selected/);
});
test('the label shows the file name, cut to the limit', async ({ page }) => {
    const root = await mount(page, '<webui-file-select label="Pick" label-limit="5"></webui-file-select>');
    const el = root.locator('webui-file-select');
    await expect(el.locator('label')).toHaveText('Pick');
    await el.locator('input').setInputFiles([file('abcdefgh.txt', 'text/plain')]);
    await expect(el.locator('label')).toHaveText('abcde...');
});
test('the clear button empties the selection and data', async ({ page }) => {
    const root = await mount(page, '<webui-file-select data-trigger="fs-clear"></webui-file-select>');
    const el = root.locator('webui-file-select');
    await el.locator('input').setInputFiles([file('a.txt', 'text/plain')]);
    await expect.poll(() => page.evaluate(() => webui.getData('fs-clear')?.length)).toBe(1);
    await el.locator('webui-button').evaluate(b => b.click());
    await expect(el).not.toHaveClass(/selected/);
    await expect.poll(() => page.evaluate(() => webui.getData('fs-clear')?.length)).toBe(0);
});
test('multiple and accept pass to the input, and multiple can be removed', async ({ page }) => {
    const root = await mount(page, '<webui-file-select multiple accept=".txt"></webui-file-select>');
    const el = root.locator('webui-file-select');
    await expect(el.locator('input')).toHaveAttribute('accept', '.txt');
    await expect(el.locator('input')).toHaveAttribute('multiple', 'true');
    await el.evaluate(c => c.removeAttribute('multiple'));
    await expect(el.locator('input')).not.toHaveAttribute('multiple');
});
test('each item keeps its File', async ({ page }) => {
    const root = await mount(page, '<webui-file-select data-trigger="fs-file"></webui-file-select>');
    await root.locator('webui-file-select input').setInputFiles([file('a.mp4', 'video/mp4')]);
    await expect.poll(() => page.evaluate(() => webui.getData('fs-file')?.length)).toBe(1);
    await expect.poll(() => page.evaluate(() => {
        const item = webui.getData('fs-file')[0];
        return [item.file instanceof File, item.file.name];
    })).toEqual([true, 'a.mp4']);
});
test('removing accept lets the picker take any file again', async ({ page }) => {
    const root = await mount(page, '<webui-file-select accept=".txt"></webui-file-select>');
    const el = root.locator('webui-file-select');
    await expect(el.locator('input[type="file"]')).toHaveAttribute('accept', '.txt');
    await el.evaluate(c => c.removeAttribute('accept'));
    await expect(el.locator('input[type="file"]')).not.toHaveAttribute('accept');
});
test('a file name is shown as text, never markup', async ({ page }) => {
    const root = await mount(page, '<webui-file-select label="Pick" label-limit="0"></webui-file-select>');
    const el = root.locator('webui-file-select');
    const name = '<img src=x onerror="window.__ran=1">.txt';
    await el.locator('input').setInputFiles([file(name, 'text/plain')]);
    await expect(el.locator('label')).toHaveText(name);
    await expect(el.locator('label img')).toHaveCount(0);
});
test('the field is named by its label, and the clear button says what it does', async ({ page }) => {
    const root = await mount(page, '<webui-file-select label="Upload Photo"></webui-file-select>');
    const el = root.locator('webui-file-select');
    await expect(el.getByLabel('Upload Photo')).toHaveAttribute('type', 'file');
    await el.locator('input').setInputFiles([file('a.txt', 'text/plain')]);
    await expect(el.getByRole('button', { name: 'Clear the chosen files' })).toBeVisible();
});
test('files chosen later are kept when earlier ones take longer to read', async ({ page }) => {
    const root = await mount(page, '<webui-file-select data-trigger="fs-race"></webui-file-select>');
    const el = root.locator('webui-file-select');
    await expect(el.locator('label')).toHaveCount(1);
    await page.evaluate(() => {
        const read = FileReader.prototype.readAsText;
        FileReader.prototype.readAsText = function (file) {
            if (file.name !== 'slow.txt') return read.call(this, file);
            window.__finishSlow = () => new Promise(resolve => {
                this.addEventListener('loadend', () => resolve());
                read.call(this, file);
            });
        };
    });
    await el.locator('input').setInputFiles([file('slow.txt', 'text/plain')]);
    await el.locator('input').setInputFiles([file('fast.txt', 'text/plain')]);
    const names = () => page.evaluate(() => webui.getData('fs-race')?.map(f => f.name));
    await expect.poll(names).toEqual(['fast.txt']);
    await page.evaluate(() => window.__finishSlow());
    expect(await names()).toEqual(['fast.txt']);
});
