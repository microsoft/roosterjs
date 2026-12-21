import type { FormatHandler } from '../FormatHandler';
import type { TableLayoutFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const tableLayoutFormatHandler: FormatHandler<TableLayoutFormat> = {
    parse: (format, element) => {
        const tableLayout = element.style.tableLayout;
        if (tableLayout && tableLayout != 'inherit') {
            format.tableLayout = tableLayout;
        }

        const autoFit = element.getAttribute('data-rooster-table-autofit');
        if (autoFit == 'contents' || autoFit == 'window' || autoFit == 'fixed') {
            format.tableAutoFit = autoFit;
        }
    },
    apply: (format, element) => {
        if (format.tableLayout) {
            element.style.tableLayout = format.tableLayout;
        }

        if (format.tableAutoFit) {
            element.setAttribute('data-rooster-table-autofit', format.tableAutoFit);
        }
    },
};
