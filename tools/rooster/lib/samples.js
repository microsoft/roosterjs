'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeSteps, macKeyWarnings } = require('./steps');
const { sha256, UsageError } = require('./common');

const SAMPLE_EXTENSIONS = ['.html', '.htm', '.json'];

// The fields a scenario can have. Anything else is an error, so a typo can't quietly change what
// it does.
const SCENARIO_FIELDS = ['about', 'paste', 'steps'];

/**
 * Load a sample. Three formats:
 * - .html: pasted as text/html. text/plain comes from a .txt file with the same name if there is
 *   one, or else from the HTML's text.
 * - .json: what the demo's Paste pane exports (Export Clipboard Data), a ClipboardData object.
 *   rawHtml is pasted as text/html, text as text/plain, and imageDataUri as an image.
 * - .json with a steps list: a scenario, steps a user takes (see loadScenario). With clipboardOnly,
 *   as for a scenario's own paste, a scenario is an error.
 */
function loadSample(file, root, { clipboardOnly = false } = {}) {
    const fullPath = path.resolve(file);

    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
        throw new UsageError(`Sample ${file} doesn't exist.`);
    }

    const extension = path.extname(fullPath).toLowerCase();
    const fileBytes = fs.readFileSync(fullPath);
    const raw = fileBytes.toString('utf8').replace(/^\uFEFF/, '');
    const sample = {
        name: path.relative(root || path.dirname(fullPath), fullPath).replace(/\\/g, '/'),
        file: fullPath,
        format: null,
        html: '',
        text: '',
        imageDataUri: null,
    };

    if (extension == '.json') {
        let data;

        try {
            data = JSON.parse(raw);
        } catch (error) {
            throw new UsageError(`${file} isn't valid JSON: ${error.message}`);
        }

        if (data && typeof data == 'object' && data.steps !== undefined) {
            if (clipboardOnly) {
                throw new UsageError(`${file} is a scenario, not a clipboard sample.`);
            }
            return loadScenario(
                data,
                { ...sample, bytes: Buffer.byteLength(raw), fileSha256: sha256(fileBytes) },
                root
            );
        } else if (!data || typeof data != 'object' || !Array.isArray(data.types)) {
            throw new UsageError(
                `${file} doesn't look like Export Clipboard Data from the demo's Paste pane (it has no types list), or a scenario (it has no steps list).`
            );
        }

        sample.format = 'clipboard-json';
        sample.html = typeof data.rawHtml == 'string' ? data.rawHtml : '';
        sample.text = typeof data.text == 'string' ? data.text : '';
        sample.imageDataUri =
            typeof data.imageDataUri == 'string' && data.imageDataUri.startsWith('data:image/')
                ? data.imageDataUri
                : null;
        // Web custom formats ("web <type>"), like Excel's web data/shadow-workbook, can be put on
        // the clipboard too. Their content isn't in the export, so they go on empty.
        sample.customTypes = data.types
            .filter(type => typeof type == 'string' && type.startsWith('web '))
            .map(type => ({ type, value: (data.customValues || {})[type] || '' }));
    } else if (SAMPLE_EXTENSIONS.includes(extension)) {
        const textFile = fullPath.slice(0, -extension.length) + '.txt';

        // Git may check files out with CRLF, so normalize line endings for a stable digest.
        sample.format = 'html';
        sample.html = raw.replace(/\r\n/g, '\n');
        sample.text = fs.existsSync(textFile)
            ? fs.readFileSync(textFile, 'utf8').replace(/\r\n/g, '\n')
            : htmlToText(sample.html);
    } else {
        throw new UsageError(`${file} isn't a sample. Use an .html file or Paste pane JSON.`);
    }

    if (!sample.html && !sample.text && !sample.imageDataUri) {
        throw new UsageError(`${file} has nothing to paste.`);
    }

    // What goes on the clipboard: the HTML, text, and image rooster pastes. Line endings don't
    // change it, so a CRLF checkout of a sample pastes the same clipboard, and the text from a
    // .txt file beside an .html sample is part of it.
    sample.clipboardSha256 = sha256(
        JSON.stringify({ html: sample.html, text: sample.text, image: sample.imageDataUri })
    );
    // The file's bytes as they are on disk, the digest sha256sum gives.
    sample.fileSha256 = sha256(fileBytes);
    sample.bytes = Buffer.byteLength(raw);
    sample.warnings = wordCopyWarnings(sample.html);

    return sample;
}

