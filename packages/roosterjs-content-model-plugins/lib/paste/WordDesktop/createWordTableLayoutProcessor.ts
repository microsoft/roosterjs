import { getStyles } from '../utils/getStyles';
import type {
    DomToModelOptionForSanitizing,
    ElementProcessor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Project Word's instance layout before measuring the table or its containing rows.
 */
export function createWordTableLayoutProcessor(
    options: Partial<
        Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>
    >,
    delegate?: ElementProcessor<HTMLTableElement>
): ElementProcessor<HTMLTableElement> {
    const processed = new WeakSet<HTMLTableElement>();

    return (group, element, context) => {
        project(element);
        element.querySelectorAll('table').forEach(project);
        (delegate === undefined ? context.defaultElementProcessors.table : delegate)?.(
            group,
            element,
            context
        );
    };

    function project(table: HTMLTableElement) {
        if (processed.has(table)) {
            return;
        }

        processed.add(table);

        const originalAuthority = table.style.tableLayout || table.style.getPropertyValue('all');
        const rawStyle = table.getAttribute('style') || '';
        const sanitizedStyle = sanitize(rawStyle, options.attributeSanitizers || {}, 'style');

        if (sanitizedStyle != rawStyle) {
            table.setAttribute('style', sanitizedStyle);
        }

        const standard = table.style.tableLayout;
        let value = standard;

        if (!value && !originalAuthority && !table.style.getPropertyValue('all')) {
            const styles = getStyles(table);
            const key = Object.keys(styles).find(
                name => name.toLowerCase() == 'mso-table-layout-alt'
            );
            const native = sanitize(
                key ? styles[key] : '',
                options.styleSanitizers || {},
                'mso-table-layout-alt'
            )
                .trim()
                .toLowerCase();

            if (native == 'auto' || native == 'fixed') {
                value = native;
            }
        }

        const validated = table.ownerDocument.createElement('table').style;
        validated.tableLayout = sanitize(value, options.styleSanitizers || {}, 'table-layout');

        if (validated.tableLayout != standard) {
            if (!standard) {
                table.setAttribute(
                    'style',
                    sanitizedStyle + ';table-layout:' + validated.tableLayout
                );
            } else {
                // CSSOM serialization drops unknown MSO declarations. Keep the raw metadata
                // for subsequent Word parsers (including exact cell spacing).
                const metadata =
                    sanitizedStyle.match(
                        /(?:^|;)\s*mso-[\w-]+\s*:(?:[^;"']|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')*/gi
                    ) || [];

                table.style.tableLayout = validated.tableLayout;
                table.setAttribute('style', table.style.cssText + ';' + metadata.join(';'));
            }
        }
    }
}

function sanitize(
    value: string,
    sanitizers: Readonly<Record<string, ValueSanitizer>>,
    name: string
): string {
    const sanitizer = Object.prototype.hasOwnProperty.call(sanitizers, name)
        ? sanitizers[name]
        : undefined;

    return !value || sanitizer === false
        ? ''
        : typeof sanitizer == 'function'
        ? sanitizer(value, 'table') || ''
        : value;
}
