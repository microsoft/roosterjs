'use strict';

const { UsageError } = require('./common');

// The ways a step can click one element, as Playwright's click options, and the session's click
// switch for each kind but a plain click.
const CLICKS = {
    click: {},
    doubleClick: { clickCount: 2 },
    tripleClick: { clickCount: 3 },
    rightClick: { button: 'right' },
};
const CLICK_SWITCHES = { double: 'doubleClick', triple: 'tripleClick', right: 'rightClick' };

// The keys a click or a drag can hold down ("with"), as Playwright names them.
const HELD_KEYS = ['Alt', 'Control', 'ControlOrMeta', 'Meta', 'Shift'];

// The longest a click or a drag can hold the mouse button down ("hold"), in ms: a click before it
// lets go, well inside its 5 s timeout, and a drag before it moves. Of the clicks, only a single
// click can hold: Playwright would wait as long between a double-click's presses.
const MAX_HOLD = 2000;

// What a Mac warning adds after what a key or a held key does there (see macKeyWarnings).
const MAC_ELSEWHERE =
    "That's not what it does on Windows and Linux, where CI and the Copilot cloud agent run, so on a Mac the step is blocked.";

// What a step can do, like a user: click one element (see CLICKS), hover over one, press keys,
// type text, drag the mouse, such as across table cells to select them, choose an option in a
// <select>, pick a file in the file picker the step before opened, or put a clipboard sample on
// the clipboard without pasting it, like a copy in another app.
const STEP_ACTIONS = [
    ...Object.keys(CLICKS),
    'hover',
    'key',
    'type',
    'drag',
    'select',
    'file',
    'clipboard',
];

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
        } else if (shift && name == 'F10') {
            // Chromium opens a context menu for Shift+F10 only outside macOS, and for the
            // ContextMenu key everywhere since M147 (web_frame_widget_impl.cc, 268c876c).
            return 'opens no context menu, so press ContextMenu or right-click instead (a rightClick step, or click --right)';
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
 * What holding keys during a click or a drag (its "with", such as "Control+Shift") does on a Mac
 * when it acts differently there, as { problem, advice }, or null. There, a press with Control
 * held opens a context menu, as a right-click does (HandleMouseDown in Chromium's
 * web_frame_widget_impl.cc), so a click or a drag that holds it is blocked. And the editor takes
 * Cmd where Windows and Linux take Ctrl to click (HyperlinkPlugin's isCtrlOrMetaPressed), so a
 * click holds ControlOrMeta for the editor's Ctrl+click. Where a drag drops, the copy key depends
 * on who takes the drop, which rooster sees only after it (see macDropProblem).
 */
function macHeldKeyProblem(keys, { drag = false } = {}) {
    const held = keys ? keys.split('+') : [];

    if (held.includes('Control')) {
        return {
            problem: `also opens a context menu, as a right-click does${
                drag ? '' : ', and the editor takes Cmd for Ctrl there'
            }`,
            advice: 'Hold ControlOrMeta instead, which is Cmd on a Mac.',
        };
    } else if (held.includes('Meta') && !drag) {
        return {
            problem:
                "is Cmd, which the editor takes for Ctrl there, such as to open a link, where on Windows and Linux it's the Windows key",
            advice: "Hold ControlOrMeta for the editor's Ctrl+click everywhere.",
        };
    }

    return null;
}

/**
 * What holding keys during a drag does on a Mac when the page left its drop to the browser, as {
 * problem, advice }, or null. The browser copies the dragged text with Option on a Mac and with
 * Ctrl elsewhere (DragController::IsCopyKeyDown in Chromium's drag_controller.cc), so a drag that
 * holds ControlOrMeta, which is Cmd on a Mac, or Alt copies on one and moves on the other. A drop
 * the page takes with preventDefault skips that rule (DragController::PerformDrop), as the
 * editor's own drop does (handleDroppedInternalContent), which copies with Ctrl or Cmd
 * everywhere. Control is blocked on a Mac before the drag (see macHeldKeyProblem).
 */
function macDropProblem(keys) {
    const held = keys ? keys.split('+') : [];
    const copiesOnMac = held.includes('Alt');

    if (held.includes('Control') || held.includes('ControlOrMeta') == copiesOnMac) {
        return null;
    }

    return {
        problem: `${
            copiesOnMac ? 'copies' : 'moves'
        } what it drags, since the page left this drop to the browser, which copies with Option there, not Ctrl`,
        advice:
            "The editor's own drop copies with Ctrl or Cmd everywhere: it takes a drop inside the editor while HandleDropInternalContent is on, as the demo starts.",
    };
}

/**
 * The warning for a step, called name, that holds keys acting differently on a Mac, from the
 * { problem, advice } that macHeldKeyProblem or macDropProblem found, as { level, text }.
 */
function macHeldWarning(name, held, { problem, advice }) {
    return {
        level: 'warning',
        text: `${name} holds ${held}, which on a Mac ${problem}. ${MAC_ELSEWHERE} ${advice}`,
    };
}

/**
 * A warning for each key step's key, and each click or drag's held key, that acts differently on
 * a Mac (see macKeyProblem and macHeldKeyProblem), as [{ level: 'warning', text }], like a
 * sample's warnings. name(index) names the step. On a Mac, a step that presses or holds one is
 * blocked. A drag whose drop the browser takes warns after it (see macDropProblem).
 */
function macKeyWarnings(steps, name = index => `Step ${index + 1}`) {
    const warnings = [];

    steps.forEach((step, index) => {
        const action = Object.keys(step)[0];
        const held = CLICKS[action]
            ? step[action].with
            : action == 'drag'
            ? step.drag.with
            : undefined;
        const heldProblem = macHeldKeyProblem(held, { drag: action == 'drag' });

        [].concat(step.key || []).forEach(key => {
            const problem = macKeyProblem(key);

            if (problem) {
                warnings.push({
                    level: 'warning',
                    text: `${name(
                        index
                    )} presses ${key}, which on a Mac ${problem}. ${MAC_ELSEWHERE} Plain arrow keys, with or without Shift, and plain clicks act the same everywhere.`,
                });
            }
        });

        if (heldProblem) {
            warnings.push(macHeldWarning(name(index), held, heldProblem));
        }
    });

    return warnings;
}

/**
 * Check a scenario's steps and return them as given. Anything unknown is an error, so a typo
 * can't quietly skip a step. A file or clipboard step names a file relative to the scenario,
 * which loadScenario checks.
 */
function normalizeSteps(steps, origin) {
    if (!Array.isArray(steps) || !steps.length) {
        throw new UsageError(`${origin}: steps must be a list of at least one step.`);
    }

    return steps.map((step, index) => {
        const where = `${origin}, step ${index + 1}`;
        const keys = step && typeof step == 'object' ? Object.keys(step) : [];
        const action = keys[0];

        if (keys.length != 1 || !STEP_ACTIONS.includes(action)) {
            throw new UsageError(
                `${where}: a step is one of { "click": <target> } (or "doubleClick", "tripleClick", "rightClick"), { "hover": <target> }, { "key": "<key>" | ["<key>", ...] }, { "type": "<text>" }, { "drag": { "from": <target>, "to": <target> | "by": [<x>, <y>] } }, { "select": { "in": <target>, "option": "<text>" } }, { "file": "<file>" }, or { "clipboard": "<clipboard sample>" }.`
            );
        }

        if (CLICKS[action] || action == 'hover') {
            normalizeTarget(step[action], `${where}, ${action}`, {
                point: true,
                click: CLICKS[action] ? action : null,
            });
        } else if (action == 'key') {
            const list = Array.isArray(step.key) ? step.key : [step.key];

            if (!list.length || !list.every(key => typeof key == 'string' && key)) {
                throw new UsageError(`${where}: key is a key name, or a list of them.`);
            }
        } else if (action == 'type') {
            if (typeof step.type != 'string' || !step.type) {
                throw new UsageError(`${where}: type is the text to type.`);
            }
        } else if (action == 'drag') {
            const drag = step.drag;
            const dragKeys =
                drag && typeof drag == 'object'
                    ? Object.keys(drag)
                          .filter(key => key != 'with' && key != 'hold')
                          .sort()
                    : [];

            if (dragKeys.join() != 'from,to' && dragKeys.join() != 'by,from') {
                throw new UsageError(
                    `${where}: drag is { "from": <target>, "to": <target> }, or { "from": <target>, "by": [<x>, <y>] }, with an optional "with": "<keys to hold>" and "hold": <ms>.`
                );
            }
            normalizeTarget(drag.from, `${where}, drag from`, { point: true });
            normalizeHeldKeys(drag.with, `${where}, drag`);
            normalizeHold(drag.hold, `${where}, drag`, 'it moves');

            if (drag.to !== undefined) {
                normalizeTarget(drag.to, `${where}, drag to`, { point: true });
            } else if (!isPoint(drag.by)) {
                throw new UsageError(
                    `${where}: drag by is [<x>, <y>]: how far to move the mouse from where the drag starts, in px, right and down.`
                );
            }
        } else if (action == 'select') {
            const select = step.select;
            const selectKeys =
                select && typeof select == 'object' ? Object.keys(select).sort() : [];

            if (selectKeys.join() != 'in,option' || typeof select.option != 'string') {
                throw new UsageError(
                    `${where}: select is { "in": <target>, "option": "<the option's text>" }.`
                );
            }
            normalizeTarget(select.in, `${where}, select in`);
        } else if (typeof step[action] != 'string' || !step[action]) {
            throw new UsageError(
                action == 'file'
                    ? `${where}: file is the path of the file to pick, relative to the scenario.`
                    : `${where}: clipboard is the path of a clipboard sample, relative to the scenario.`
            );
        }

        return step;
    });
}

/**
 * Check one target: exactly one of text, title, label, selector, or cell, plus nth for the first
 * four (which match to pick when several do) or table for a cell (which table in the editor, from
 * 0). With point, it can say where on the element: at, [<x>, <y>] in px from its top-left corner,
 * where a negative number counts from its right or bottom edge. With click, the kind of click it
 * is for (see CLICKS), it can also say which keys to hold during the click (with, see
 * normalizeHeldKeys), and for a single click, how long to hold the mouse button down before
 * letting go (hold, in ms), as a person's click takes a moment. Playwright waits that long between
 * the presses of a double- or triple-click too, which no person does.
 */
function normalizeTarget(target, where, { point = false, click = null } = {}) {
    const keys = target && typeof target == 'object' ? Object.keys(target) : [];
    const kinds = keys.filter(key => TARGET_KINDS.includes(key));
    const extra = kinds[0] == 'cell' ? 'table' : 'nth';
    const unknown = keys.filter(
        key =>
            !TARGET_KINDS.includes(key) &&
            key != extra &&
            !(point && key == 'at') &&
            !(click && (key == 'with' || key == 'hold'))
    );
    const isIndex = value => Number.isInteger(value) && value >= 0;
    const canHold = !!click && !(CLICKS[click].clickCount > 1);

    if (kinds.length != 1 || unknown.length) {
        throw new UsageError(
            `${where}: a target is one of { "text": ... }, { "title": ... }, { "label": ... }, or { "selector": ... }, each with an optional "nth", or { "cell": [<row>, <cell>] } with an optional "table"${
                canHold
                    ? ', and any of them can add "at": [<x>, <y>], "with": "<keys to hold>", and "hold": <ms>'
                    : click
                    ? ', and any of them can add "at": [<x>, <y>] and "with": "<keys to hold>"'
                    : point
                    ? ', and any of them can add "at": [<x>, <y>]'
                    : ''
            }.`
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
    } else if (target.at !== undefined && !isPoint(target.at)) {
        throw new UsageError(
            `${where}: at is [<x>, <y>]: a point in px from the element's top-left corner, where a negative number counts from its right or bottom edge.`
        );
    } else if (target.hold !== undefined && !canHold) {
        throw new UsageError(
            `${where}: hold goes with a click or a right-click. A ${CLICK_NAMES[click]} would wait that long between its clicks too, which no person's does.`
        );
    }
    normalizeHold(target.hold, where, 'letting go');
    normalizeHeldKeys(target.with, where);

    return target;
}

/**
 * Check a click's or a drag's hold: how long to hold the mouse button down after the press, in
 * ms, before the click lets go or the drag moves (until), as a person's hand takes a moment.
 * Unset doesn't wait.
 */
function normalizeHold(hold, where, until) {
    if (hold !== undefined && !(Number.isInteger(hold) && hold >= 1 && hold <= MAX_HOLD)) {
        throw new UsageError(
            `${where}: hold is how long to hold the mouse button down before ${until}, in ms: a whole number from 1 to ${MAX_HOLD}.`
        );
    }
}

/**
 * Check a click's or a drag's with: the keys to hold down during it, joined with +, such as
 * "Shift" or "ControlOrMeta+Shift", each one of HELD_KEYS, once. Unset holds none.
 */
function normalizeHeldKeys(keys, where) {
    const list = typeof keys == 'string' ? keys.split('+') : [];

    if (
        keys !== undefined &&
        (typeof keys != 'string' ||
            !list.every(key => HELD_KEYS.includes(key)) ||
            new Set(list).size != list.length)
    ) {
        throw new UsageError(
            `${where}: with is the keys to hold, joined with +, such as "Shift" or "ControlOrMeta+Shift": each one of ${HELD_KEYS.join(
                ', '
            )}, once.`
        );
    }

    return keys;
}

function isPoint(value) {
    return Array.isArray(value) && value.length == 2 && value.every(Number.isFinite);
}

function describeTarget(target) {
    const at = target.at ? ` at [${target.at.join(', ')}]` : '';

    if (target.cell) {
        const [row, cell] = target.cell;
        return `cell ${cell} of row ${row}${target.table ? ` in table ${target.table}` : ''}${at}`;
    }

    const label =
        target.text !== undefined
            ? `the text "${target.text}"`
            : target.title !== undefined
            ? `the title "${target.title}"`
            : target.label !== undefined
            ? `the label "${target.label}"`
            : target.selector;

    return `${target.nth !== undefined ? `${label} (match ${target.nth})` : label}${at}`;
}

// How a step's description names each way to click.
const CLICK_NAMES = {
    click: 'click',
    doubleClick: 'double-click',
    tripleClick: 'triple-click',
    rightClick: 'right-click',
};

/**
 * What to call a click of a kind (see CLICKS) on target, with the keys it holds, such as
 * "Shift+click" or "ControlOrMeta+double-click".
 */
function clickName(kind, target) {
    return `${target.with ? `${target.with}+` : ''}${CLICK_NAMES[kind]}`;
}

function describeStep(step) {
    const action = Object.keys(step)[0];

    if (CLICKS[action]) {
        const target = step[action];

        return `${clickName(action, target)} ${describeTarget(target)}${
            target.hold ? `, holding the button ${target.hold} ms` : ''
        }`;
    } else if (action == 'hover') {
        return `hover over ${describeTarget(step.hover)}`;
    } else if (action == 'key') {
        return `press ${[].concat(step.key).join(', ')}`;
    } else if (action == 'type') {
        return `type "${step.type}"`;
    } else if (action == 'select') {
        return `choose "${step.select.option}" in ${describeTarget(step.select.in)}`;
    } else if (action == 'file') {
        return `pick the file ${step.file}`;
    } else if (action == 'clipboard') {
        return `put ${step.clipboard} on the clipboard`;
    }

    return `${step.drag.with ? `${step.drag.with}+drag` : 'drag'} from ${describeTarget(
        step.drag.from
    )} ${step.drag.to ? `to ${describeTarget(step.drag.to)}` : `by [${step.drag.by.join(', ')}]`}${
        step.drag.hold ? `, holding the button ${step.drag.hold} ms before it moves` : ''
    }`;
}

module.exports = {
    CLICKS,
    CLICK_SWITCHES,
    clickName,
    normalizeSteps,
    normalizeTarget,
    describeTarget,
    describeStep,
    characterOf,
    macKeyProblem,
    macHeldKeyProblem,
    macDropProblem,
    macHeldWarning,
    macKeyWarnings,
};
