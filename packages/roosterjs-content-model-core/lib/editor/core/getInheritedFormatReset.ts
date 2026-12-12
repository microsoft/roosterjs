import type { EditorCore, InheritedFormatReset } from 'roosterjs-content-model-types';

/**
 * @internal
 * No source-owned descendant is a default reference. The built-in scope is
 * deliberately conservative; custom owner CSS requires an explicit provider.
 */
export function getInheritedFormatReset<T extends string>(
    core: EditorCore,
    key: 'lineBreak' | 'hyphens',
    read: (style: CSSStyleDeclaration) => string | undefined,
    write: (style: CSSStyleDeclaration, value?: T) => void,
    normalize: (value: string | undefined) => T | undefined,
    provider?: (physicalRoot: HTMLElement, logicalRoot: HTMLElement) => T | undefined
): InheritedFormatReset<T> | undefined {
    const { physicalRoot, logicalRoot } = core;
    const document = physicalRoot.ownerDocument;
    const view = document.defaultView;
    const settings = core.environment.modelToDomSettings;
    const applier = settings.customized.formatApplierOverride?.[key];
    if (!view || !physicalRoot.isConnected || applier !== undefined) {
        return;
    }
    const provided = !!provider;
    if (
        !provided &&
        (logicalRoot !== physicalRoot ||
            physicalRoot.getRootNode() !== document ||
            hasOwnerRules(document, read))
    ) {
        return;
    }
    const value = normalize(
        provider ? provider(physicalRoot, logicalRoot) : read(view.getComputedStyle(physicalRoot))
    );
    const probe = document.createElement('span');
    write(probe.style, value);
    if (!value || read(probe.style) !== value) {
        return;
    }
    const isCurrent = () =>
        core.physicalRoot === physicalRoot &&
        core.logicalRoot === logicalRoot &&
        physicalRoot.ownerDocument === document &&
        physicalRoot.isConnected &&
        logicalRoot.isConnected &&
        physicalRoot.contains(logicalRoot) &&
        core.environment.modelToDomSettings === settings &&
        settings.customized.formatApplierOverride?.[key] === applier;
    return isCurrent()
        ? {
              value,
              physicalRoot,
              logicalRoot,
              document,
              ownerScope: provided ? 'consumer-provided' : 'host-inherited',
              isCurrent,
          }
        : undefined;
}

function hasOwnerRules(
    document: Document,
    read: (style: CSSStyleDeclaration) => string | undefined
): boolean {
    function containsPolicy(rules: CSSRuleList): boolean {
        return Array.from(rules).some(rule => {
            if (
                rule.type == CSSRule.IMPORT_RULE ||
                ('style' in rule &&
                    (read((rule as CSSStyleRule).style) ||
                        (rule as CSSStyleRule).style.getPropertyValue('all')))
            ) {
                return true;
            }
            return 'cssRules' in rule && containsPolicy((rule as CSSGroupingRule).cssRules);
        });
    }
    try {
        const adopted = (document as Document & { adoptedStyleSheets?: CSSStyleSheet[] })
            .adoptedStyleSheets;
        return [...Array.from(document.styleSheets), ...(adopted || [])].some(sheet =>
            containsPolicy(sheet.cssRules)
        );
    } catch {
        // Cross-origin styles cannot establish an unformatted-owner baseline.
        return true;
    }
}
