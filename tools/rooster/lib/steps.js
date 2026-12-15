'use strict';

const { UsageError } = require('./common');

// The ways to name one element: its visible text, its exact title, its exact accessible label
// (aria-label: the ribbon's buttons show only an icon), a CSS selector on the page, or a table cell
// in the editor as [<row>, <cell>]: the row's index in the table and the cell's index in that row,
// from 0, as the DOM has them, so a merged cell counts once.
const TARGET_KINDS = ['text', 'title', 'label', 'selector', 'cell'];

/**
 * Check one target: exactly one of text, title, label, selector, or cell, plus nth for the first
 * four (which match to pick when several do) or table for a cell (which table in the editor, from
 * 0).
 */
function normalizeTarget(target, where) {
    const keys = target && typeof target == 'object' ? Object.keys(target) : [];
    const kinds = keys.filter(key => TARGET_KINDS.includes(key));
    const extra = kinds[0] == 'cell' ? 'table' : 'nth';
    const unknown = keys.filter(key => !TARGET_KINDS.includes(key) && key != extra);
    const isIndex = value => Number.isInteger(value) && value >= 0;

    if (kinds.length != 1 || unknown.length) {
        throw new UsageError(
            `${where}: a target is one of { "text": ... }, { "title": ... }, { "label": ... }, or { "selector": ... }, each with an optional "nth", or { "cell": [<row>, <cell>] } with an optional "table".`
        );
    } else if (kinds[0] == 'cell') {
        if (!Array.isArray(target.cell) || target.cell.length != 2 || !target.cell.every(isIndex)) {
            throw new UsageError(
                `${where}: cell is [<row>, <cell>]: the row's index in the table and the cell's index in that row, whole numbers from 0, as the DOM has them.`
            );
        }
    } else if (typeof target[kinds[0]] != 'string' || !target[kinds[0]]) {
        throw new UsageError(`${where}: ${kinds[0]} is a string.`);
    }

    if (target[extra] !== undefined && !isIndex(target[extra])) {
        throw new UsageError(`${where}: ${extra} is a whole number from 0.`);
    }

    return target;
}

function describeTarget(target) {
    if (target.cell) {
        const [row, cell] = target.cell;
        return `cell ${cell} of row ${row}${target.table ? ` in table ${target.table}` : ''}`;
    }

    const label =
        target.text !== undefined
            ? `the text "${target.text}"`
            : target.title !== undefined
            ? `the title "${target.title}"`
            : target.label !== undefined
            ? `the label "${target.label}"`
            : target.selector;

    return target.nth !== undefined ? `${label} (match ${target.nth})` : label;
}

module.exports = { normalizeTarget, describeTarget };