/**
 * Signs that a Word copy didn't come from a Word with its default settings, as
 * [{ level: 'warning' | 'note', text }]. They never fail a run: they say what to copy instead.
 * - <o:PixelsPerInch>0</o:PixelsPerInch>: a Word that a script started without showing it, such as
 *   with New-Object -ComObject Word.Application, writes 0. A normally opened Word, at its default
 *   of 96, writes no PixelsPerInch at all. The Paste pane's "Should mask the text content in
 *   clipboard" turns each character between tags into ■, so a masked 0 is one ■; real values have
 *   two or more digits.
 * - <o:DoNotRelyOnCSS/>: "Rely on CSS for font formatting" was off, which makes Word write <font>
 *   tags. A script-started Word can come up that way, but a person can choose it too, so it's only
 *   a note.
 */
function wordCopyWarnings(html) {
    const isWord = /<meta\b[^>]*\bProgId\b[^>]*\bWord\.Document\b/i.test(html);
    const hidden = /<o:PixelsPerInch>\s*([0■])\s*<\/o:PixelsPerInch>/i.exec(html);
    const noCss = /<o:DoNotRelyOnCSS\s*\/?>/i.test(html);
    const saveCopy = "paste it in the demo, and the Paste pane's Export Clipboard Data saves it";

    if (isWord && hidden) {
        return [
            {
                level: 'warning',
                text: `The sample looks copied from a Word that a script started: it has <o:PixelsPerInch>0</o:PixelsPerInch>${
                    hidden[1] == '■' ? ', masked as ■' : ''
                }, which a normally opened Word doesn't write${
                    noCss ? ', and <o:DoNotRelyOnCSS/>, which makes Word write <font> tags' : ''
                }. That Word's settings may not be Word's defaults, so a bug this sample shows may not reproduce for a person. Copy the content again from a normally opened Word and use that copy as the evidence: ${saveCopy}.`,
            },
        ];
    } else if (isWord && noCss) {
        return [
            {
                level: 'note',
                text: `The sample was copied with Word's "Rely on CSS for font formatting" off (<o:DoNotRelyOnCSS/>), which makes Word write <font> tags. A person can choose that, but it isn't Word's default, so check that a bug this sample shows also reproduces in a copy from a normally opened Word with its default settings: ${saveCopy}.`,
            },
        ];
    }

    return [];
}

/**
 * A scenario: { "about": "<what it does, for people reading it>", "paste": "<clipboard sample>",
 * "steps": [...] }. It pastes the clipboard sample first, if it names one (a path relative to the
 * scenario), then takes the steps like a user (see steps.js). A file step's file and a clipboard
 * step's clipboard sample are relative to the scenario too, and stepInputs holds what each step
 * needs, by its index: the loaded clipboard sample, the picked file (see pickedFile), or null.
 * Results name it by its file (fileSha256), by the clipboards it puts on (clipboardSha256: its
 * paste's, or with clipboard steps, the digest of the paste's and theirs in order; null when it
 * puts none), and by the files its file steps pick (pickedSha256: the digest of their digests in
 * order; null when it picks none), and a file step's result names the file it picked by its
 * digest. Its warnings are those clipboards', plus one for each key that acts differently on a
 * Mac (see macKeyWarnings).
 */
function loadScenario(data, sample, root) {
    const unknown = Object.keys(data).filter(key => !SCENARIO_FIELDS.includes(key));

    if (unknown.length) {
        throw new UsageError(
            `${sample.file} has ${unknown.join(
                ', '
            )}, which a scenario doesn't take. It takes ${SCENARIO_FIELDS.join(', ')}.`
        );
    } else if (data.about !== undefined && typeof data.about != 'string') {
        throw new UsageError(`${sample.file}: about must be a string.`);
    } else if (data.paste !== undefined && (typeof data.paste != 'string' || !data.paste)) {
        throw new UsageError(`${sample.file}: paste is the path of a clipboard sample.`);
    }

    const steps = normalizeSteps(data.steps, sample.file);
    const dir = path.dirname(sample.file);
    const paste = data.paste
        ? loadSample(path.resolve(dir, data.paste), root, {
              clipboardOnly: true,
          })
        : null;
    const stepInputs = steps.map((step, index) => {
        try {
            return step.clipboard !== undefined
                ? loadSample(path.resolve(dir, step.clipboard), root, { clipboardOnly: true })
                : step.file !== undefined
                ? pickedFile(path.resolve(dir, step.file), step.file)
                : null;
        } catch (error) {
            if (error instanceof UsageError) {
                throw new UsageError(`${sample.file}, step ${index + 1}: ${error.message}`);
            }
            throw error;
        }
    });
    const clipboards = stepInputs.filter(input => input && input.clipboardSha256);
    const picked = steps
        .map((step, index) => (step.file !== undefined ? stepInputs[index].sha256 : null))
        .filter(Boolean);

    return {
        ...sample,
        format: 'scenario',
        steps,
        stepInputs,
        paste,
        clipboardSha256: clipboards.length
            ? sha256(
                  JSON.stringify([
                      paste ? paste.clipboardSha256 : null,
                      ...clipboards.map(clipboard => clipboard.clipboardSha256),
                  ])
              )
            : paste
            ? paste.clipboardSha256
            : null,
        pickedSha256: picked.length ? sha256(JSON.stringify(picked)) : null,
        warnings: [
            ...(paste ? paste.warnings : []),
            ...clipboards.flatMap(clipboard => clipboard.warnings),
            ...macKeyWarnings(steps),
        ],
    };
}

