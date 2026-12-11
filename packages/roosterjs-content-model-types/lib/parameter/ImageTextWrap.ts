/**
 * Specify how text should wrap around an image
 * - inline: The image is placed inline with text (display: inline). This is the default behavior
 * - squareLeft: Text wraps around the image on the left (display: inline; float: left)
 * - squareRight: Text wraps around the image on the right (display: inline; float: right)
 * - topAndBottom: The image is placed in its own line, text is above and below it (display: block)
 */
export type ImageTextWrap = 'inline' | 'squareLeft' | 'squareRight' | 'topAndBottom';
