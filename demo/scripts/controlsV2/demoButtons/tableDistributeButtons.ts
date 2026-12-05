import { distributeTableSize } from 'roosterjs-content-model-api';
import type { RibbonButton } from 'roosterjs-react';

/**
 * @internal
 * "Distribute columns" button on the format ribbon
 */
export const tableDistributeColumnsButton: RibbonButton<'buttonNameTableDistributeColumns'> = {
    key: 'buttonNameTableDistributeColumns',
    unlocalizedText: 'Distribute columns',
    iconName: 'TripleColumn',
    isDisabled: formatState => !formatState.isInTable,
    onClick: editor => {
        distributeTableSize(editor, 'columns');
    },
};

/**
 * @internal
 * "Distribute rows" button on the format ribbon
 */
export const tableDistributeRowsButton: RibbonButton<'buttonNameTableDistributeRows'> = {
    key: 'buttonNameTableDistributeRows',
    unlocalizedText: 'Distribute rows',
    iconName: 'DistributeDown',
    isDisabled: formatState => !formatState.isInTable,
    onClick: editor => {
        distributeTableSize(editor, 'rows');
    },
};
