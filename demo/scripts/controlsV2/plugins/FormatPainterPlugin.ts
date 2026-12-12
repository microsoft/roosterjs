import { applySegmentFormat, getFormatState } from 'roosterjs-content-model-api';
import {
    ContentModelSegmentFormat,
    EditorPlugin,
    IEditor,
    PluginEvent,
} from 'roosterjs-content-model-types';

const FORMATPAINTERCURSOR_SVG = require('./formatpaintercursor.svg');
const FORMATPAINTERCURSOR_STYLE = `cursor: url("${FORMATPAINTERCURSOR_SVG}") 8.5 16, auto`;
const FORMAT_PAINTER_STYLE_KEY = '_FormatPainter';

/**
 * Format painter handler works together with a format painter button tot let implement format painter functioinality
 */
export interface FormatPainterHandler {
    /**
     * Let editor enter format painter state
     */
    startFormatPainter(): void;
}

/**
 * Format painter plugin helps implement format painter functionality.
 * To use this plugin, you need a button to let editor enter format painter state by calling formatPainterPlugin.startFormatPainter(),
 * then this plugin will handle the rest work.
 */
export class FormatPainterPlugin implements EditorPlugin, FormatPainterHandler {
    private editor: IEditor | null = null;
    private painterFormat: ContentModelSegmentFormat | null = null;
    private resetLineBreak = false;
    private resetHyphens = false;

    getName() {
        return 'FormatPainter';
    }

    initialize(editor: IEditor) {
        this.editor = editor;
    }

    dispose() {
        this.editor = null;
    }

    onPluginEvent(event: PluginEvent) {
        if (this.editor && event.eventType == 'mouseUp') {
            if (this.painterFormat) {
                applySegmentFormat(this.editor, this.painterFormat, {
                    resetLineBreak: this.resetLineBreak,
                    resetHyphens: this.resetHyphens,
                });

                this.setFormatPainterCursor(null);
            }
        }
    }

    private setFormatPainterCursor(format: ContentModelSegmentFormat | null) {
        this.painterFormat = format;

        this.editor?.setEditorStyle(
            FORMAT_PAINTER_STYLE_KEY,
            this.painterFormat ? FORMATPAINTERCURSOR_STYLE : null
        );
    }

    startFormatPainter() {
        if (this.editor) {
            const state = getFormatState(this.editor);
            // Mixed source policy is not uniform absence and must not request reset.
            this.resetLineBreak = state.lineBreak === undefined && !state.isLineBreakMixed;
            this.resetHyphens = state.hyphens === undefined && !state.isHyphensMixed;
            const format = getSegmentFormat(this.editor);

            this.setFormatPainterCursor(format);
        }
    }
}

function getSegmentFormat(editor: IEditor): ContentModelSegmentFormat {
    const formatState = getFormatState(editor);

    return {
        backgroundColor: formatState.backgroundColor,
        fontFamily: formatState.fontName,
        fontSize: formatState.fontSize,
        fontWeight: formatState.isBold ? 'bold' : 'normal',
        italic: formatState.isItalic,
        letterSpacing: formatState.letterSpacing,
        textAutospace: formatState.textAutospace || 'no-autospace',
        ...(formatState.lineBreak ? { lineBreak: formatState.lineBreak } : {}),
        ...(formatState.hyphens ? { hyphens: formatState.hyphens } : {}),
        nativeKerningThresholdPt: formatState.nativeKerningThresholdPt,
        fontKerning:
            formatState.nativeKerningThresholdPt === undefined
                ? formatState.fontKerning || 'auto'
                : undefined,
        strikethrough: formatState.isStrikeThrough,
        strikethroughStyle: formatState.strikethroughStyle,
        strikethroughColor: formatState.strikethroughColor,
        superOrSubScriptSequence: formatState.isSubscript
            ? 'sub'
            : formatState.isSuperscript
            ? 'super'
            : '',
        textColor: formatState.textColor,
        textOffset: formatState.textOffset || '0px',
        textFrames: formatState.textFrames || [],
        textTransform: formatState.textTransform || 'none',
        fontVariantCaps: formatState.fontVariantCaps || 'normal',
        lang: formatState.lang ?? '',
        underline: formatState.isUnderline,
        underlineStyle: formatState.underlineStyle,
        underlineColor: formatState.underlineColor,
    };
}
