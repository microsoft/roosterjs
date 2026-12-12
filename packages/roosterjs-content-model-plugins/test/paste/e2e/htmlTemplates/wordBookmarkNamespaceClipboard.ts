import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic ordinary Word bookmarks and local hyperlink fields.
 * Not a native clipboard capture or an MSO bookmark-continuation recovery fixture.
 */
export const wordBookmarkNamespaceClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->
<p>Bookmark start guard</p>
<p><a href="#DesktopTopic">Pasted local link</a></p>
<p><a name="DesktopTopic">Pasted target</a></p>
<p><a name="DesktopTopic_1">Reserved source alias</a></p>
<p><a href="#ExistingOnly">Outside-paste target link</a></p>
<p><a href="https://example.test/doc#DesktopTopic">External control</a></p>
<p>Bookmark end guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
