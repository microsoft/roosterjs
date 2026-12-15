'use strict';

const fs = require('fs');
const path = require('path');
const { sha256, UsageError } = require('./common');

const SAMPLE_EXTENSIONS = ['.html', '.htm', '.json'];

/**
 * Load a paste sample. Two formats:
 * - .html: pasted as text/html. text/plain comes from a .txt file with the same name if there is
 *   one, or else from the HTML's text.
 * - .json: what the demo's Paste pane exports (Export Clipboard Data), a ClipboardData object.
 *   rawHtml is pasted as text/html, text as text/plain, and imageDataUri as an image.
 */
function loadSample(file, root) {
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

        if (!data || typeof data != 'object' || !Array.isArray(data.types)) {
            throw new UsageError(
                `${file} doesn't look like Export Clipboard Data from the demo's Paste pane (it has no types list).`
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

    return sample;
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
 * used before, kept for readers that still use it; it isn't the file's digest.
 */
function sampleDigests(sample) {
    return {
        fileSha256: sample.fileSha256,
        clipboardSha256: sample.clipboardSha256,
        sha256: sample.clipboardSha256,
    };
}

module.exports = { loadSample, findSamples, indexEntryFor, htmlToText, sampleDigests };
