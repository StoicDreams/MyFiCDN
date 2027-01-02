
<webui-page-segment elevation="10">
    Web UI supports developers creating custom web components that can be used in their applications. Custom web components will load from your website's `/wc` folder.
</webui-page-segment>

## Templates for Custom Web UI Components

```javascript:template.js - Custom Web Component
    "use strict"
    {
        webui.define("app-template", {
            content: true,
            watchVisibility: false,
            isInput: false,
            preload: '',
            constructor() {
                const t = this;
            },
            props: {
                'sample': {
                    get() { return this._sample; },
                    set(v) { this._sample = v; }
                }
            },
            flags: [],
            attr: ['height', 'max-height'],
            attrChanged(property, value) {
                const t = this;
                switch (property) {
                    case 'height':
                        t.style.height = webui.pxIfNumber(value);
                        break;
                    case 'maxHeight':
                        t.style.maxHeight = webui.pxIfNumber(value);
                        break;
                }
            },
            connected() {
                const t = this;
                t.setupComponent();
            },
            disconnected() {
                const t = this;
            },
            reconnected() {
                const t = this;
            },
            setupComponent() {
                const t = this;
            },
        });
    }
```

```javascript:shadow-template.js - With Shadow DOM
    "use strict"
    {
        webui.define("app-shadow-template", {
            content: true,
            watchVisibility: false,
            isInput: false,
            preload: '',
            constructor(){
                const t = this;
                t._slotMain = t.template.querySelector('slot:not([name])');
                t._slotSomething = t.template.querySelector('slot[name="something"]');
            },
            props: {
                'sample': {
                    get() { return this._sample; },
                    set(v) { this._sample = v; }
                }
            },
            flags: [],
            attr: ['height', 'max-height'],
            attrChanged(property, value) {
                const t = this;
                switch (property) {
                    case 'height':
                        t.style.height = webui.pxIfNumber(value);
                        break;
                    case 'maxHeight':
                        t.style.maxHeight = webui.pxIfNumber(value);
                        break;
                }
            },
            connected() {
                const t = this;
                t.setupComponent();
            },
            disconnected() {
                const t = this;
            },
            reconnected() {
                const t = this;
            },
            setupComponent() {
                const t = this;
            },
            shadowTemplate: `
    <slot></slot>
    <slot name="something"></slot>
    <style type="text/css">
    :host {
    display:block;
    padding:var(--padding);
    border-radius:var(--corners);
    background-color:var(--theme-color);
    color:var(--theme-color-offset);
    }
    button:focus-visible {
    outline:var(--focus-outline);
    outline-offset:var(--focus-offset);
    }
    </style>
    `
        });
    }
```

## Styling Shadow DOM

The Web UI stylesheet does not reach inside a component's shadow DOM, but CSS variables do, because they inherit through it. Style shadow DOM with the variables below so components follow the site's theme. Content that should look like the rest of the page, such as markdown or forms, belongs in a `<slot>`, where page styles apply.

The `linkCss` option, which added the whole stylesheet to every instance, is deprecated.

| Variable | Use |
| :--- | :--- |
| `--theme-color`, `--theme-color-offset` | Background and text of the current theme. A `theme` attribute sets them. |
| `--color-{name}`, `--color-{name}-offset` | Theme colors: `title`, `primary`, `secondary`, `tertiary`, `info`, `success`, `warning`, `danger`, `active`, `inactive` (gray, for the choices not selected), `button`, `action`, `footer`, `background`. |
| `--font-family`, `--font-family-mono`, `--font-family-emoji` | Text, code, and emoji fonts. |
| `--font-size-small`, `--font-size-label`, `--min-font-size` | Smaller text that stays readable. |
| `--padding`, `--button-padding` | Spacing. |
| `--corners`, `--corners-small`, `--corners-round` | Corner radius for panels and buttons, a smaller one for fields and inline code, and the radius for round buttons and badges. |
| `--color-header`, `--color-header-offset` | The page header: a blend of the title color, darker by default. Sites keep their title color and set this to blend it more or less. |
| `--color-heading` | Page heading text, the title color adjusted to read on the background. |
| `--color-surface`, `--color-surface-raised`, `--color-surface-offset` | Panels a shade off the page, such as cards, quotes, and table headers. |
| `--color-field`, `--color-field-offset` | Where visitors type. |
| `--color-invalid` | The outline of a field that is missing or has something wrong. |
| `--color-line`, `--color-line-strong` | Borders and dividers. |
| `--color-muted`, `--color-link`, `--color-hover` | Secondary text, links in running text, and the highlight behind hovered items. |
| `--color-highlight` | Behind matched words in search results. |
| `--focus-outline`, `--focus-offset`, `--color-focus` | The keyboard focus ring. |
| `--color-backdrop`, `--backdrop-blur` | Behind dialogs and panels. |
| `--color-overlay`, `--color-overlay-offset` | Controls drawn over images and video. |
| `--color-scrollbar`, `--color-scrollbar-thumb` | Scrollbar track and thumb. Unset, they are drawn from the text color of what they scroll, so they show on any theme. |
| `--shadow-raised`, `--shadow-popup`, `--shadow-float`, `--shadow-panel` | Shadows for buttons, menus, floating buttons, and panels. |
| `--elevation-{0-25}` | The same shadows as the `elevation` attribute. |
| `--color-code`, `--color-code-background`, `--color-code-muted` | Code and diff views. |
| `--color-diff-added`, `--color-diff-removed` | Added and removed lines. |
| `--color-paper`, `--color-paper-offset` | Writing areas. |
| `--fill-accent` | A color or gradient for accent text, such as the number in `webui-stat`. Set a gradient here to give accents a stylized look. |
| `--main-transition`, `--transition-speed`, `--transition-fast` | Animation timing. |
| `--font-family-display`, `--heading-transform`, `--heading-spacing` | A theme's font for `h1` to `h4`, and whether headings are drawn in capitals (`uppercase`) and how far apart their letters are. |
| `--heading-color`, `--heading-fill`, `--heading-clip`, `--heading-shadow`, `--heading-decoration`, `--heading-rule` | How section headings (`h2`, `h3`) in content are drawn: their color, a background image or gradient (drawn through the text when `--heading-clip` is `text` and the color `transparent`), a glow or shadow, an underline, and the color of the line under `h2`. |
| `--heading-mark`, `--heading-mark-content` | An image beside each `h2`, shown when `--heading-mark-content` is `""`. |
| `--segment-background`, `--segment-image`, `--segment-border`, `--segment-radius`, `--segment-shadow`, `--segment-clip`, `--segment-filter` | How `webui-page-segment` panels look: background, a background image, border, corners, shadow, a `clip-path` shape, and a `backdrop-filter`. A segment with a `theme` attribute keeps its theme's color. |

