import type { LineBreakValue } from 'roosterjs-content-model-types';

/**
 * Normalize a supported scalar, never infer a policy from absence.
 */
export function normalizeLineBreak(value: string | null | undefined): LineBreakValue | undefined {
    switch (value?.trim().toLowerCase()) {
        case 'auto':
        case 'normal':
        case 'loose':
        case 'strict':
        case 'anywhere':
        case 'after-white-space':
            return value.trim().toLowerCase() as LineBreakValue;
    }
}

/**
 * The two CSSOM entries share semantics, not storage. Importance precedes order.
 * CSS-wide inheritance is resolved by the caller's supplied-format context.
 */
export function readLineBreak(style: CSSStyleDeclaration): string | undefined {
    const property = getLineBreakProperty(style);
    return property ? style.getPropertyValue(property) : undefined;
}

/**
 * Find the winning owned declaration, without treating aliases as one CSSOM slot.
 */
export function getLineBreakProperty(style: CSSStyleDeclaration): string | undefined {
    let winner: string | undefined;
    let important = false;
    for (let i = 0; i < style.length; i++) {
        const property = style.item(i);
        if (property == 'line-break' || property == '-webkit-line-break') {
            const priority = style.getPropertyPriority(property) == 'important';
            if (!important || priority) {
                winner = property;
                important = priority;
            }
        }
    }
    return winner;
}

/**
 * The canonical default applier owns both encodings, including stale General CSS.
 */
export function writeLineBreak(style: CSSStyleDeclaration, value?: LineBreakValue) {
    style.removeProperty('line-break');
    style.removeProperty('-webkit-line-break');
    if (value) {
        style.setProperty(
            value == 'after-white-space' ? '-webkit-line-break' : 'line-break',
            value
        );
    }
}
