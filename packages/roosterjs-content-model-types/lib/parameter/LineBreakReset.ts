import type { LineBreakValue } from '../contentModel/format/formatParts/LineBreakFormat';
import type { InheritedFormatReset } from './InheritedFormatReset';

/**
 * Operation-local destination evidence, never a persistent Content Model format.
 * The concrete value is snapshot-at-edit: undo/redo and HTML carry that value.
 */
export type LineBreakReset = InheritedFormatReset<LineBreakValue>;
