/**
 * Explicit, non-inherited pagination constraints on their owning block or row.
 * Absence is distinct from an authored auto reset.
 *
 * Before/after belong to paragraphs, containers, and list items; inside belongs
 * to an actual table row. These values never become inherited block defaults.
 * Legacy page-break-before/after:always is represented as page, not always.
 * Structural splits retain before on the first fragment and after on the last;
 * joins retain the two outer boundaries. Character-only clear preserves them.
 *
 * The bounded vocabulary does not model columns, manual BR page breaks,
 * mso-pagination, CSS origin rollback, or Word physical pagination.
 */
export type FragmentationFormat = {
    breakBefore?: 'auto' | 'page' | 'avoid';
    breakAfter?: 'auto' | 'page' | 'avoid';
    breakInside?: 'auto' | 'avoid';
};
