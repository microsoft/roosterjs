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

// The characters Playwright's code names stand for, so Control+KeyB reads like Control+b.
const CODE_CHARACTERS = {
    Backquote: '`',
    Backslash: '\\',
    BracketLeft: '[',
    BracketRight: ']',
    Comma: ',',
    Equal: '=',
    Minus: '-',
    Period: '.',
    Quote: "'",
    Semicolon: ';',
    Slash: '/',
    Space: ' ',
};

/**
 * What a key does on a Mac when it acts differently there, or null. On macOS, Playwright sends
 * many keys as the Mac's own editing commands (macEditingCommands in playwright-core, checked in
 * 1.65.1), some get none, and the editor's own shortcuts take Cmd, so these keys don't do there
 * what they do on Windows and Linux, where CI and the Copilot cloud agent run. Modifiers can come
 * in any order, and a key can be named by its code, such as KeyB.
 */
function macKeyProblem(key) {
    const parts = String(key).split('+');
    const name = parts.pop();
    const shift = parts.includes('Shift');
    const modifiers = parts
        .filter(part => part != 'Shift')
        .sort()
        .join('+');
    const select = shift ? 'selects' : 'moves';
    const and = shift ? 'AndModifySelection' : '';
    const side = { ArrowLeft: 'start', ArrowUp: 'start', Home: 'start' }[name] || 'end';
    const char = characterOf(name);
    const isArrow = (...names) => names.includes(name);

    if (!modifiers) {
        if (isArrow('Home', 'End')) {
            return shift
                ? `selects to the ${side} of the whole document (moveTo${
                      side == 'start' ? 'Beginning' : 'End'
                  }OfDocumentAndModifySelection), not of the line`
                : `scrolls to the ${side == 'start' ? 'top' : 'bottom'} (scrollTo${
                      side == 'start' ? 'Beginning' : 'End'
                  }OfDocument), and the caret doesn't move`;
        } else if (!shift && isArrow('PageUp', 'PageDown')) {
            return `scrolls a page (scrollPage${name.slice(4)}), and the caret doesn't move`;
        } else if (shift && name == 'Delete') {
            return 'deletes the next character (deleteForward) instead of cutting';
        }
    } else if (modifiers == 'ControlOrMeta') {
        if (isArrow('Home', 'End')) {
            return `becomes Cmd+${name}, which does nothing`;
        } else if (name == 'Delete') {
            return 'becomes Cmd+Delete, which deletes one character, not a word';
        } else if (isArrow('ArrowLeft', 'ArrowRight')) {
            return `becomes Cmd+${name}, which ${select} to the ${side} of the line (moveTo${
                side == 'start' ? 'Left' : 'Right'
            }EndOfLine${and}), not a word`;
        } else if (isArrow('ArrowUp', 'ArrowDown')) {
            return `becomes Cmd+${name}, which ${select} to the ${side} of the document (moveTo${
                side == 'start' ? 'Beginning' : 'End'
            }OfDocument${and})`;
        } else if (name == 'Backspace') {
            return 'becomes Cmd+Backspace, which deletes everything before the caret in its paragraph, not a word';
        }
    } else if (modifiers == 'Control') {
        if (isArrow('Home', 'End')) {
            return "does nothing: Playwright has no Mac command for it, and it isn't one of the editor's keys";
        } else if (name == 'Backspace' || name == 'Delete') {
            return 'deletes one character, not a word: the editor deletes a word with Option there';
        } else if (isArrow('ArrowLeft', 'ArrowRight')) {
            return `${select} to the ${side} of the line (moveTo${
                side == 'start' ? 'Left' : 'Right'
            }EndOfLine${and}), not a word`;
        } else if (isArrow('ArrowUp', 'ArrowDown')) {
            return `scrolls a page (scrollPage${name.slice(5)}), and the caret doesn't move`;
        }
    } else if (modifiers == 'Alt') {
        if (name == 'Backspace' || name == 'Delete') {
            return `deletes the word ${
                name == 'Backspace' ? 'before' : 'after'
            } the caret, as the editor does with Option there, not one character`;
        } else if (isArrow('ArrowLeft', 'ArrowRight')) {
            return `${select} a word (moveWord${name.slice(5)}${and})`;
        } else if (isArrow('ArrowUp', 'ArrowDown')) {
            return `${select} to the ${side} of the paragraph`;
        } else if (isArrow('PageUp', 'PageDown')) {
            return `moves the caret a page (${name == 'PageUp' ? 'pageUp' : 'pageDown'})`;
        }
    }

    // Control with a character, alone or with Alt, is the Mac's own shortcut, such as Control+A
    // for the start of the paragraph, or nothing; the editor's shortcuts take Cmd there.
    if ((modifiers == 'Control' || modifiers == 'Alt+Control') && char) {
        return "is a Mac's own Control shortcut, or nothing, not the editor's, whose shortcuts take Cmd there, so write ControlOrMeta for Control";
    }

    return null;
}

/**
 * The character a key name stands for, such as "b" for b or KeyB, or null for a key that isn't
 * one, such as Enter.
 */
function characterOf(name) {
    const code = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(name);

    return Array.from(name).length == 1
        ? name
        : code
        ? (code[1] || code[2]).toLowerCase()
        : CODE_CHARACTERS[name] || null;
}

/**
 * A warning for each key step's key that acts differently on a Mac (see macKeyProblem), as
 * [{ level: 'warning', text }], like a sample's warnings. name(index) names the step. On a Mac, a
 * step that presses one is blocked.
 */
function macKeyWarnings(steps, name = index => `Step ${index + 1}`) {
    const warnings = [];

    steps.forEach((step, index) => {
        [].concat(step.key || []).forEach(key => {
            const problem = macKeyProblem(key);

            if (problem) {
                warnings.push({
                    level: 'warning',
                    text: `${name(
                        index
                    )} presses ${key}, which on a Mac ${problem}. That's not what it does on Windows and Linux, where CI and the Copilot cloud agent run, so on a Mac the step is blocked. Plain arrow keys, with or without Shift, and clicks act the same everywhere.`,
                });
            }
        });
    });

    return warnings;
}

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

module.exports = {
    normalizeSteps,
    normalizeTarget,
    describeTarget,
    describeStep,
    characterOf,
    macKeyProblem,
    macKeyWarnings,
};
