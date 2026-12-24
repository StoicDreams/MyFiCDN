<webui-page-segment elevation="10">
    The `<webui-share>` component is a button for sharing a page on social media. On phones and tablets it opens the device's own share sheet, which lists the person's apps, such as Facebook, Instagram, and Messages. On computers it copies the link to the clipboard, says so, and opens a menu with Facebook, X, Reddit, WhatsApp, Bluesky, Copy Link, and Save Picture.

    It shares the page it's on unless `url`, `heading` (its title), or `text` say otherwise. `image` is the address of a picture to share with it, `label` changes the button's text, and `compact` shows only its icon. Style the button with `::part(button)`. Nothing is loaded from any social site until someone picks one.

    Instagram has no web address for sharing, so a picture is needed for it: people pick Instagram in their phone's share sheet, or save the picture and add it to a post.
</webui-page-segment>

<webui-side-by-side>
    ```html:Code Snippet
        <webui-share text="Look at this component"></webui-share>
    ```
    <webui-page-segment elevation="10">
        <webui-share text="Look at this component"></webui-share>
    </webui-page-segment>
</webui-side-by-side>

### A picture made when it's shared

Set `getPicture` to a function that gives a `File`, or a promise of one.

```javascript:Code Snippet
    share.getPicture = async () => new File([await drawResult()], 'my-result.png', { type: 'image/png' });
```

### Source Code

<webui-code src="https://cdn.myfi.ws/webui/share.js" language="javascript" label="share.js"></webui-code>
