/**
 * @internal
 * Whether an inline element carries an explicit bidi context rather than ordinary run formatting.
 */
export function hasInlineBidiScope(element: HTMLElement): boolean {
    return !!(
        element.dir ||
        element.style.direction ||
        (element.style.unicodeBidi && element.style.unicodeBidi != 'normal')
    );
}
