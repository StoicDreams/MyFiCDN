import { test, expect, mount } from '../support/webui.mjs';

const lines = (...text) => text.map(line => ({ line }));

const compare = async page => {
    const root = await mount(page, '<webui-content-compare style="display:block;height:300px"></webui-content-compare>');
    return root.locator('webui-content-compare');
};

test('setDiff marks equal, replaced, deleted, and inserted lines', async ({ page }) => {
    const el = await compare(page);
    const diff = await el.evaluate((c, [a, b]) => { c.setDiff(a, b); return c._diffTypes; }, [lines('same', 'old', 'gone', 'end'), lines('same', 'new', 'end', 'added')]);
    expect(diff).toEqual(['equal', 'replace', 'delete', 'equal', 'insert']);
});
test('identical content has no changes', async ({ page }) => {
    const el = await compare(page);
    // setDiff is synchronous, here and in the tests below, so its result is final when the call returns.
    const equal = await el.evaluate((c, a) => { c.setDiff(a, a); return c._diffTypes.every(t => t === 'equal'); }, lines('a', 'b'));
    expect(equal).toBe(true);
});
test('empty sides are all inserts or all deletes', async ({ page }) => {
    const el = await compare(page);
    const types = await el.evaluate((c, a) => {
        c.setDiff([], a);
        const inserts = [...c._diffTypes];
        c.setDiff(a, null);
        return [inserts, [...c._diffTypes]];
    }, lines('a', 'b'));
    expect(types).toEqual([['insert', 'insert'], ['delete', 'delete']]);
});
test('clear empties the view', async ({ page }) => {
    const el = await compare(page);
    const cleared = await el.evaluate((c, a) => {
        c.setDiff(a, lines2(a));
        function lines2(x) { return x.map(l => ({ line: `${l.line}!` })); }
        c.clear();
        return [c._diffTypes.length, c._scrollContainer.innerHTML];
    }, lines('a'));
    expect(cleared).toEqual([0, '']);
});
test('the toggle switches between changes and full view', async ({ page }) => {
    const el = await compare(page);
    const toggle = el.locator('.toggle-mode');
    await el.evaluate((c, [a, b]) => c.setDiff(a, b), [lines('a', 'b'), lines('a', 'c')]);
    await expect.poll(() => el.evaluate(c => c._viewMode)).toBe('changes');
    await toggle.evaluate(t => { t.checked = true; t.dispatchEvent(new Event('change')); });
    await expect.poll(() => el.evaluate(c => c._viewMode)).toBe('full');
});
test('removed and added lines say so in words, beside their color', async ({ page }) => {
    const el = await compare(page);
    await el.evaluate((c, [a, b]) => c.setDiff(a, b), [lines('same', 'old'), lines('same', 'new')]);
    await expect(el.locator('.diff-cell.delete .txt')).toHaveText('Removed: old');
    await expect(el.locator('.diff-cell.insert .txt')).toHaveText('Added: new');
    await expect(el.locator('.diff-cell:not(.delete):not(.insert) .txt').first()).toHaveText('same');
});
test('colors and line numbers from data are text, never markup', async ({ page }) => {
    const el = await compare(page);
    await el.evaluate(c => c.setDiff([{ line: 'a', lineNumber: '<b>1</b>', color: 'red" onmouseover="window.__ran=1' }], [{ line: 'b' }]));
    await expect(el.locator('.diff-cell.delete .num')).toHaveText('<b>1</b>');
    await expect(el.locator('.diff-cell.delete')).not.toHaveAttribute('onmouseover');
});
test('long texts with nothing in common show every line as replaced', async ({ page }) => {
    const el = await compare(page);
    const types = await el.evaluate(c => {
        const make = prefix => Array.from({ length: 3000 }, (_, i) => ({ line: `${prefix}${i}` }));
        c.setDiff([{ line: 'same' }, ...make('a')], [{ line: 'same' }, ...make('b')]);
        return [c._diffTypes.length, c._diffTypes[0], [...new Set(c._diffTypes.slice(1))]];
    });
    expect(types).toEqual([3001, 'equal', ['replace']]);
});