/**
 * A file a file step picks: { file, sha256 }, with the digest of its bytes as sha256sum gives it,
 * which the step's result names it by. name is how an error names the file.
 */
function pickedFile(file, name = file) {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        throw new UsageError(`${name} isn't a file.`);
    }

    return { file, sha256: sha256(fs.readFileSync(file)) };
}

/**
 * Every sample file under dir, sorted by path. Files whose names start with _ or . are skipped.
 * An index.json with a samples list is metadata, not a sample: each entry ({ id, app,
 * description, pasteSource, ... }) is attached to the sample file with that id.
 */
function findSamples(dir) {
    const root = path.resolve(dir);
    const files = [];
    const metadata = new Map();
    const walk = current =>
        fs.readdirSync(current, { withFileTypes: true }).forEach(entry => {
            const fullPath = path.join(current, entry.name);

            if (entry.name.startsWith('_') || entry.name.startsWith('.')) {
                return;
            } else if (entry.isDirectory()) {
                walk(fullPath);
            } else if (entry.name == 'index.json' && readIndex(fullPath, metadata)) {
                return;
            } else if (SAMPLE_EXTENSIONS.includes(path.extname(entry.name).toLowerCase())) {
                files.push(fullPath);
            }
        });

    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
        throw new UsageError(`Sample folder ${dir} doesn't exist.`);
    }

    walk(root);
    return files.sort().map(file => {
        const sample = loadSample(file, root);
        const id = path.basename(file).replace(/\.[^.]+$/, '');
        sample.meta = metadata.get(path.join(path.dirname(file), id)) || null;
        return sample;
    });
}

function readIndex(file, metadata) {
    try {
        const index = JSON.parse(fs.readFileSync(file, 'utf8'));

        if (!index || !Array.isArray(index.samples)) {
            return false;
        }

        index.samples.forEach(entry => {
            if (entry && entry.id) {
                metadata.set(path.join(path.dirname(file), entry.id), entry);
            }
        });
        return true;
    } catch (error) {
        throw new UsageError(`${file} isn't valid JSON: ${error.message}`);
    }
}

function htmlToText(html) {
    const entities = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
    const withoutComments = removeAll(html, /<!--[\s\S]*?-->/g);
    const withoutBlocks = removeAll(withoutComments, /<(head|style|script)\b[\s\S]*?<\/\1>/gi);
    const withBreaks = withoutBlocks
        .replace(/<\/(p|li|tr|div|h[1-6]|blockquote|pre)>|<br\s*\/?>/gi, '\n')
        .replace(/<\/t[dh]>/gi, '\t');

    return removeAll(withBreaks, /<[^>]*>/g)
        .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name) => entities[name])
        .replace(/[ \t]*\n\s*/g, '\n')
        .trim();
}

// Removing one match can bring the pieces of another together, so repeat until none are left.
function removeAll(text, pattern) {
    let result = text;
    let previous;

    do {
        previous = result;
        result = result.replace(pattern, '');
    } while (result != previous);

    return result;
}

/**
 * A sample's entry in the index.json next to it ({ id, app, pasteSource, ... }), or null.
 */
function indexEntryFor(file) {
    const indexFile = path.join(path.dirname(path.resolve(file)), 'index.json');
    const metadata = new Map();

    if (!fs.existsSync(indexFile) || !readIndex(indexFile, metadata)) {
        return null;
    }

    return (
        metadata.get(
            path.join(path.dirname(indexFile), path.basename(file).replace(/\.[^.]+$/, ''))
        ) || null
    );
}

/**
 * How results name what a sample holds: fileSha256 is the file on disk, as sha256sum gives it, and
 * clipboardSha256 is what goes on the clipboard. sha256 is clipboardSha256 under the name results
 * used before, kept for readers that still use it; it isn't the file's digest. A scenario whose
 * file steps pick files adds pickedSha256 (see loadScenario).
 */
function sampleDigests(sample) {
    return {
        fileSha256: sample.fileSha256,
        clipboardSha256: sample.clipboardSha256,
        sha256: sample.clipboardSha256,
        ...(sample.pickedSha256 ? { pickedSha256: sample.pickedSha256 } : {}),
    };
}

module.exports = {
    SAMPLE_EXTENSIONS,
    loadSample,
    findSamples,
    indexEntryFor,
    htmlToText,
    sampleDigests,
    pickedFile,
};
