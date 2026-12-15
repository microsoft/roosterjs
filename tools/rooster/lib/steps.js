'use strict';

const { UsageError } = require('./common');

// What a step can do, like a user: click one element, press keys, type text, or drag the mouse
// from one element to another, such as across table cells to select them.
const STEP_ACTIONS = ['click', 'key', 'type', 'drag'];

// The ways to name one element: its visible text, its exact title, its exact accessible label
// (aria-label: the ribbon's buttons show only an icon), a CSS selector on the page, or a table cell
// in the editor as [<row>, <cell>]: the row's index in the table and the cell's index in that row,
// from 0, as the DOM has them, so a merged cell counts once.
const TARGET_KINDS = ['text', 'title', 'label', 'selector', 'cell'];

/**
 * Check a scenario's steps and return them as given. Anything unknown is an error, so a typo
 * can't quietly skip a step.
 */
function normalizeSteps(steps, origin) {
    if (!Array.isArray(steps) || !steps.length) {
        throw new UsageError(`${origin}: steps must be a list of at least one step.`);
    }

    return steps.map((step, index) => {
        const where = `${origin}, step ${index + 1}`;
        const keys = step && typeof step == 'object' ? Object.keys(step) : [];

        if (keys.length != 1 || !STEP_ACTIONS.includes(keys[0])) {
            throw new UsageError(
                `${where}: a step is one of { "click": <target> }, { "key": "<key>" | ["<key>", ...] }, { "type": "<text>" }, or { "drag": { "from": <target>, "to": <target> } }.`
            );
        }

        switch (keys[0]) {
            case 'click':
                normalizeTarget(step.click, `${where}, click`);
                break;
            case 'key': {
                const list = Array.isArray(step.key) ? step.key : [step.key];

                if (!list.length || !list.every(key => typeof key == 'string' && key)) {
                    throw new UsageError(`${where}: key is a key name, or a list of them.`);
                }
                break;
            }
            case 'type':
                if (typeof step.type != 'string' || !step.type) {
                    throw new UsageError(`${where}: type is the text to type.`);
                }
                break;
            default: {
                const drag = step.drag;
                const dragKeys = drag && typeof drag == 'object' ? Object.keys(drag).sort() : [];

                if (dragKeys.join() != 'from,to') {
                    throw new UsageError(`${where}: drag is { "from": <target>, "to": <target> }.`);
                }
                normalizeTarget(drag.from, `${where}, drag from`);
                normalizeTarget(drag.to, `${where}, drag to`);
            }
        }

        return step;
    });
}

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

function describeStep(step) {
    if (step.click) {
        return `click ${describeTarget(step.click)}`;
    } else if (step.key !== undefined) {
        return `press ${[].concat(step.key).join(', ')}`;
    } else if (step.type !== undefined) {
        return `type "${step.type}"`;
    }

    return `drag from ${describeTarget(step.drag.from)} to ${describeTarget(step.drag.to)}`;
}

module.exports = { normalizeSteps, normalizeTarget, describeTarget, describeStep };
