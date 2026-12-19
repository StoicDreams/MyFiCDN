import { test, expect, mount } from '../support/webui.mjs';

// Renders text in a webui-user-text, and returns what it made: its elements, their attributes, its text, and its note.
async function render(page, text, options = { links: true }) {
    const root = await mount(page, '<webui-user-text></webui-user-text>');
    const el = root.locator('webui-user-text');
    return await el.evaluate((c, [text, options]) => {
        c.setText(text, options);
        const box = c.shadowRoot.querySelector('#text');
        const elements = [...box.querySelectorAll('*')].map(e => ({
            tag: e.localName,
            attributes: [...e.attributes].map(a => [a.name, a.value]),
        }));
        return {
            elements,
            text: box.textContent,
            html: box.innerHTML,
            links: [...box.querySelectorAll('a')].map(a => ({ href: a.getAttribute('href'), text: a.textContent, rel: a.getAttribute('rel'), target: a.getAttribute('target') })),
            note: c.shadowRoot.querySelector('#note').hidden ? '' : c.shadowRoot.querySelector('#note').textContent,
        };
    }, [text, options]);
}

const ALLOWED = new Set(['p', 'br', 'strong', 'em', 'code', 'pre', 'ul', 'ol', 'li', 'blockquote', 'a', 'span']);

// Every element is from the fixed list, and only links carry attributes: an http or https href, rel, and target. A span
// (a link's host) may carry its class.
function expectSafe(result, input) {
    for (const { tag, attributes } of result.elements) {
        expect(ALLOWED.has(tag), `<${tag}> from ${input}`).toBe(true);
        for (const [name, value] of attributes) {
            if (tag === 'a') {
                expect(['href', 'rel', 'target'], `${name} on a link from ${input}`).toContain(name);
                if (name === 'href') expect(value, `href from ${input}`).toMatch(/^https?:\/\/[^/@\s]+\.[^/@\s]+/);
            } else {
                expect(tag === 'span' && name === 'class' && value === 'host', `${name}="${value}" on <${tag}> from ${input}`).toBe(true);
            }
        }
    }
}

// Known ways to slip markup or script into a page, from the OWASP XSS filter evasion list and markdown link tricks.
const ATTACKS = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<svg/onload=alert(1)>',
    '"><iframe src="javascript:alert(1)"></iframe>',
    '<a href="javascript:alert(1)">click</a>',
    '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
    '<style>*{display:none}</style>',
    '<body onload=alert(1)>',
    '<webui-alert show>Hi</webui-alert>',
    '<div data-subscribe="session-user-role:innerHTML">x</div>',
    '{APP_NAME} {COMPANY_SINGULAR} {APP_SUPPORT_EMAIL}',
    '&lt;script&gt;alert(1)&lt;/script&gt; &#60;b&#62;',
    '[click](javascript:alert(1))',
    '[click](JaVaScRiPt:alert(1))',
    '[click](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
    '[click](vbscript:msgbox(1))',
    '[click](//evil.example/x)',
    '[click](https://user:pass@evil.example)',
    '[your bank](https://bank.example@evil.example)',
    '[click](https://evil.example "a title")',
    '[click](java\tscript:alert(1))',
    '[click](https://evil.example)<img src=x onerror=alert(1)>',
    '![tracking](https://evil.example/pixel.png)',
    '<https://evil.example>',
    'javascript:alert(1)',
    '`<b>code</b>`',
    '**<i>bold</i>**',
    '```\n<script>alert(1)</script>\n```',
    '> <script>alert(1)</script>',
    '- <img src=x onerror=alert(1)>',
    '1. <iframe></iframe>',
    'https://evil.example/"onmouseover="alert(1)',
    'https://evil.example/<script>',
    '‮evil.exe‬ and ​zero width',
    '*'.repeat(500) + '_'.repeat(500) + '['.repeat(500) + '`'.repeat(3),
];

test('text that looks like markup or script is shown as typed and never runs', async ({ page }) => {
    for (const attack of ATTACKS) {
        const result = await render(page, attack);
        expectSafe(result, attack);
    }
});

// Addresses a link must never go to, even once a post's links are approved.
const UNSAFE_LINKS = [
    '[click](javascript:alert(1))',
    '[click](JaVaScRiPt:alert(1))',
    '[click](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
    '[click](vbscript:msgbox(1))',
    '[click](file:///etc/passwd)',
    '[click](//evil.example/x)',
    '[click](/relative/path)',
    '[click](https://user:pass@evil.example)',
    '[your bank](https://bank.example@evil.example)',
    '[click](java\tscript:alert(1))',
    '[click](https://localhost/admin)',
    '![tracking](https://evil.example/pixel.png)',
    'javascript:alert(1)',
    'mailto:someone@example.com',
];

test('unsafe addresses never become links', async ({ page }) => {
    for (const unsafe of UNSAFE_LINKS) {
        const result = await render(page, unsafe);
        expectSafe(result, unsafe);
        expect(result.links, `no link from ${unsafe}`).toEqual([]);
        expect(result.text).toBe(unsafe);
    }
});

test('markup is kept character for character', async ({ page }) => {
    for (const typed of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '{APP_NAME}', '&lt;b&gt;', 'data-subscribe="x:innerHTML"']) {
        const result = await render(page, typed);
        expect(result.text).toBe(typed);
        expect(result.elements.map(e => e.tag)).toEqual(['p']);
    }
});