A site changes any of these in its own CSS, on `:root` or on a single element. A theme that sets the heading and segment variables on `:root[data-theme="name"]` reaches content inside components' shadow roots too, where its own selectors would not. Web UI's rules for them are as weak as a plain element rule, so a site's own heading and segment styles still win.

<webui-restrict-to-role role="1073741824" class="content">
    <template slot="valid">
        ## Templates for Web UI Components
        ```javascript:template.js - Custom Web Component
            /*!
            * Web UI  - https://webui.stoicdreams.com
            * .
            * Authored by Erik Gassler - Stoic Dreams
            * Copyright © 2025 Stoic Dreams - https://www.stoicdreams.com
            * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
            */
            "use strict"
            {
                webui.define("webui-template", {
                    content: true,
                    watchVisibility: false,
                    isInput: false,
                    preload: '',
                    constructor() {
                        const t = this;
                    },
                    props: {
                        'sample': {
                            get() { return this._sample; },
                            set(v) { this._sample = v; }
                        }
                    },
                    flags: [],
                    attr: ['height', 'max-height'],
                    attrChanged(property, value) {
                        const t = this;
                        switch (property) {
                            case 'height':
                                t.style.height = webui.pxIfNumber(value);
                                break;
                            case 'maxHeight':
                                t.style.maxHeight = webui.pxIfNumber(value);
                                break;
                        }
                    },
                    connected() {
                        const t = this;
                        t.setupComponent();
                    },
                    disconnected() {
                        const t = this;
                    },
                    reconnected() {
                        const t = this;
                    },
                    setupComponent() {
                        const t = this;
                    },
                });
            }
        ```

        ```javascript:shadow-template.js - With Shadow DOM
            /*!
            * Web UI  - https://webui.stoicdreams.com
            * .
            * Authored by Erik Gassler - Stoic Dreams
            * Copyright © 2025 Stoic Dreams - https://www.stoicdreams.com
            * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
            */
            "use strict"
            {
                webui.define("webui-shadow-template", {
                    content: true,
                            watchVisibility: false,
                    isInput: false,
                    preload: '',
                    constructor() {
                        const t = this;
                        t._slotMain = t.template.querySelector('slot:not([name])');
                        t._slotSomething = t.template.querySelector('slot[name="something"]');
                    },
                    props: {
                        'sample': {
                            get() { return this._sample; },
                            set(v) { this._sample = v; }
                        }
                    },
                    flags: [],
                    attr: ['height', 'max-height'],
                    attrChanged(property, value) {
                        const t = this;
                        switch (property) {
                            case 'height':
                                t.style.height = webui.pxIfNumber(value);
                                break;
                            case 'maxHeight':
                                t.style.maxHeight = webui.pxIfNumber(value);
                                break;
                        }
                    },
                    connected() {
                        const t = this;
                        t.setupComponent();
                    },
                    disconnected() {
                        const t = this;
                    },
                    reconnected() {
                        const t = this;
                    },
                    setupComponent() {
                        const t = this;
                    },
                    shadowTemplate: `
            <slot></slot>
            <slot name="something"></slot>
            <style type="text/css">
            :host {
            }
            </style>
            `
                });
            }

        ```
    </template>
</webui-restrict-to-role>
