import type {
    DomToModelOptionForSanitizing,
    ElementProcessor,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Table sections are consumed directly by tableProcessor, not by the general
 * element processor. Apply explicit section exclusions before importing rows.
 */
export function createPasteTableProcessor(
    options: DomToModelOptionForSanitizing,
    processor?: ElementProcessor<HTMLTableElement>
): ElementProcessor<HTMLTableElement> {
    return (group, table, context) => {
        Array.from(table.children).forEach(section => {
            const tag = section.tagName.toLowerCase();
            if (
                (tag == 'thead' || tag == 'tbody' || tag == 'tfoot') &&
                options.additionalDisallowedTags.indexOf(tag) >= 0
            ) {
                table.removeChild(section);
            }
        });
        (processor || context.defaultElementProcessors.table)?.(group, table, context);
    };
}
