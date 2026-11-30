'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { createHash } = require('crypto');
const { compareApis, reviewChanges, checkVersions } = require('./apiCompatibility');

const root = process.cwd();
const ts = require(path.join(root, 'node_modules/typescript'));
const { buildConfig } = require(path.join(root, 'tools/buildTools/common'));
const groups = Object.keys(buildConfig);
const ranks = { none: 0, patch: 1, minor: 2 };

function git(...args) {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function failDiagnostics(diagnostics) {
    const errors = diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error);

    if (errors.length) {
        throw new Error(
            ts.formatDiagnosticsWithColorAndContext(errors, {
                getCanonicalFileName: name => name,
                getCurrentDirectory: () => root,
                getNewLine: () => '\n',
            })
        );
    }
}

function snapshot(sourceRoot) {
    const config = ts.getParsedCommandLineOfConfigFile(
        path.join(sourceRoot, 'packages/tsconfig.json'),
        { emitDeclarationOnly: true },
        {
            ...ts.sys,
            onUnRecoverableConfigFileDiagnostic: diagnostic => failDiagnostics([diagnostic]),
        }
    );

    if (!config) {
        throw new Error('Unable to read the package TypeScript configuration.');
    }

    failDiagnostics(config.errors);
    const program = ts.createProgram(config.fileNames, config.options);
    failDiagnostics(ts.getPreEmitDiagnostics(program));
    const declarations = {};
    const result = program.emit(
        undefined,
        (fileName, text) => {
            const relative = path.relative(config.options.outDir, fileName).replace(/\\/g, '/');

            if (!relative.endsWith('.d.ts')) {
                throw new Error(`Unexpected compiler output: ${relative}`);
            }

            declarations[relative] = text;
        },
        undefined,
        true
    );

    failDiagnostics(result.diagnostics);
    if (result.emitSkipped || !Object.keys(declarations).length) {
        throw new Error('No declarations were emitted.');
    }

    return {
        commit: execFileSync('git', ['rev-parse', 'HEAD'], {
            cwd: sourceRoot,
            encoding: 'utf8',
        }).trim(),
        versions: readJson(path.join(sourceRoot, 'versions.json')),
        declarations,
    };
}

function bump(version, level) {
    if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
        throw new Error(`Release version requires manual handling: ${version}`);
    }

    const numbers = version.split('.').map(Number);
    if (!numbers.every(Number.isSafeInteger)) {
        throw new Error(`Invalid release version: ${version}`);
    }

    if (!(level in ranks)) {
        throw new Error(
            `Unsupported version bump: ${level}. Major releases require a separate path.`
        );
    }

    const index = ['major', 'minor', 'patch'].indexOf(level);
    if (index >= 0) {
        numbers[index]++;
        numbers.fill(0, index + 1);
    }

    return numbers.join('.');
}

function compatibility(baseline, current, output) {
    const options = {
        target: ts.ScriptTarget.ES5,
        module: ts.ModuleKind.CommonJS,
        moduleResolution: ts.ModuleResolutionKind.NodeJs,
        jsx: ts.JsxEmit.React,
        lib: ['lib.es6.d.ts', 'lib.dom.d.ts'],
    };
    const changes = reviewChanges(
        compareApis(
            ts,
            baseline.declarations,
            current.declarations,
            ts.createCompilerHost(options),
            options
        ),
        readJson(path.join(root, '.github/api-compatibility-exceptions.json')),
        text => createHash('sha256').update(text).digest('hex')
    );
    const versionErrors = checkVersions(baseline.versions, current.versions, groups);
    const blocked = changes.filter(change => change.breaking && !change.accepted);
    const lines = ['## API compatibility', ''];
    const reportChanges = [
        ...blocked,
        ...changes.filter(change => change.accepted),
        ...changes.filter(change => !change.breaking),
    ];
    reportChanges.slice(0, 100).forEach((change, index) => {
        const status = change.breaking
            ? change.accepted
                ? 'Accepted as minor'
                : 'BLOCKED: manual review required'
            : 'Compatible (minor)';
        lines.push(`- ${change.api}: ${status}.`);
        if (change.breaking) {
            lines.push(`  - Exception id: \`${change.id}\``);
            if (change.accepted) {
                lines.push(`  - Reason: ${change.reason}`);
            } else if (index < 30) {
                const evidence = text =>
                    text.length > 2000
                        ? text.slice(0, 2000) + '\n// Evidence truncated; inspect the source diff.'
                        : text;
                lines.push(
                    '  - Before:',
                    '```ts',
                    evidence(change.before),
                    '```',
                    '  - After:',
                    '```ts',
                    evidence(change.after),
                    '```'
                );
            }
        }
    });
    if (changes.length > 100) {
        lines.push(
            `- ${
                changes.length - 100
            } additional API changes; resolve the listed changes and rerun.`
        );
    }
    if (!changes.length) {
        lines.push('No public API changes detected.');
    }
    versionErrors.forEach(error => lines.push(`- BLOCKED: ${error}`));
    fs.writeFileSync(output, lines.join('\n') + '\n');
    if (blocked.length || versionErrors.length) {
        throw new Error(
            `Release blocked: ${blocked.length} unapproved API break(s), ` +
                `${versionErrors.length} version policy violation(s). See ${output}.`
        );
    }
    return changes;
}

