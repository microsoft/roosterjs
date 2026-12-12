import type { FormatHandler } from '../FormatHandler';
import type { LegacyTableBorderFormat, SpacingFormat } from 'roosterjs-content-model-types';

const BorderCollapsed = 'collapse';
const BorderSeparate = 'separate';

/**
 * @internal
 */
export const tableSpacingFormatHandler: FormatHandler<SpacingFormat & LegacyTableBorderFormat> = {
    parse: (format, element) => {
        if (element.style.borderCollapse == BorderCollapsed) {
            format.borderCollapse = true;
        }

        if (element.style.borderCollapse == BorderSeparate) {
            format.borderSeparate = true;
        }

        if (element.style.borderCollapse != BorderCollapsed && element.style.borderSpacing) {
            format.borderSpacing = element.style.borderSpacing;
        }
    },
    apply: (format, element) => {
        if (format.borderCollapse) {
            element.style.borderCollapse = BorderCollapsed;
            element.style.borderSpacing = '0';
            element.style.boxSizing = 'border-box';
        } else if (format.borderSeparate) {
            element.style.borderCollapse = BorderSeparate;
            if (!format.cellSpacing) {
                element.style.borderSpacing = '0';
            }
            element.style.boxSizing = 'border-box';
        }

        if (!format.borderCollapse && format.borderSpacing) {
            element.style.borderSpacing = format.borderSpacing;
        }
    },
};
