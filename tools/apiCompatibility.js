'use strict';

// Keep this module independent of Node so the compiler-based checks also run in Karma.
function compareApis(ts, before, after, compilerHost, options) {
    const printer = ts.createPrinter({ removeComments: true });
    const declarationPrinter = ts.createPrinter({ removeComments: false });
    const prefix =
        compilerHost.getCurrentDirectory().replace(/\\/g, '/') + '/__api_compatibility__';
    const files = {};
    const comparisonFiles = {};
    const wrappers = [];
    const publicApis = {};

    function internal(node) {
        return ts.getJSDocTags(node).some(tag => tag.tagName.text === 'internal');
    }

    function target(checker, symbol) {
        return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    }

    ['before', 'after'].forEach(side => {
        const declarations = side === 'before' ? before : after;
        Object.keys(declarations).forEach(file => {
            const name = `${prefix}/${side}/${file}`;
            const source = ts.createSourceFile(
                name,
                declarations[file],
                ts.ScriptTarget.Latest,
                true
            );
            const transformed = ts.transform(source, [
                context => {
                    function visit(node) {
                        if (
                            (ts.isMethodDeclaration(node) ||
                                ts.isMethodSignature(node) ||
                                ts.isPropertyDeclaration(node) ||
                                ts.isPropertySignature(node)) &&
                            internal(node)
                        ) {
                            return undefined;
                        }
                        if (
                            ts.isInterfaceDeclaration(node) ||
                            ts.isClassDeclaration(node) ||
                            ts.isTypeLiteralNode(node)
                        ) {
                            const seen = new Set();
                            return ts.visitEachChild(
                                node,
                                member => {
                                    if (
                                        !ts.isMethodSignature(member) &&
                                        !ts.isMethodDeclaration(member)
                                    ) {
                                        return visit(member);
                                    }
                                    const name = member.name.getText(source);
                                    if (seen.has(name)) {
                                        return undefined;
                                    }
                                    seen.add(name);
                                    const overloads = node.members.filter(
                                        item =>
                                            (ts.isMethodSignature(item) ||
                                                ts.isMethodDeclaration(item)) &&
                                            item.name.getText(source) === name
                                    );
                                    if (overloads.some(internal)) {
                                        return undefined;
                                    }
                                    // Method parameters are otherwise bivariant, even in strict mode.
                                    const type = visit(
                                        ts.factory.createTypeLiteralNode(
                                            overloads.map(item =>
                                                ts.factory.createCallSignature(
                                                    item.typeParameters,
                                                    item.parameters,
                                                    item.type
                                                )
                                            )
                                        )
                                    );
                                    return ts.isMethodSignature(member)
                                        ? ts.factory.createPropertySignature(
                                              member.modifiers,
                                              member.name,
                                              member.questionToken,
                                              type
                                          )
                                        : ts.factory.createPropertyDeclaration(
                                              member.decorators,
                                              member.modifiers,
                                              member.name,
                                              member.questionToken,
                                              type,
                                              undefined
                                          );
                                },
                                context
                            );
                        }
                        return ts.visitEachChild(node, visit, context);
                    }
                    return node => ts.visitNode(node, visit);
                },
            ]);
            files[name] = declarations[file];
            comparisonFiles[name] = declarationPrinter.printFile(transformed.transformed[0]);
            transformed.dispose();
        });
    });

    const host = {
        ...compilerHost,
        fileExists: file => file in files || compilerHost.fileExists(file),
        readFile: file => (file in files ? files[file] : compilerHost.readFile(file)),
        directoryExists: directory =>
            directory.startsWith(prefix) || compilerHost.directoryExists(directory),
        getSourceFile: (file, languageVersion) =>
            file in files
                ? ts.createSourceFile(file, files[file], languageVersion, true)
                : compilerHost.getSourceFile(file, languageVersion),
    };
    const compilerOptions = {
        ...options,
        strict: true,
        strictFunctionTypes: true,
        skipLibCheck: false,
        noEmit: true,
        noUnusedLocals: false,
        noUnusedParameters: false,
        types: [],
    };
    host.resolveModuleNames = (names, containingFile) =>
        names.map(name => {
            const side = containingFile.startsWith(`${prefix}/before/`) ? 'before' : 'after';
            return ts.resolveModuleName(
                name,
                containingFile,
                {
                    ...compilerOptions,
                    baseUrl: `${prefix}/${side}`,
                    paths: { '*': ['*/lib/index', '*'] },
                },
                host
            ).resolvedModule;
        });

    function validate(program) {
        const errors = ts
            .getPreEmitDiagnostics(program)
            .filter(d => d.category === ts.DiagnosticCategory.Error);
        if (errors.length) {
            throw new Error(
                ts.formatDiagnosticsWithColorAndContext(errors, {
                    getCanonicalFileName: name => name,
                    getCurrentDirectory: () => compilerHost.getCurrentDirectory(),
                    getNewLine: () => '\n',
                })
            );
        }
    }

    validate(ts.createProgram(Object.keys(files), compilerOptions, host));
    Object.assign(files, comparisonFiles);
    // Validate real declarations first. The comparison-only view uses stricter methods,
    // whose inherited overrides need not satisfy TypeScript's original bivariant rules.
    const comparisonOptions = { ...compilerOptions, skipLibCheck: true };
    let program = ts.createProgram(Object.keys(files), comparisonOptions, host);
    let checker = program.getTypeChecker();

    function fingerprint(symbol) {
        const seen = new Set();
        const texts = new Set();
        function visitSymbol(symbol) {
            symbol = target(checker, symbol);
            if (seen.has(symbol) || symbol.flags & ts.SymbolFlags.TypeParameter) {
                return;
            }
            seen.add(symbol);
            (symbol.declarations || []).forEach(declaration => {
                if (!declaration.getSourceFile().fileName.startsWith(prefix)) {
                    return;
                }
                texts.add(
                    printer.printNode(
                        ts.EmitHint.Unspecified,
                        declaration,
                        declaration.getSourceFile()
                    )
                );
                function visit(node) {
                    if (
                        ts.isTypeReferenceNode(node) ||
                        ts.isTypeQueryNode(node) ||
                        ts.isExpressionWithTypeArguments(node) ||
                        (ts.isImportTypeNode(node) && node.qualifier)
                    ) {
                        const name =
                            node.typeName || node.exprName || node.expression || node.qualifier;
                        const referenced = checker.getSymbolAtLocation(name);
                        if (referenced) {
                            visitSymbol(referenced);
                        }
                    }
                    ts.forEachChild(node, visit);
                }
                visit(declaration);
            });
        }
        visitSymbol(symbol);
        const primary = (symbol.declarations || [])
            .filter(declaration => declaration.getSourceFile().fileName.startsWith(prefix))
            .map(declaration =>
                printer.printNode(ts.EmitHint.Unspecified, declaration, declaration.getSourceFile())
            );
        primary.forEach(text => texts.delete(text));
        return [...primary, ...[...texts].sort()].join('\n');
    }

    ['before', 'after'].forEach(side => {
        const apis = {};
        publicApis[side] = apis;
        Object.keys(side === 'before' ? before : after)
            .filter(file => file.endsWith('/lib/index.d.ts'))
            .forEach(file => {
                const source = program.getSourceFile(`${prefix}/${side}/${file}`);
                if (!source.symbol) {
                    return;
                }
                checker.getExportsOfModule(source.symbol).forEach(exported => {
                    const symbol = target(checker, exported);
                    if (
                        exported.getJsDocTags().some(tag => tag.name === 'internal') ||
                        symbol.getJsDocTags().some(tag => tag.name === 'internal')
                    ) {
                        return;
                    }
                    const key = `${file.split('/')[0]}:${exported.name}`;
                    const api = {
                        packageName: file.split('/')[0],
                        name: exported.name,
                        fingerprint: fingerprint(symbol),
                        hasType: !!(symbol.flags & ts.SymbolFlags.Type),
                        hasValue: !!(symbol.flags & ts.SymbolFlags.Value),
                        checks: [],
                    };
                    apis[key] = api;
                    const declaration = symbol.declarations && symbol.declarations[0];
                    if (!declaration) {
                        throw new Error(`Cannot resolve public API: ${key}`);
                    }
                    const sourceFile = declaration.getSourceFile();

                    function addCheck(text, bidirectional) {
                        const name = `__roosterCompatibility${wrappers.length}`;
                        files[sourceFile.fileName] += `\nexport declare function ${name}${text};\n`;
                        api.checks.push({ file: sourceFile.fileName, name, bidirectional });
                        wrappers.push(name);
                    }

                    if (symbol.flags & ts.SymbolFlags.Type) {
                        const parameters = declaration.typeParameters || [];
                        const generics = parameters.length
                            ? `<${parameters.map(p => p.getText(sourceFile)).join(', ')}>`
                            : '';
                        const argumentsText = parameters.length
                            ? `<${parameters.map(p => p.name.text).join(', ')}>`
                            : '';
                        const type = `${declaration.name.getText(sourceFile)}${argumentsText}`;
                        // Mapped types compare the public shape of classes, not private-member identity.
                        const shape =
                            symbol.flags & ts.SymbolFlags.Class
                                ? `{ [K in keyof ${type}]: ${type}[K] }`
                                : type;
                        addCheck(`${generics}(): ${shape}`, true);
                    }
                    if (symbol.flags & ts.SymbolFlags.Value) {
                        const name = declaration.name
                            ? declaration.name.getText(sourceFile)
                            : exported.name;
                        if (symbol.flags & ts.SymbolFlags.Class) {
                            addCheck(
                                `(): { [K in keyof typeof ${name} as K extends "prototype" ? never : K]: (typeof ${name})[K] }`,
                                false
                            );
                            if (
                                !declaration.modifiers?.some(
                                    m => m.kind === ts.SyntaxKind.AbstractKeyword
                                )
                            ) {
                                addCheck(
                                    `(): new (...args: ConstructorParameters<typeof ${name}>) => ` +
                                        `{ [K in keyof InstanceType<typeof ${name}>]: InstanceType<typeof ${name}>[K] }`,
                                    false
                                );
                            }
                        } else {
                            addCheck(`(): typeof ${name}`, false);
                        }
                    }
                });
            });
    });

    program = ts.createProgram(Object.keys(files), comparisonOptions, host);
    checker = program.getTypeChecker();
    validate(program);

    function checkType(check) {
        const source = program.getSourceFile(check.file);
        const symbol = checker.getExportsOfModule(source.symbol).find(s => s.name === check.name);
        return checker.getTypeOfSymbolAtLocation(symbol, symbol.declarations[0]);
    }

    const changes = [];
    const keys = new Set([...Object.keys(publicApis.before), ...Object.keys(publicApis.after)]);
    keys.forEach(key => {
        const previous = publicApis.before[key];
        const current = publicApis.after[key];
        if (previous?.fingerprint === current?.fingerprint) {
            return;
        }
        let breaking = !current;
        if (previous && current) {
            breaking =
                previous.hasType !== current.hasType ||
                previous.hasValue !== current.hasValue ||
                previous.checks.length !== current.checks.length ||
                previous.checks.some((check, index) => {
                    const oldType = checkType(check);
                    const newType = checkType(current.checks[index]);
                    return (
                        !checker.isTypeAssignableTo(newType, oldType) ||
                        (check.bidirectional && !checker.isTypeAssignableTo(oldType, newType))
                    );
                });
        }
        changes.push({
            api: key,
            packageName: (previous || current).packageName,
            breaking,
            before: previous?.fingerprint || '',
            after: current?.fingerprint || '',
        });
    });
    return changes;
}