function prepare(baseline, output, apply) {
    const current = snapshot(root);
    const changes = compatibility(baseline, current, output);
    const changed = git('diff', '--name-only', baseline.commit, 'HEAD', '--', 'packages')
        .split('\n')
        .filter(Boolean);
    const versions = { ...baseline.versions };
    const recommendations = {};

    if (
        Object.keys(baseline.versions.overrides || {}).length ||
        Object.keys(current.versions.overrides || {}).length
    ) {
        throw new Error('Per-package version overrides require manual release preparation.');
    }

    groups.forEach(group => {
        const previous = versions[group];
        bump(previous, 'none');
        const recommendation = { level: 'none', reasons: [] };
        recommendations[group] = recommendation;

        if (previous === '0.0.0') {
            recommendation.reasons.push('Not enabled for publishing (0.0.0); left unchanged.');
            return;
        }

        buildConfig[group].packages.forEach(packageName => {
            changes
                .filter(change => change.packageName === packageName)
                .forEach(change => {
                    recommendation.level = 'minor';
                    recommendation.reasons.push(
                        `${
                            change.accepted
                                ? 'Reviewed break accepted as minor'
                                : 'Compatible public API change'
                        }: ${change.api}.`
                    );
                });

            if (
                changed.some(
                    file =>
                        file.startsWith(`packages/${packageName}/lib/`) ||
                        file === `packages/${packageName}/package.json`
                )
            ) {
                if (recommendation.level === 'none') {
                    recommendation.level = 'patch';
                }
                recommendation.reasons.push(
                    `Source or package configuration changed: ${packageName}.`
                );
            }
        });
    });

    groups.forEach(group => {
        if (
            versions[group] !== '0.0.0' &&
            buildConfig[group].dependsOnMain &&
            ranks[recommendations.main.level] > ranks[recommendations[group].level]
        ) {
            recommendations[group].level = recommendations.main.level;
            recommendations[group].reasons.push(
                'Conservatively inherit the main group dependency bump.'
            );
        }
    });

    const lines = [
        '## Recommended versions',
        '',
        '| Group | Released | Proposed | Recommendation |',
        '| --- | --- | --- | --- |',
    ];

    groups.forEach(group => {
        const recommendation = recommendations[group];
        versions[group] = bump(versions[group], recommendation.level);
        lines.push(
            `| ${group} | ${baseline.versions[group]} | ${versions[group]} | ${recommendation.level} |`
        );
    });
    lines.push(
        '',
        '## Review required',
        '',
        '- [ ] Review the included changes and SemVer recommendations.',
        '- [ ] Adjust versions.json on this branch if necessary, then rerun CI.',
        '- [ ] Confirm build, lint, and tests pass before marking ready and merging.',
        '',
        'These are conservative recommendations, not a compatibility guarantee. Compatible public API',
        'changes and explicitly reviewed breaks suggest minor; source-only changes suggest patch.',
        'Non-public exports and @internal functions are excluded. Unapproved breaks and numeric major',
        'increases block preparation. Behavioral breaking changes and dependency impacts can be missed.',
        'Unchanged groups retain their released versions. No package is published by this workflow.',
        '',
        '## Evidence'
    );
    groups.forEach(group => {
        const reasons = recommendations[group].reasons;
        lines.push('', `### ${group}`, '');
        reasons.slice(0, 30).forEach(reason => lines.push(`- ${reason.replace(/[<>|`]/g, '')}`));
        if (!reasons.length) {
            lines.push('- No package source or declaration changes detected.');
        } else if (reasons.length > 30) {
            lines.push(
                `- ${reasons.length - 30} additional declaration/source changes; inspect the diff.`
            );
        }
    });
    const commits = git('log', '--format=%h %s', `${baseline.commit}..origin/master`)
        .split('\n')
        .filter(Boolean);
    lines.push('', '## Included commits', '');
    commits.slice(0, 100).forEach(commit => lines.push(`- ${commit.replace(/[<>]/g, '')}`));
    if (commits.length > 100) {
        lines.push(`- ${commits.length - 100} additional commits; inspect the branch comparison.`);
    }
    fs.appendFileSync(output, '\n' + lines.join('\n') + '\n');
    if (apply) {
        fs.writeFileSync(
            path.join(root, 'versions.json'),
            JSON.stringify(versions, null, 4) + '\n'
        );
    }
}

const [command, input, output] = process.argv.slice(2);
if (!input || !output || !['snapshot', 'prepare', 'preview', 'check'].includes(command)) {
    throw new Error(
        'Usage: node tools/weeklyRelease.js <snapshot|prepare|preview|check> <input> <output>'
    );
}
if (command === 'snapshot') {
    fs.writeFileSync(output, JSON.stringify(snapshot(path.resolve(input))));
} else if (command === 'check') {
    compatibility(readJson(input), snapshot(root), output);
} else {
    prepare(readJson(input), output, command === 'prepare');
}
