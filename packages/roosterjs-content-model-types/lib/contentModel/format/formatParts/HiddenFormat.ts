/**
 * Visibility of a flattened inline run.
 */
export type HiddenFormat = {
    /**
     * The run is inside an inline display:none subtree. Unlike an arbitrary
     * display value, this remains effective when nested inline elements flatten.
     * Hidden elements are parsed when processNonVisibleElements is enabled.
     */
    isHidden?: boolean;
};