function reviewChanges(changes, exceptions, hash) {
    if (!Array.isArray(exceptions)) {
        throw new Error('API compatibility exceptions must be an array.');
    }
    const ids = new Set();
    exceptions.forEach(exception => {
        if (
            !exception ||
            !/^[a-f0-9]{64}$/.test(exception.id) ||
            typeof exception.reason !== 'string' ||
            !exception.reason.trim() ||
            ids.has(exception.id)
        ) {
            throw new Error('Each API exception needs a unique SHA-256 id and a nonempty reason.');
        }
        ids.add(exception.id);
    });
    return changes.map(change => {
        const id = hash(JSON.stringify([change.api, change.before, change.after]));
        const exception = exceptions.find(item => item.id === id);
        return {
            ...change,
            id,
            accepted: change.breaking && !!exception,
            reason: exception?.reason,
        };
    });
}

function checkVersions(previous, current, groups) {
    const errors = [];
    groups.forEach(group => {
        const oldVersion = previous[group];
        const newVersion = current[group];
        const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
        if (!semver.test(oldVersion) || !semver.test(newVersion)) {
            errors.push(`${group}: unsupported version (${oldVersion} -> ${newVersion}).`);
        } else if (Number(newVersion.split('.')[0]) > Number(oldVersion.split('.')[0])) {
            errors.push(
                `${group}: major version increases are prohibited (${oldVersion} -> ${newVersion}).`
            );
        }
    });
    if (JSON.stringify(previous.overrides || {}) !== JSON.stringify(current.overrides || {})) {
        errors.push('Per-package version override changes require a separate release path.');
    }
    return errors;
}

module.exports = { compareApis, reviewChanges, checkVersions };
