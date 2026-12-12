/**
 * Supplied CSS hyphenation policy. Absence is ambient, not an implicit manual policy.
 * Automatic hyphenation remains dependent on the rendering engine and its dictionaries.
 */
export type HyphensValue = 'none' | 'manual' | 'auto';

/**
 * Hyphenation policy on editable content, including concrete edit-time reset snapshots.
 */
export type HyphensFormat = {
    hyphens?: HyphensValue;
};
