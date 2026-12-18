'use strict';

const fs = require('fs');
const path = require('path');
const { cdnRoot } = require('./builds');
const { firstLine, readJson, renameWithRetry, sha256, short } = require('./common');

// How long a page waits for a file rooster has no copy of yet.
const FETCH_TIMEOUT_MS = 30000;
// What a copy keeps of the answer's headers: the file's type, and whether other origins may read
// it, which a font from another host needs.
const KEPT_HEADERS = ['content-type', 'access-control-allow-origin'];
// The types an answer for each kind of request can have. A network that shows a sign-in page in
// place of a file answers 200 too, and that page isn't saved.
const FITTING_TYPES = {
    script: /javascript|ecmascript/i,
    font: /font|woff|octet-stream/i,
    image: /^image\//i,
};

/**
 * Serve every GET the demo's pages make to another host from rooster's saved copy of that file:
 * React and Fluent UI from cdnjs, Fluent UI's fonts, and the title bar's badges. The first time a
 * page asks for a file, rooster fetches it, saves the answer, and serves that; from then on, every
 * run that uses the same cache gets the same bytes, and a run behind a firewall that blocks those
 * hosts, such as Copilot's, needs none of them. isLocal(url) says whether a URL is rooster's own
 * server, which isn't copied. A page or frame from another host, such as a tab a link opens, isn't
 * the demo's (see isDemoFile): it and everything it loads go to the network as they are.
 * Returns what happens to the files, as it happens:
 * - served: the URLs answered from a saved copy;
 * - saved: the URLs fetched and saved;
 * - unsaveable: the files fetched that couldn't be saved ({ url, error }), which the page got;
 * - failed: the files the page didn't get ({ url, error }): rooster has no usable copy, and
 *   fetching failed, or the answer was an error or not the kind of file the page asked for.
 */
async function serveCopies(context, isLocal) {
    const copies = { served: new Set(), saved: [], unsaveable: [], failed: [] };

    await context.route(
        url => (url.protocol == 'http:' || url.protocol == 'https:') && !isLocal(url),
        async route => {
            const request = route.request();
            const url = request.url();

            if (request.method() != 'GET' || !isDemoFile(request, isLocal)) {
                await route.continue();
                return;
            }

            const copy = readCopy(url);

            if (copy) {
                copies.served.add(url);
                await route.fulfill(copy);
                return;
            }

            let answer;

            try {
                const response = await route.fetch({ timeout: FETCH_TIMEOUT_MS });

                answer = {
                    status: response.status(),
                    headers: keptHeaders(response.headers()),
                    body: await response.body(),
                };
            } catch (error) {
                copies.failed.push({ url, error: firstLine(error) });
                await route.abort('failed');
                return;
            }

            const problem = whyNotSaved(answer, request.resourceType());

            if (problem) {
                copies.failed.push({ url, error: problem });
            } else {
                try {
                    saveCopy(url, answer);
                    copies.saved.push(url);
                } catch (error) {
                    copies.unsaveable.push({ url, error: withoutPaths(firstLine(error)) });
                }
            }

            await route.fulfill(answer);
        }
    );

    return copies;
}

/**
 * Whether request is for a file one of the demo's pages loads: the frame that asks for it is at
 * rooster's own server.
 */
function isDemoFile(request, isLocal) {
    // A navigation loads a page or frame from another host rather than a file for the demo. A
    // service worker's request isn't the demo's either, since the demo has none, and it has no
    // frame, so request.frame() would throw for it.
    if (request.isNavigationRequest() || request.serviceWorker()) {
        return false;
    }

    return isLocal(new URL(request.frame().url()));
}

/**
 * Why an answer isn't saved, or null when it is: it's the file the page asked for, or a font's
 * "not found", which the page gets the same way online (Fluent UI declares fonts its CDN doesn't
 * have). Any other "not found" is fetched again next time, since the host may have it by then.
 */
function whyNotSaved({ status, headers }, resourceType) {
    const type = headers['content-type'] || '';
    const fits = FITTING_TYPES[resourceType];

    if (status == 404 && resourceType == 'font') {
        return null;
    } else if (status != 200) {
        return `HTTP ${status}`;
    } else if (fits && !fits.test(type)) {
        return `the answer was ${type || 'of no type'}, not ${
            resourceType == 'image' ? 'an' : 'a'
        } ${resourceType}`;
    }

    return null;
}

/**
 * The copy of url, as { status, headers, body }, or null when there's none or it's damaged.
 */
