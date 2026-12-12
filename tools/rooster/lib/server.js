'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const CONTENT_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
};

/**
 * Serve a built demo copy on 127.0.0.1 with a free port. Only index.html and scripts/ are served.
 * Every response carries the run's nonce, so a check can prove it talked to this server and not
 * to a leftover one.
 * @param {string} root The copy's root folder
 * @param {string} nonce Random value for this run
 */
function startServer(root, nonce) {
    const rootPath = path.resolve(root);
    const indexPath = path.join(rootPath, 'index.html');
    const scriptsPath = path.join(rootPath, 'scripts');
    const server = http.createServer((req, res) => {
        let filePath = '';

        try {
            const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
            filePath = path.resolve(rootPath, urlPath == '/' ? 'index.html' : urlPath.slice(1));
        } catch {}

        const isAllowed =
            (filePath == indexPath || filePath.startsWith(scriptsPath + path.sep)) &&
            fs.existsSync(filePath) &&
            fs.statSync(filePath).isFile();

        // Browsers ask for a favicon on every load. An empty answer keeps that 404 out of the
        // console errors a check reads.
        if (req.method == 'GET' && req.url == '/favicon.ico') {
            res.writeHead(204, { 'X-Rooster-Run': nonce });
            res.end();
            return;
        }

        if (req.method != 'GET' || !isAllowed) {
            res.writeHead(404, { 'X-Rooster-Run': nonce });
            res.end();
            return;
        }

        res.writeHead(200, {
            'Content-Type': CONTENT_TYPES[path.extname(filePath)] || 'application/octet-stream',
            'Cache-Control': 'no-store',
            'X-Rooster-Run': nonce,
        });
        fs.createReadStream(filePath).pipe(res);
    });

    return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
            resolve({
                port: server.address().port,
                close: () =>
                    new Promise(done => {
                        server.closeAllConnections();
                        server.close(() => done());
                    }),
            });
        });
    });
}

module.exports = { startServer };
