<webui-page-segment elevation="10">
    The `<webui-user-text>` component shows text that visitors wrote, such as posts and comments, safely. It understands a little markdown and nothing else: it never reads text as HTML, so a `<script>` or an `<img onerror>` in a post shows as the characters typed and never runs. Page placeholders and `data-` attributes in the text are left alone too, because it draws into its own shadow root. Give it text from script, never in the page's markup, where the page's own markdown would read it first.
</webui-page-segment>

```javascript:Showing a post
const text = webui.create('webui-user-text');
text.setText(post.body, { links: post.linksApproved, pending: !post.linksApproved });
```

### What it shows

| Typed | Shown as |
|:---|:---|
| `**bold**`, `*italic*`, `_italic_` | Bold and italic |
| `` `code` `` and ```` ``` ```` fences | Code |
| `- item`, `1. item` | Lists |
| `> quote` | A quote |
| A blank line | A new paragraph. Other line breaks are kept |
| `[text](https://...)`, `https://...` | Links, only with `links`: they open in a new tab with `rel="nofollow ugc noopener noreferrer"`, and always show their real domain, in punycode for look-alike letters |
| Headings, tables, images, HTML, and anything else | Exactly as typed |

A link only works when its address is `https` or `http`, has a domain, and has no user name or password in it. Images are never shown, so a post can't tell anyone who read it.

### Attributes and methods

| | Description |
|:---|:---|
| `setText(text, options)` | Shows the text. `options.links` lets its links work, and `options.pending` shows a note that they wait for review |
| `setValue(value)` | For `data-subscribe`: text, or `{ text, links, pending }` |
| `text` | The text shown |
| `links`, `pending` | The same as the options, as flags |
| `preview` | One line for a list of posts, such as a feature request board's: inline formatting only, list items start with •, links never work, and bold, italic, or code left open where a long post was cut is tidied away |

Its parts (`text`, `note`) can be styled with `::part()`.

### Source Code

<webui-code src="https://cdn.myfi.ws/webui/user-text.js" language="javascript" label="user-text.js"></webui-code>