test('basic markdown becomes the few elements it allows', async ({ page }) => {
    const result = await render(page, 'Some **bold**, *italic*, _also italic_, and `code`.\nNext line.\n\n- one\n- two\n\n1. first\n2. second\n\n> quoted\n\n```\nlet x = 1;\n```');
    expect(result.html).toBe('<p>Some <strong>bold</strong>, <em>italic</em>, <em>also italic</em>, and <code>code</code>.<br>Next line.</p>'
        + '<ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol><blockquote><p>quoted</p></blockquote><pre><code>let x = 1;</code></pre>');
});

test('headings, tables, images, and html are not markdown here', async ({ page }) => {
    const result = await render(page, '# Title\n| a | b |\n![x](https://a.example/i.png)');
    expect(result.elements.map(e => e.tag)).toEqual(['p', 'br', 'br']);
    expect(result.text).toBe('# Title| a | b |![x](https://a.example/i.png)');
    expect(result.links).toEqual([]);
});

test('snake_case and lone stars stay as typed', async ({ page }) => {
    const result = await render(page, 'use snake_case_names and 2 * 3 * 4 and **unclosed');
    expect(result.elements.map(e => e.tag)).toEqual(['p']);
    expect(result.text).toBe('use snake_case_names and 2 * 3 * 4 and **unclosed');
});

test('approved links open safely and show where they go', async ({ page }) => {
    const result = await render(page, 'See [the docs](https://docs.example/a?b=1) or https://www.example.com/page.');
    expect(result.links).toEqual([
        { href: 'https://docs.example/a?b=1', text: 'the docs (docs.example)', rel: 'nofollow ugc noopener noreferrer', target: '_blank' },
        { href: 'https://www.example.com/page', text: 'https://www.example.com/page', rel: 'nofollow ugc noopener noreferrer', target: '_blank' },
    ]);
    expect(result.text.endsWith('page.')).toBe(true);
});

test('a look-alike domain shows its real, punycode name', async ({ page }) => {
    const result = await render(page, '[my bank](https://еxample.com/login)');
    expect(result.links[0].href).toBe('https://xn--xample-2of.com/login');
    expect(result.links[0].text).toBe('my bank (xn--xample-2of.com)');
});

test('links wait for review as plain text, with a note', async ({ page }) => {
    const result = await render(page, 'See [the docs](https://docs.example) and https://www.example.com', { links: false, pending: true });
    expect(result.links).toEqual([]);
    expect(result.text).toBe('See [the docs](https://docs.example) and https://www.example.com');
    expect(result.note).toContain('once the team has reviewed them');
    const plain = await render(page, 'No links here', { links: false });
    expect(plain.note).toBe('');
});

test('data binding sets text and its link state', async ({ page }) => {
    const root = await mount(page, '<webui-user-text></webui-user-text>');
    const el = root.locator('webui-user-text');
    await el.evaluate(c => c.setValue({ text: '**hi** https://a.example', links: true }));
    await expect(el.locator('#text strong')).toHaveText('hi');
    await expect(el.locator('#text a')).toHaveCount(1);
    await el.evaluate(c => c.setValue('<b>plain</b>'));
    await expect(el.locator('#text')).toHaveText('<b>plain</b>');
    await expect(el.locator('#text a')).toHaveCount(0);
    expect(await el.evaluate(c => c.text)).toBe('<b>plain</b>');
});

// A preview is one formatted line for a list of posts.
async function preview(page, text) {
    const root = await mount(page, '<webui-user-text preview links></webui-user-text>');
    return await root.locator('webui-user-text').evaluate((c, text) => {
        c.setText(text);
        const box = c.shadowRoot.querySelector('#text');
        return { html: box.innerHTML, text: box.textContent, elements: [...box.querySelectorAll('*')].map(e => ({ tag: e.localName, attributes: [...e.attributes].map(a => [a.name, a.value]) })) };
    }, text);
}

test('preview shows one line with inline formatting, list items as •, and no lists, quotes, or code blocks', async ({ page }) => {
    const result = await preview(page, 'A dark theme would be **much easier** on the eyes.\n\n- Follow the *system* setting\n- Or `pick` one\n> quoted\n```\ncode()\n```');
    expect(result.html).toBe('<p>A dark theme would be <strong>much easier</strong> on the eyes. • Follow the <em>system</em> setting • Or <code>pick</code> one quoted code()</p>');
    expectSafe(result, 'a preview');
});

test('preview tidies bold, italic, and code that a cut left open, and keeps the …', async ({ page }) => {
    expect((await preview(page, 'Shown **bold** then **cut off…')).html).toBe('<p>Shown <strong>bold</strong> then cut off…</p>');
    expect((await preview(page, 'An *open italic and `open code…')).html).toBe('<p>An open italic and open code…</p>');
    // A whole post, not cut, keeps what was typed.
    expect((await preview(page, 'Typed 2 * 3 = 6 and **half')).text).toBe('Typed 2 * 3 = 6 and **half');
});

test('preview never makes links, even when its links are approved, and shows HTML as typed', async ({ page }) => {
    const result = await preview(page, 'See https://example.com and [this](https://example.com) <script>alert(1)</script>');
    expect(result.elements.filter(e => e.tag === 'a')).toEqual([]);
    expect(result.text).toBe('See https://example.com and [this](https://example.com) <script>alert(1)</script>');
});
