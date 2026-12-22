<webui-page-segment elevation="10">
    The `<webui-site-search>` component puts a **Search** bubble on every page, for searching the whole site. Place it once in the app's shell (`index.html`), inside the title bar's `<header slot="header">`, not on a page: `webui-app` clears its main area on every page change, which would remove it. It starts in the middle of the title bar, moving over only as far as a long title or the bar's icons need, and otherwise works like [webui-page-help](/components#webui-page-help), which it is built on: clicking it opens a panel, centered on the bubble, that leaves the page usable, and both the bubble and the panel can be dragged anywhere, with the panel resizable, and where they were left is remembered.

    Typing in the panel searches the site's **search index**, a JSON file the site's publish builds from its pages (`webapp_post_build search-index`), and shows the passages that best answer it, with their page and heading, the matching words marked, and a link to the page. Words in titles and headings count most, rarer words count more than common ones, and the last word matches the start of a word while it is still being typed. It also loads a small model from `webui/search/` (about 4.4 MB, once, then cached), gives each passage a meaning vector with it, and ranks passages by meaning too, so "unique id please" finds a page about UUIDs. Word results show at once, and are shown again with meaning once the model has loaded. The index is loaded the first time the panel opens, and everything runs in the visitor's browser: nothing typed is sent anywhere.
</webui-page-segment>

<webui-side-by-side>
    ```html:Code Snippet
        <header slot="header">
            <!-- The menu button, page title, and icons -->
            <webui-site-search src="/search-index.json"></webui-site-search>
        </header>
    ```
    <webui-page-segment elevation="10">
        Look for the **Search** bubble on the title bar. This one searches a small sample index of these docs.
        <webui-site-search src="/d/content/components/webui-site-search-sample.json" storage-key="webui-site-search-demo"></webui-site-search>
    </webui-page-segment>
</webui-side-by-side>

### Attributes

| Attribute | Description |
|:---|:---|
| `src` | Where the search index is. Defaults to `/search-index.json`. |
| `label` | Text on the bubble. Defaults to `Search`. |
| `heading` | Title of the panel. Defaults to `Search`. |
| `placeholder` | Text in the empty search box, also its accessible name. Defaults to `Search this site`. |
| `storage-key` | Where the bubble's and panel's positions are saved, apart from the Help bubble's. Defaults to `webui-site-search-position`. |
| `beside` | A CSS selector for the element the bubble sits just left of on the title bar, such as `.site-nav webui-nav-link:first-child`, for a site whose title bar has a menu rather than icons. While it isn't shown, the bubble sits at the bar's right end. |

### Styling

The bubble takes the title color (`--color-title`) by default. Matched words are marked with `--color-highlight`, a tint of the title color by default. A site restyles the bubble, and the panel, from its own stylesheet through the parts `bubble` and `panel`:

```css:app.css
webui-site-search::part(bubble) {
    background-color: transparent;
    color: var(--color-title);
    border: 1px solid var(--color-title);
    border-radius: 0;
}
```

### Methods

| Method | Description |
|:---|:---|
| `search(query)` | Resolves to the best passages for the query, best first, each with `url`, `page`, `heading`, `text`, `score`, and `snippet`. |
| `open()` | Opens the search panel. |
| `close()` | Closes the search panel. |
| `isOpen()` | Whether the search panel is open. |

### The search index

```json:search-index.json
{
    "version": 1,
    "passages": [
        { "url": "/about", "page": "About", "heading": "Our story", "text": "The passage's text, as plain words." }
    ]
}
```

Each passage is a part of a page under one heading. Pages and sections that only signed-in visitors see are left out when the index is built, since anyone can read the index.

### Source Code

<webui-code src="https://cdn.myfi.ws/webui/site-search.js" language="javascript" label="site-search.js"></webui-code>
