import type { LineBreakValue } from '../contentModel/format/formatParts/LineBreakFormat';

/**
 * Operation-local destination evidence, never a persistent Content Model format.
 * The concrete value is snapshot-at-edit: undo/redo and HTML carry that value.
 */
export interface LineBreakReset {
    readonly value: LineBreakValue;
    readonly physicalRoot: HTMLElement;
    readonly logicalRoot: HTMLElement;
    readonly document: Document;
    readonly ownerScope: 'host-inherited' | 'consumer-provided';
    /** Recheck after consumer callbacks, before changing selected formats. */
    readonly isCurrent: () => boolean;
}
