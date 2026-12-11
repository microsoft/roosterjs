/**
 * Get CSS clearing for a BR, preferring valid CSS over its legacy HTML attribute.
 * @param element The line break element
 */
export function getBrClear(element: HTMLBRElement): string | undefined {
    const attribute = element.getAttribute('clear')?.toLowerCase();

    return (
        element.style.clear ||
        (attribute == 'all'
            ? 'both'
            : attribute == 'left' || attribute == 'right' || attribute == 'none'
            ? attribute
            : undefined)
    );
}
