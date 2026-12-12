import { normalizeLineBreak, readLineBreak, writeLineBreak } from 'roosterjs-content-model-dom';
import type { EditorCore, EditorOptions, LineBreakReset } from 'roosterjs-content-model-types';

/**
 * @internal
 * No source-owned descendant is a default reference. The built-in scope is
 * deliberately conservative; custom owner CSS requires an explicit provider.
 */
export function getLineBreakReset(
    core: EditorCore,
    provider?: EditorOptions['lineBreakDefault']
): LineBreakReset | undefined {
    const { physicalRoot, logicalRoot } = core;
    const document = physicalRoot.ownerDocument;
    const view = document.defaultView;
    const settings = core.environment.modelToDomSettings;
    const applier = settings.customized.formatApplierOverride?.lineBreak;
    if (!view || !physicalRoot.isConnected || applier !== undefined) {
        return;
    }
    const provided = !!provider;
    if (
        !provided &&
        (logicalRoot !== physicalRoot ||
            physicalRoot.getRootNode() !== document ||
            hasOwnerRules(document))
    ) {
        return;
    }
    const value = normalizeLineBreak(
        provider
            ? provider(physicalRoot, logicalRoot)
            : view.getComputedStyle(physicalRoot).lineBreak
    );
    const probe = document.createElement('span');
    writeLineBreak(probe.style, value);
    if (!value || readLineBreak(probe.style) !== value) {
        return;
    }
    const isCurrent = () =>
        core.physicalRoot === physicalRoot &&
        core.logicalRoot === logicalRoot &&
        physicalRoot.ownerDocument === document &&
        physicalRoot.isConnected &&
        core.environment.modelToDomSettings === settings &&
        settings.customized.formatApplierOverride?.lineBreak === applier;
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

function hasOwnerRules(document: Document): boolean {
    function containsPolicy(rules: CSSRuleList): boolean {
        return Array.from(rules).some(rule => {
            if (
                rule.type == CSSRule.IMPORT_RULE ||
                ('style' in rule &&
                    (readLineBreak((rule as CSSStyleRule).style) ||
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
