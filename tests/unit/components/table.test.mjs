import { test, expect, mount } from '../support/webui.mjs';

const table = async (page, attributes, inner = '') => {
    const root = await mount(page, `<webui-table ${attributes}>${inner}</webui-table>`);
    return root.locator('webui-table');
};

test('renders columns and rows, keeping text as text', async ({ page }) => {
    const el = await table(page, 'columns="Name;Age"');
    await el.evaluate(c => c.setData([{ Name: '<b>A</b>', Age: 3 }, { Name: 'B', Age: 4 }]));
    await expect(el.locator('th')).toHaveText(['Name', 'Age']);
    await expect(el.locator('tr')).toHaveCount(3);
    await expect(el.locator('tr').nth(1).locator('td')).toHaveText(['<b>A</b>', '3']);
    await expect(el.locator('td b')).toHaveCount(0);
});
test('html format renders markup', async ({ page }) => {
    const el = await table(page, 'columns="Name" column-formats="Name:html"');
    await el.evaluate(c => c.setData([{ Name: '<b>A</b>' }]));
    await expect(el.locator('td b')).toHaveText('A');
});
test('display names and alignment parse from the columns', async ({ page }) => {
    const el = await table(page, 'columns=":Full Name:|name;Age:|age;:Left|left"');
    await el.evaluate(c => c.setData([{ name: 'A', age: 1, left: 'x' }]));
    await expect(el.locator('th')).toHaveText(['Full Name', 'Age', 'Left']);
    await expect(el.locator('th').first()).toHaveClass('text-center');
    await expect(el.locator('td').nth(1)).toHaveClass('text-right');
    await expect(el.locator('td').nth(2)).toHaveClass('text-left');
    await expect(el.locator('td')).toHaveText(['A', '1', 'x']);
});
test('keys match in camel and pascal case', async ({ page }) => {
    const el = await table(page, 'columns="first-name;last-name"');
    await el.evaluate(c => c.setData([{ firstName: 'A', LastName: 'B' }]));
    await expect(el.locator('td')).toHaveText(['A', 'B']);
});
test('column templates format cells', async ({ page }) => {
    const el = await table(page, 'columns="Name" column-formats="Name:html"', '<template slot="column" name="Name"><i>{NAME}!</i></template>');
    await el.evaluate(c => c.setData([{ Name: 'A' }]));
    await expect(el.locator('td i')).toHaveText('A!');
});
test('json text and data subscriptions work', async ({ page }) => {
    await page.evaluate(() => webui.setData('tb-rows', [{ Name: 'Sub' }]));
    const el = await table(page, 'columns="Name" data-subscribe="tb-rows:setData"');
    await expect(el.locator('td')).toHaveText('Sub');
    await el.evaluate(c => c.setData('[{"Name":"Json"}]'));
    await expect(el.locator('td')).toHaveText('Json');
});
test('sortable headers toggle direction and fire update-sort', async ({ page }) => {
    const el = await table(page, 'columns="Name;Age" sortable="Name"');
    await el.evaluate(c => {
        window.__sorts = [];
        c.addEventListener('update-sort', () => window.__sorts.push([c.currentSort, c.currentSortDir]));
    });
    const header = el.locator('th webui-flex');
    await expect(header.locator('webui-icon')).toHaveAttribute('icon', /rotate:0/);
    await header.click();
    await el.locator('th webui-flex').click();
    await expect.poll(() => page.evaluate(() => window.__sorts)).toEqual([['Name', 'desc'], ['Name', 'asc']]);
    await expect(el).toHaveAttribute('current-sort-dir', 'asc');
});
test('a sortable header is a button the keyboard sorts with, and says which way the column sorts', async ({ page }) => {
    const el = await table(page, 'columns="Name;Age" sortable="Name"');
    const sort = el.getByRole('button', { name: 'Name' });
    await expect(el.locator('th').first()).toHaveAttribute('aria-sort', 'ascending');
    await expect(el.locator('th').nth(1)).not.toHaveAttribute('aria-sort');
    await sort.focus();
    await sort.press('Enter');
    await expect(el.locator('th').first()).toHaveAttribute('aria-sort', 'descending');
    // The header is drawn again, and focus stays on its button, so Enter sorts again.
    await expect(el.getByRole('button', { name: 'Name' })).toBeFocused();
});
test('angled leans the column titles, and turns off again', async ({ page }) => {
    const el = await table(page, 'columns="Name;Age" sortable="Age" angled');
    await el.evaluate(c => c.setData([{ Name: 'A', Age: 1 }]));
    await expect(el.locator('table')).toHaveClass(/angled-headers/);
    // Each title is one element in its header, which is what leans.
    await expect(el.locator('th > span')).toHaveText('Name');
    await expect(el.locator('th > button')).toHaveText('Age');
    await el.evaluate(c => c.removeAttribute('angled'));
    await expect(el.locator('table')).not.toHaveClass(/angled-headers/);
});
test('bordered toggles the class', async ({ page }) => {
    const el = await table(page, 'bordered columns="A"');
    await expect(el.locator('table')).toHaveClass('bordered');
    await el.evaluate(c => c.removeAttribute('bordered'));
    await expect(el.locator('table')).not.toHaveClass('bordered');
});
test('each row is stored as page data', async ({ page }) => {
    const el = await table(page, 'columns="A"');
    await el.evaluate(c => c.setData([{ A: 1 }]));
    await expect.poll(() => el.evaluate(c => webui.getData(`page-tr-${c._data[0]._rowId}`).A)).toBe(1);
});
test('a large table renders as one insert', async ({ page }) => {
    const el = await table(page, 'columns="A;B;C;D"');
    await expect(el.locator('tr')).toHaveCount(1);
    // Counts the inserts that put rows of cells on the page, which is what keeps a large table quick. Counting
    // them gives the same answer on any machine, where timing the render would not.
    const inserts = await el.evaluate(c => new Promise(resolve => {
        const rows = Array.from({ length: 500 }, (_, i) => ({ A: i, B: 'b', C: 'c', D: 'd' }));
        const observer = new MutationObserver(records => {
            observer.disconnect();
            resolve(records.filter(record => [...record.addedNodes].some(node => node.nodeName === 'TR' && node.querySelector('td'))).length);
        });
        observer.observe(c, { childList: true, subtree: true });
        c.setData(rows);
    }));
    await expect(el.locator('tr')).toHaveCount(501);
    expect(inserts).toBe(1);
});
test('html column templates escape row values', async ({ page }) => {
    const template = '<template slot="column" name="Name"><b title="{TEMPLATE_NAME}" data-value="{TEMPLATE_ROWDATA}" data-row="{_ROWID}">{NAME} {TEMPLATE_AGE} {TEMPLATE_OK} {TEMPLATE_MISSING}</b></template>';
    const el = await table(page, 'columns="Name" column-formats="Name:html"', template);
    const name = `<img src=x onerror="window.__hacked=1">'&\`/{TEMPLATE_AGE}{APP_NAME}`;
    await el.evaluate((c, name) => c.setData([{ Name: name, Age: 7, Ok: true, Missing: null }]), name);
    const b = el.locator('td b');
    await expect(b).toHaveText(`${name} 7 true`);
    await expect(el.locator('td img')).toHaveCount(0);
    await expect(b).toHaveAttribute('title', name);
    const rowId = await el.evaluate(c => c._data[0]._rowId);
    await expect(b).toHaveAttribute('data-row', rowId);
    expect(JSON.parse(await b.getAttribute('data-value'))).toEqual({ Name: name, Age: 7, Ok: true, Missing: null, _rowId: rowId });
    await expect.poll(() => page.evaluate(() => window.__hacked)).toBeUndefined();
});
test('text column templates keep values as text without escaping them', async ({ page }) => {
    const el = await table(page, 'columns="Name"', '<template slot="column" name="Name">[{NAME}]</template>');
    await el.evaluate(c => c.setData([{ Name: '<b>A & B</b>' }]));
    await expect(el.locator('td')).toHaveText('[<b>A & B</b>]');
    await expect(el.locator('td b')).toHaveCount(0);
});
test('page placeholders in row values stay as typed', async ({ page }) => {
    const appName = await page.evaluate(() => webui.getData('app-name'));
    expect(appName).toBeTruthy();
    const el = await table(page, 'columns="Name;Note"', '<template slot="column" name="Note">[{NOTE}] {APP_NAME}</template>');
    await el.evaluate(c => c.setData([{ Name: '{APP_NAME} {TEMPLATE_NOTE}', Note: '{APP_NAME}{TEMPLATE_NAME}' }]));
    await expect(el.locator('td')).toHaveText(['{APP_NAME} {TEMPLATE_NOTE}', `[{APP_NAME}{TEMPLATE_NAME}] ${appName}`]);
});
test('data-bind loads rows set before the table, from a key with no method', async ({ page }) => {
    await page.evaluate(() => webui.setData('table-bound-rows', [{ Name: 'Ann' }, { Name: 'Bo' }]));
    const el = await table(page, 'columns="Name" data-bind="table-bound-rows"');
    await expect(el.locator('td')).toHaveText(['Ann', 'Bo']);
});
test('with data-subscribe and data-bind, the rows come from the setData key, not the first key', async ({ page }) => {
    await page.evaluate(() => { webui.setData('table-title', 'Names'); webui.setData('table-rows', [{ Name: 'Cy' }]); });
    const el = await table(page, 'columns="Name" data-subscribe="table-title:title" data-bind="table-rows:setData"');
    await expect(el.locator('td')).toHaveText(['Cy']);
});
test('removing columns empties the header', async ({ page }) => {
    const el = await table(page, 'columns="Name;Age"');
    await expect(el.locator('th')).toHaveText(['Name', 'Age']);
    await el.evaluate(c => c.removeAttribute('columns'));
    await expect(el.locator('th')).toHaveCount(0);
});
test('column-formats set after the data is shown redraws the rows', async ({ page }) => {
    const root = await mount(page, '<webui-table columns="Name"></webui-table>');
    const el = root.locator('webui-table');
    await el.evaluate(c => c.setData([{ Name: '<b>Bold</b>' }]));
    await expect(el.locator('td')).toHaveText('<b>Bold</b>');
    await el.evaluate(c => c.setAttribute('column-formats', 'Name:html'));
    await expect(el.locator('td b')).toHaveText('Bold');
});
test('rows that are gone leave no page data behind', async ({ page }) => {
    const el = await table(page, 'columns="Name"');
    await el.evaluate(c => c.setData([{ Name: 'A' }, { Name: 'B' }]));
    await expect(el.locator('td')).toHaveText(['A', 'B']);
    const ids = await el.evaluate(c => c._data.map(row => row._rowId));
    const kept = () => page.evaluate(ids => ids.map(id => webui.getData(`page-tr-${id}`)?.Name), ids);
    await expect.poll(kept).toEqual(['A', 'B']);
    await el.evaluate(c => c.setData([c._data[0], { Name: 'C' }]));
    await expect(el.locator('td')).toHaveText(['A', 'C']);
    await expect.poll(kept).toEqual(['A', undefined]);
});
test('a missing row is left out, and the rows after it still show', async ({ page }) => {
    const el = await table(page, 'columns="Name"');
    await el.evaluate(c => c.setData([{ Name: 'A' }, null, { Name: 'B' }]));
    await expect(el.locator('td')).toHaveText(['A', 'B']);
});
