import { isUnsafeUrl } from 'roosterjs-content-model-dom';
import type {
    DomToModelOptionForSanitizing,
    ElementProcessor,
} from 'roosterjs-content-model-types';

let nextMapId = 0;

/**
 * @internal
 */
export function createImageMapNameMapper(
    doc: Document,
    options: Pick<DomToModelOptionForSanitizing, 'attributeSanitizers'>
): (name: string) => string | undefined {
    const names = new Map<string, string | undefined>();
    const assigned = new Set<string>();

    return name => {
        if (!name) {
            return undefined;
        }

        if (!names.has(name)) {
            let candidate: string;
            do {
                candidate = 'rooster-image-map-' + nextMapId++;
            } while (doc.getElementById(candidate) || doc.getElementsByName(candidate).length);

            const policies = options.attributeSanitizers;
            const policy = Object.prototype.hasOwnProperty.call(policies, 'name')
                ? policies.name
                : undefined;
            const value =
                typeof policy == 'function'
                    ? policy(candidate, 'MAP')
                    : policy === false
                    ? null
                    : candidate;
            const result =
                value &&
                !/[\s#]/.test(value) &&
                !isUnsafeUrl(value) &&
                !assigned.has(value) &&
                !doc.getElementById(value) &&
                !doc.getElementsByName(value).length
                    ? value
                    : undefined;
            names.set(name, result);
            if (result) {
                assigned.add(result);
            }
        }

        return names.get(name);
    };
}

/**
 * @internal
 */
export function createPasteImageProcessor(
    options: Pick<DomToModelOptionForSanitizing, 'attributeSanitizers'>,
    mapName: (name: string) => string | undefined
): ElementProcessor<HTMLImageElement> {
    return (group, element, context) => {
        const source = element.getAttribute('usemap');
        if (source !== null) {
            const policies = options.attributeSanitizers;
            const policy = Object.prototype.hasOwnProperty.call(policies, 'usemap')
                ? policies.usemap
                : undefined;
            const value =
                typeof policy == 'function'
                    ? policy(source, 'IMG')
                    : policy === false
                    ? null
                    : source;
            const name = value?.startsWith('#') && mapName(value.slice(1));
            if (name) {
                element.setAttribute('usemap', '#' + name);
            } else {
                element.removeAttribute('usemap');
            }
        }
        context.defaultElementProcessors.img?.(group, element, context);
    };
}
