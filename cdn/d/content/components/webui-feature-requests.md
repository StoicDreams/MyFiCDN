<webui-page-segment elevation="10">
    The `<webui-feature-requests>` component shows a feature request board backed by [My Fidelity](https://www.myfi.ws). Visitors browse, search, and read requests. Signed-in visitors submit requests, vote once per request, comment, and report posts. Create the board on a verified domain in My Fidelity, put its key in the `key` attribute, and manage it from the Feature Requests page on www.myfi.ws. The board only answers on a domain of its company. Otherwise the component hides itself, except on localhost, a `.localhost` name, or an IP address, where My Fidelity never answers: there it shows a preview with sample requests, and a note saying why the real board isn't shown, so the page can be checked during development. The preview takes votes, requests, comments, edits, and reports (sign in with the simulated sign-in first), sends nothing, and starts again on a reload.
</webui-page-segment>

```html:A board at /feature-requests
<webui-feature-requests key="your-board-key" base="/feature-requests"></webui-feature-requests>
```

### Addresses

The board keeps everything it shows in the address, so any view can be shared and the back button works. Add the `base` path with a trailing slash, such as `/feature-requests/`, to `dynNavRoutes` in the site's `appConfig.json`, so every address under it opens the same page while the base page itself is still prerendered for search engines.

| Address | Shows |
|:---|:---|
| `/feature-requests` | The list, most votes first |
| `/feature-requests?sort=new&status=done&q=export&page=2` | The list sorted, filtered, searched, and paged |
| `/feature-requests/issue-42` | Request 42 with the team's response and its comments (`?cpage=2` for more) |
| `/feature-requests/new` | The submit form, or a sign-in link for guests |

### What visitors write

Posts are anonymous: visitors see only whether a post is theirs, and the team's posts carry a Team badge. Text is shown with [webui-user-text](/components#webui-user-text), which turns basic markdown into a few plain elements and shows anything else, HTML included, exactly as typed. Links in a post stay plain text until the board's team approves them in My Fidelity. Requests and comments can be edited for 30 minutes and deleted at any time by their author, and three reports hide a post until the team reviews it. My Fidelity enforces all of this, and limits how often one account or address can post, vote, or report.

### Attributes

| Attribute | Description |
|:---|:---|
| `key` | The board's key from My Fidelity |
| `base` | The path the board lives at. Defaults to `/feature-requests` |
| `per-page` | Requests and comments per page, up to 100. Defaults to 20 |

The component sets `state` to `loading`, `ready`, or `unavailable`, a `preview` attribute while it shows the sample board, and `view` to `list`, `item`, `new`, or `missing`. It fires `voted` and `submitted` events. Its parts (`header`, `name`, `description`, `preview`, `status`) can be styled with `::part()`.

### Source Code

<webui-code src="https://cdn.myfi.ws/webui/feature-requests.js" language="javascript" label="feature-requests.js"></webui-code>