function readCopy(url) {
    const copy = readSaved(fileOf(url));

    return copy && copy.url == url
        ? { status: copy.status, headers: copy.headers, body: copy.body }
        : null;
}

/**
 * The copy saved as file (.json and .body), or null when there's none or its body doesn't match
 * the digest it was saved with.
 */
function readSaved(file) {
    try {
        const record = readJson(`${file}.json`);
        const body = fs.readFileSync(`${file}.body`);

        return record.sha256 == sha256(body) ? { ...record, body } : null;
    } catch {
        // No copy yet, or a damaged one: either way, it's fetched again.
        return null;
    }
}

function saveCopy(url, { status, headers, body }) {
    const file = fileOf(url);
    const record = {
        url,
        status,
        sha256: sha256(body),
        bytes: body.length,
        headers,
        savedAt: new Date().toISOString(),
    };

    fs.mkdirSync(cdnRoot(), { recursive: true });

    try {
        // The body goes first: a copy counts once its record is there and the digest matches.
        replaceFile(`${file}.body`, body);
        replaceFile(`${file}.json`, JSON.stringify(record, null, 2) + '\n');
    } catch (error) {
        // Another rooster process can save the same file at the same moment; its copy does too.
        if (!readCopy(url)) {
            throw error;
        }
    }
}

/**
 * How many usable copies rooster has. Throws when the folder can't be read.
 */
function countCopies() {
    const root = cdnRoot();

    return fs.existsSync(root)
        ? fs
              .readdirSync(root)
              .filter(
                  name => name.endsWith('.json') && readSaved(path.join(root, name.slice(0, -5)))
              ).length
        : 0;
}

/**
 * What copies (see serveCopies) says about the files so far, each file once, since every page load
 * asks for them again, and a later load can get one an earlier one didn't: how many came from
 * saved copies and how many were fetched, and the files the page still hasn't got (missing) or
 * got but couldn't save (unsaveable), as { url, error }.
 */
function summarizeCopies({ served, saved, unsaveable, failed }) {
    const got = new Set([...served, ...saved, ...unsaveable.map(file => file.url)]);
    const latest = files => Array.from(new Map(files.map(file => [file.url, file])).values());

    return {
        served: served.size,
        fetched: new Set([...saved, ...unsaveable.map(file => file.url)]).size,
        missing: latest(failed).filter(file => !got.has(file.url)),
        unsaveable: latest(unsaveable).filter(
            file => !served.has(file.url) && !saved.includes(file.url)
        ),
    };
}

/**
 * Name files ({ url, error }) for a message, a few for each reason they have.
 */
function describeFiles(files) {
    const reasons = new Map();

    files.forEach(file => reasons.set(file.error, [...(reasons.get(file.error) || []), file.url]));

    return Array.from(reasons, ([reason, urls]) =>
        urls.length > 5
            ? `${urls.slice(0, 5).join(', ')}, and ${urls.length - 5} more (${reason})`
            : `${urls.join(', ')} (${reason})`
    ).join('; ');
}

/**
 * Say which files a page of the build of sha didn't get, each once, and how to save them.
 */
function describeMissing(failed, sha) {
    const files = Array.from(new Map(failed.map(file => [file.url, file])).values());

    return `The page couldn't get ${
        files.length == 1
            ? 'a file rooster has no usable saved copy of'
            : `${files.length} files rooster has no usable saved copies of`
    }: ${describeFiles(
        files
    )}. Load the demo once where the internet is reachable, such as with yarn rooster build --sha ${short(
        sha
    )}, and rooster saves what it loads for every run after.`;
}

function fileOf(url) {
    return path.join(cdnRoot(), sha256(url));
}

// A file system error without the paths it names, so the same error reads the same for every file.
function withoutPaths(message) {
    return message.replace(/ '[^']*'( -> '[^']*')?/g, '');
}

function keptHeaders(headers) {
    const kept = {};

    KEPT_HEADERS.filter(name => headers[name] !== undefined).forEach(
        name => (kept[name] = headers[name])
    );

    return kept;
}

function replaceFile(file, data) {
    const temp = `${file}.tmp-${process.pid}`;

    fs.writeFileSync(temp, data);
    try {
        renameWithRetry(temp, file);
    } finally {
        fs.rmSync(temp, { force: true });
    }
}

module.exports = { serveCopies, countCopies, summarizeCopies, describeFiles, describeMissing };
