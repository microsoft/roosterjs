'use strict';

// Loaded with node --require, through NODE_OPTIONS so a session's background process gets it too,
// this cuts the process and the browsers it starts off from every host but this machine: name
// lookups fail in Node, and Chromium resolves no name but localhost. That's stricter than
// Copilot's firewall, which lets through the hosts its allowlist names, such as GitHub's, but it
// blocks cdnjs and the Office CDN the same way. The self-test's first drive runs behind it after
// `build`, the way Copilot's cloud agent runs after its setup steps. To try it yourself, on a
// commit rooster has built (behind it, a build can't install packages), give the full path, since
// rooster's builds run in other folders:
// NODE_OPTIONS="--require $PWD/tools/rooster/lib/firewall.js" yarn rooster up --sha <sha>
const dns = require('dns');

const LOCAL = new Set(['localhost', '127.0.0.1', '::1']);
const refused = hostname =>
    Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), {
        code: 'ENOTFOUND',
        hostname,
        syscall: 'getaddrinfo',
    });
const lookup = dns.lookup;
const promisesLookup = dns.promises.lookup;

dns.lookup = function (hostname, options, callback) {
    if (LOCAL.has(hostname)) {
        return lookup.apply(this, arguments);
    }

    const done = typeof options == 'function' ? options : callback;
    process.nextTick(() => done(refused(hostname)));
};
dns.promises.lookup = (hostname, ...rest) =>
    LOCAL.has(hostname) ? promisesLookup(hostname, ...rest) : Promise.reject(refused(hostname));

const { chromium } = require('playwright-core');
const launch = chromium.launch.bind(chromium);

chromium.launch = (options = {}) =>
    launch({
        ...options,
        args: [
            ...(options.args || []),
            '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
        ],
    });
