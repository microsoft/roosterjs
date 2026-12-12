import * as wordFile from '../../../lib/paste/WordDesktop/processPastedContentFromWordDesktop';
import { ClipboardData, IEditor } from 'roosterjs-content-model-types';
import { cloneModel } from 'roosterjs-content-model-dom';
import { expectEqual, initEditor } from './testUtils';
import { itChromeOnly } from 'roosterjs-content-model-dom/test/testUtils';
import { paste } from 'roosterjs-content-model-core';
import { wordUpperAlphaClipboard } from './htmlTemplates/wordUpperAlphaClipboard';
import {
    wordClipboardContent1,
    wordClipboardContent2,
    wordClipboardContent3,
    wordClipboardContent4,
} from './htmlTemplates/wordClipboardContent';

const ID = 'CM_Paste_From_WORD_E2E';
const clipboardData = <ClipboardData>(<any>{
    types: ['text/plain', 'text/html'],
    text: 'Test\r\nasdsad\r\n',
    image: null,
    files: [],
    rawHtml: '',
    customValues: {},
    htmlFirstLevelChildTags: ['P', 'P'],
    html:
        '<p style="margin:0in 0in 8pt;font-size:11pt;font-family:Calibri, sans-serif">Test</p><p style="margin:0in 0in 8pt;font-size:11pt;font-family:Calibri, sans-serif">asdsad</p>',
});

describe(ID, () => {
    let editor: IEditor = undefined!;

    beforeEach(() => {
        editor = initEditor(ID);
        spyOn(wordFile, 'processPastedContentFromWordDesktop').and.callThrough();
        delete clipboardData.modelBeforePaste;
    });

    afterEach(() => {
        document.getElementById(ID)?.remove();
    });

    [
        { metadata: 'mso-level-number-format:alpha-upper;', style: 'upper-alpha' },
        { metadata: '', style: 'decimal' },
        {
            metadata: 'mso-level-number-format:alpha-upper;mso-level-text:"%1)";',
            style: '"${UpperAlpha}) "',
        },
    ].forEach(({ metadata, style }) => {
        it('Preserve Word list style ' + style + ' with optional level text', () => {
            paste(
                editor,
                style == 'upper-alpha'
                    ? wordUpperAlphaClipboard
                    : {
                          types: ['text/html'],
                          text: '',
                          image: null,
                          customValues: {},
                          rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
                    <style>@list l0:level1 { ${metadata} }</style>
                    </head><body><!--StartFragment-->
                    <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">A.</span>First</p>
                    <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">B.</span>Second</p>
                    <!--EndFragment--></body></html>`,
                      }
            );

            const root = document.getElementById(ID)!;
            const list = root.querySelector('ol')!;

            expect(wordFile.processPastedContentFromWordDesktop).toHaveBeenCalled();
            if (style.startsWith('"')) {
                expect(list.querySelector('li')!.style.listStyleType).toBe('"A) "');
            } else {
                expect(list.style.listStyleType).toBe(style);
            }
            expect(list.querySelectorAll('li').length).toBe(2);
            expect(root.textContent).toBe('FirstSecond');
        });
    });

    itChromeOnly('E2E isolate Word list fonts from following paragraphs and tables', () => {
        paste(editor, {
            types: ['text/html'],
            text: '',
            image: null,
            customValues: {},
            rawHtml: `<html><head>
                <meta name="ProgId" content="Word.Document">
                <style>
                    p { font-family: Aptos, sans-serif; font-size: 10pt; }
                    h1 { font: 14pt Aptos, sans-serif; color: #17294a; }
                    h3 { font-family: Calibri, sans-serif; font-size: 10pt; color: #1f3864; }
                    @list l0:level1 { mso-level-text: %1; }
                    @list l0:level3 { mso-level-text: "%1\\.%2\\.%3"; }
                    @list l1:level1 { mso-level-number-format: bullet; }
                </style>
                </head><body><!--StartFragment-->
                <p>Introduction</p>
                <h1 style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1</span>Section</h1>
                <p><b>Lead:</b> Plain body</p>
                <p style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">x</span><b>Bold lead:</b> Plain bullet</p>
                <h3 style="mso-list:l0 level3 lfo1"><span style="mso-list:Ignore">1.1.1</span>Subsection<span style="font-weight:normal">Normal inline</span></h3>
                <p>Body after subsection</p>
                <table><tr><td><p><b>Owner</b></p></td><td><p>Table body</p></td></tr></table>
                <p>Body after table</p>
                <!--EndFragment--></body></html>`,
        });

        const root = document.getElementById(ID)!;
        const getTextStyle = (text: string) => {
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                if (node.textContent?.trim() == text) {
                    return getComputedStyle(node.parentElement!);
                }
            }

            throw new Error('Missing pasted text: ' + text);
        };

        [
            'Plain body',
            'Plain bullet',
            'Body after subsection',
            'Table body',
            'Body after table',
        ].forEach(text => {
            const style = getTextStyle(text);

            expect(style.color).withContext(text).toBe('rgb(0, 0, 0)');
            expect(style.fontWeight).withContext(text).toBe('400');
            expect(parseFloat(style.fontSize)).withContext(text).toBeCloseTo(13.3333, 2);
            expect(style.fontFamily).withContext(text).toBe('Aptos, sans-serif');
        });
        ['Lead:', 'Bold lead:', 'Owner'].forEach(text => {
            expect(getTextStyle(text).fontWeight).withContext(text).toBe('700');
        });

        expect(getTextStyle('Section').color).toBe('rgb(23, 41, 74)');
        expect(getTextStyle('Subsection').color).toBe('rgb(31, 56, 100)');
        expect(getTextStyle('Subsection').fontWeight).toBe('700');
        expect(getTextStyle('Normal inline').fontWeight).toBe('400');
        expect(getComputedStyle(root.querySelectorAll('ol li')[1]).fontWeight).toBe('700');
    });

    itChromeOnly('E2E preserve Word numbered heading labels and spacing', () => {
        paste(editor, {
            types: ['text/html'],
            text: '',
            image: null,
            customValues: {},
            rawHtml: `<html><head>
                <meta name="ProgId" content="Word.Document">
                <style>
                    h1 { margin: 6pt 0 0 .2in; text-indent: -.2in; font-size: 14pt; }
                    h2 { margin: 10pt 0 0 .4in; text-indent: -.4in; font-size: 12pt; }
                    p { margin: 0 0 8pt; }
                    @list l0:level1 { mso-level-text: %1; }
                    @list l0:level2 { mso-level-text: "%1\\.%2"; }
                    @list l1:level1 { mso-level-number-format: bullet; }
                </style>
                </head><body><!--StartFragment-->
                <p>Introduction</p>
                <h1 style="mso-list:l0 level1 lfo1"><span><span style="mso-list:Ignore">1<span>&nbsp;&nbsp;</span></span></span>Executive summary</h1>
                <p>Summary</p>
                <h1 style="mso-list:l0 level1 lfo1"><span><span style="mso-list:Ignore">2<span>&nbsp;&nbsp;</span></span></span>Details</h1>
                <h2 style="mso-list:l0 level2 lfo1"><span><span style="mso-list:Ignore">2.1<span>&nbsp;&nbsp;</span></span></span>Unified Teams data</h2>
                <h2 style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">2.2<span>&nbsp;&nbsp;</span></span>Next subsection</h2>
                <h1 style="mso-list:l0 level1 lfo1"><span><span style="mso-list:Ignore">3<span>&nbsp;&nbsp;</span></span></span>Next section</h1>
                <h2 style="mso-list:l0 level2 lfo1"><span><span style="mso-list:Ignore">3.1<span>&nbsp;&nbsp;</span></span></span>Restarted subsection</h2>
                <p>Teams</p>
                <p style="mso-list:l1 level1 lfo2">Ordinary bullet</p>
                <!--EndFragment--></body></html>`,
        });

        const root = document.getElementById(ID)!;
        const headings = Array.from(root.querySelectorAll('ol li'));
        const rootLeft = root.getBoundingClientRect().left;
        const labels = ['1', '2', '2.1', '2.2', '3', '3.1'];

        expect(headings.length).toBe(labels.length);
        headings.forEach((heading, index) => {
            const listStyle = getComputedStyle(heading.parentElement!);
            const headingStyle = getComputedStyle(heading);
            const isSubsection = labels[index].indexOf('.') >= 0;

            expect(listStyle.paddingLeft).toBe('0px');
            expect(listStyle.marginTop).toBe('0px');
            expect(listStyle.marginBottom).toBe('0px');
            expect(headingStyle.marginLeft).toBe('0px');
            expect(headingStyle.marginBottom).toBe('0px');
            expect(headingStyle.listStylePosition).toBe('inside');
            expect(headingStyle.listStyleType).toBe('"' + labels[index] + ' "');
            expect(parseFloat(headingStyle.marginTop)).toBeCloseTo(isSubsection ? 13.3333 : 8, 2);
            expect(heading.getBoundingClientRect().left - rootLeft).toBeCloseTo(0, 1);
        });

        expect(getComputedStyle(root.querySelector('ul')!).paddingLeft).toBe('40px');
    });

    itChromeOnly('E2E', () => {
        clipboardData.rawHtml =
            '<html xmlns:o="urn:schemas-microsoft-com:office:office"\r\nxmlns:w="urn:schemas-microsoft-com:office:word"\r\nxmlns:m="http://schemas.microsoft.com/office/2004/12/omml"\r\nxmlns="http://www.w3.org/TR/REC-html40">\r\n\r\n<head>\r\n<meta http-equiv=Content-Type content="text/html; charset=utf-8">\r\n<meta name=ProgId content=Word.Document>\r\n<meta name=Generator content="Microsoft Word 15">\r\n<meta name=Originator content="Microsoft Word 15">\r\n<link rel=File-List\r\nhref="file:///C:/Users/BVALVE~1/AppData/Local/Temp/msohtmlclip1/01/clip_filelist.xml">\r\n<!--[if gte mso 9]><xml>\r\n <o:OfficeDocumentSettings>\r\n  <o:AllowPNG/>\r\n </o:OfficeDocumentSettings>\r\n</xml><![endif]-->\r\n<link rel=themeData\r\nhref="file:///C:/Users/BVALVE~1/AppData/Local/Temp/msohtmlclip1/01/clip_themedata.thmx">\r\n<link rel=colorSchemeMapping\r\nhref="file:///C:/Users/BVALVE~1/AppData/Local/Temp/msohtmlclip1/01/clip_colorschememapping.xml">\r\n<!--[if gte mso 9]><xml>\r\n <w:WordDocument>\r\n  <w:View>Normal</w:View>\r\n  <w:Zoom>0</w:Zoom>\r\n  <w:TrackMoves/>\r\n  <w:TrackFormatting/>\r\n  <w:PunctuationKerning/>\r\n  <w:ValidateAgainstSchemas/>\r\n  <w:SaveIfXMLInvalid>false</w:SaveIfXMLInvalid>\r\n  <w:IgnoreMixedContent>false</w:IgnoreMixedContent>\r\n  <w:AlwaysShowPlaceholderText>false</w:AlwaysShowPlaceholderText>\r\n  <w:DoNotPromoteQF/>\r\n  <w:LidThemeOther>EN-US</w:LidThemeOther>\r\n  <w:LidThemeAsian>JA</w:LidThemeAsian>\r\n  <w:LidThemeComplexScript>AR-SA</w:LidThemeComplexScript>\r\n  <w:Compatibility>\r\n   <w:BreakWrappedTables/>\r\n   <w:SnapToGridInCell/>\r\n   <w:WrapTextWithPunct/>\r\n   <w:UseAsianBreakRules/>\r\n   <w:DontGrowAutofit/>\r\n   <w:SplitPgBreakAndParaMark/>\r\n   <w:EnableOpenTypeKerning/>\r\n   <w:DontFlipMirrorIndents/>\r\n   <w:OverrideTableStyleHps/>\r\n  </w:Compatibility>\r\n  <m:mathPr>\r\n   <m:mathFont m:val="Cambria Math"/>\r\n   <m:brkBin m:val="before"/>\r\n   <m:brkBinSub m:val="&#45;-"/>\r\n   <m:smallFrac m:val="off"/>\r\n   <m:dispDef/>\r\n   <m:lMargin m:val="0"/>\r\n   <m:rMargin m:val="0"/>\r\n   <m:defJc m:val="centerGroup"/>\r\n   <m:wrapIndent m:val="1440"/>\r\n   <m:intLim m:val="subSup"/>\r\n   <m:naryLim m:val="undOvr"/>\r\n  </m:mathPr></w:WordDocument>\r\n</xml><![endif]--><!--[if gte mso 9]><xml>\r\n <w:LatentStyles DefLockedState="false" DefUnhideWhenUsed="false"\r\n  DefSemiHidden="false" DefQFormat="false" DefPriority="99"\r\n  LatentStyleCount="376">\r\n  <w:LsdException Locked="false" Priority="0" QFormat="true" Name="Normal"/>\r\n  <w:LsdException Locked="false" Priority="9" QFormat="true" Name="heading 1"/>\r\n  <w:LsdException Locked="false" Priority="9" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="heading 2"/>\r\n  <w:LsdException Locked="false" Priority="9" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="heading 3"/>\r\n  <w:LsdException Locked="false" Priority="9" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="heading 4"/>\r\n  <w:LsdException Locked="false" Priority="9" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="heading 5"/>\r\n  <w:LsdException Locked="false" Priority="9" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="heading 6"/>\r\n  <w:LsdException Locked="false" Priority="9" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="heading 7"/>\r\n  <w:LsdException Locked="false" Priority="9" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="heading 8"/>\r\n  <w:LsdException Locked="false" Priority="9" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="heading 9"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index 4"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index 5"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index 6"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index 7"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index 8"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index 9"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="toc 1"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="toc 2"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="toc 3"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="toc 4"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="toc 5"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="toc 6"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="toc 7"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="toc 8"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="toc 9"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Normal Indent"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="footnote text"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="annotation text"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="header"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="footer"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="index heading"/>\r\n  <w:LsdException Locked="false" Priority="35" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="caption"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="table of figures"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="envelope address"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="envelope return"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="footnote reference"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="annotation reference"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="line number"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="page number"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="endnote reference"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="endnote text"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="table of authorities"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="macro"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="toa heading"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Bullet"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Number"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List 4"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List 5"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Bullet 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Bullet 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Bullet 4"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Bullet 5"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Number 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Number 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Number 4"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Number 5"/>\r\n  <w:LsdException Locked="false" Priority="10" QFormat="true" Name="Title"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Closing"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Signature"/>\r\n  <w:LsdException Locked="false" Priority="1" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="Default Paragraph Font"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Body Text"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Body Text Indent"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Continue"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Continue 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Continue 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Continue 4"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="List Continue 5"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Message Header"/>\r\n  <w:LsdException Locked="false" Priority="11" QFormat="true" Name="Subtitle"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Salutation"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Date"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Body Text First Indent"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Body Text First Indent 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Note Heading"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Body Text 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Body Text 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Body Text Indent 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Body Text Indent 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Block Text"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Hyperlink"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="FollowedHyperlink"/>\r\n  <w:LsdException Locked="false" Priority="22" QFormat="true" Name="Strong"/>\r\n  <w:LsdException Locked="false" Priority="20" QFormat="true" Name="Emphasis"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Document Map"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Plain Text"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="E-mail Signature"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Top of Form"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Bottom of Form"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Normal (Web)"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Acronym"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Address"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Cite"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Code"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Definition"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Keyboard"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Preformatted"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Sample"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Typewriter"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="HTML Variable"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Normal Table"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="annotation subject"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="No List"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Outline List 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Outline List 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Outline List 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Simple 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Simple 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Simple 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Classic 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Classic 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Classic 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Classic 4"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Colorful 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Colorful 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Colorful 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Columns 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Columns 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Columns 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Columns 4"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Columns 5"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Grid 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Grid 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Grid 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Grid 4"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Grid 5"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Grid 6"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Grid 7"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Grid 8"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table List 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table List 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table List 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table List 4"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table List 5"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table List 6"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table List 7"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table List 8"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table 3D effects 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table 3D effects 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table 3D effects 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Contemporary"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Elegant"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Professional"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Subtle 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Subtle 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Web 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Web 2"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Web 3"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Balloon Text"/>\r\n  <w:LsdException Locked="false" Priority="39" Name="Table Grid"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Table Theme"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" Name="Placeholder Text"/>\r\n  <w:LsdException Locked="false" Priority="1" QFormat="true" Name="No Spacing"/>\r\n  <w:LsdException Locked="false" Priority="60" Name="Light Shading"/>\r\n  <w:LsdException Locked="false" Priority="61" Name="Light List"/>\r\n  <w:LsdException Locked="false" Priority="62" Name="Light Grid"/>\r\n  <w:LsdException Locked="false" Priority="63" Name="Medium Shading 1"/>\r\n  <w:LsdException Locked="false" Priority="64" Name="Medium Shading 2"/>\r\n  <w:LsdException Locked="false" Priority="65" Name="Medium List 1"/>\r\n  <w:LsdException Locked="false" Priority="66" Name="Medium List 2"/>\r\n  <w:LsdException Locked="false" Priority="67" Name="Medium Grid 1"/>\r\n  <w:LsdException Locked="false" Priority="68" Name="Medium Grid 2"/>\r\n  <w:LsdException Locked="false" Priority="69" Name="Medium Grid 3"/>\r\n  <w:LsdException Locked="false" Priority="70" Name="Dark List"/>\r\n  <w:LsdException Locked="false" Priority="71" Name="Colorful Shading"/>\r\n  <w:LsdException Locked="false" Priority="72" Name="Colorful List"/>\r\n  <w:LsdException Locked="false" Priority="73" Name="Colorful Grid"/>\r\n  <w:LsdException Locked="false" Priority="60" Name="Light Shading Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="61" Name="Light List Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="62" Name="Light Grid Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="63" Name="Medium Shading 1 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="64" Name="Medium Shading 2 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="65" Name="Medium List 1 Accent 1"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" Name="Revision"/>\r\n  <w:LsdException Locked="false" Priority="34" QFormat="true"\r\n   Name="List Paragraph"/>\r\n  <w:LsdException Locked="false" Priority="29" QFormat="true" Name="Quote"/>\r\n  <w:LsdException Locked="false" Priority="30" QFormat="true"\r\n   Name="Intense Quote"/>\r\n  <w:LsdException Locked="false" Priority="66" Name="Medium List 2 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="67" Name="Medium Grid 1 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="68" Name="Medium Grid 2 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="69" Name="Medium Grid 3 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="70" Name="Dark List Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="71" Name="Colorful Shading Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="72" Name="Colorful List Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="73" Name="Colorful Grid Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="60" Name="Light Shading Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="61" Name="Light List Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="62" Name="Light Grid Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="63" Name="Medium Shading 1 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="64" Name="Medium Shading 2 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="65" Name="Medium List 1 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="66" Name="Medium List 2 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="67" Name="Medium Grid 1 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="68" Name="Medium Grid 2 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="69" Name="Medium Grid 3 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="70" Name="Dark List Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="71" Name="Colorful Shading Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="72" Name="Colorful List Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="73" Name="Colorful Grid Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="60" Name="Light Shading Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="61" Name="Light List Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="62" Name="Light Grid Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="63" Name="Medium Shading 1 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="64" Name="Medium Shading 2 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="65" Name="Medium List 1 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="66" Name="Medium List 2 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="67" Name="Medium Grid 1 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="68" Name="Medium Grid 2 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="69" Name="Medium Grid 3 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="70" Name="Dark List Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="71" Name="Colorful Shading Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="72" Name="Colorful List Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="73" Name="Colorful Grid Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="60" Name="Light Shading Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="61" Name="Light List Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="62" Name="Light Grid Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="63" Name="Medium Shading 1 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="64" Name="Medium Shading 2 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="65" Name="Medium List 1 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="66" Name="Medium List 2 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="67" Name="Medium Grid 1 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="68" Name="Medium Grid 2 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="69" Name="Medium Grid 3 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="70" Name="Dark List Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="71" Name="Colorful Shading Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="72" Name="Colorful List Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="73" Name="Colorful Grid Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="60" Name="Light Shading Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="61" Name="Light List Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="62" Name="Light Grid Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="63" Name="Medium Shading 1 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="64" Name="Medium Shading 2 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="65" Name="Medium List 1 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="66" Name="Medium List 2 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="67" Name="Medium Grid 1 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="68" Name="Medium Grid 2 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="69" Name="Medium Grid 3 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="70" Name="Dark List Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="71" Name="Colorful Shading Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="72" Name="Colorful List Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="73" Name="Colorful Grid Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="60" Name="Light Shading Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="61" Name="Light List Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="62" Name="Light Grid Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="63" Name="Medium Shading 1 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="64" Name="Medium Shading 2 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="65" Name="Medium List 1 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="66" Name="Medium List 2 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="67" Name="Medium Grid 1 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="68" Name="Medium Grid 2 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="69" Name="Medium Grid 3 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="70" Name="Dark List Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="71" Name="Colorful Shading Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="72" Name="Colorful List Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="73" Name="Colorful Grid Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="19" QFormat="true"\r\n   Name="Subtle Emphasis"/>\r\n  <w:LsdException Locked="false" Priority="21" QFormat="true"\r\n   Name="Intense Emphasis"/>\r\n  <w:LsdException Locked="false" Priority="31" QFormat="true"\r\n   Name="Subtle Reference"/>\r\n  <w:LsdException Locked="false" Priority="32" QFormat="true"\r\n   Name="Intense Reference"/>\r\n  <w:LsdException Locked="false" Priority="33" QFormat="true" Name="Book Title"/>\r\n  <w:LsdException Locked="false" Priority="37" SemiHidden="true"\r\n   UnhideWhenUsed="true" Name="Bibliography"/>\r\n  <w:LsdException Locked="false" Priority="39" SemiHidden="true"\r\n   UnhideWhenUsed="true" QFormat="true" Name="TOC Heading"/>\r\n  <w:LsdException Locked="false" Priority="41" Name="Plain Table 1"/>\r\n  <w:LsdException Locked="false" Priority="42" Name="Plain Table 2"/>\r\n  <w:LsdException Locked="false" Priority="43" Name="Plain Table 3"/>\r\n  <w:LsdException Locked="false" Priority="44" Name="Plain Table 4"/>\r\n  <w:LsdException Locked="false" Priority="45" Name="Plain Table 5"/>\r\n  <w:LsdException Locked="false" Priority="40" Name="Grid Table Light"/>\r\n  <w:LsdException Locked="false" Priority="46" Name="Grid Table 1 Light"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="Grid Table 2"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="Grid Table 3"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="Grid Table 4"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="Grid Table 5 Dark"/>\r\n  <w:LsdException Locked="false" Priority="51" Name="Grid Table 6 Colorful"/>\r\n  <w:LsdException Locked="false" Priority="52" Name="Grid Table 7 Colorful"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="Grid Table 1 Light Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="Grid Table 2 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="Grid Table 3 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="Grid Table 4 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="Grid Table 5 Dark Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="Grid Table 6 Colorful Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="Grid Table 7 Colorful Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="Grid Table 1 Light Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="Grid Table 2 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="Grid Table 3 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="Grid Table 4 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="Grid Table 5 Dark Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="Grid Table 6 Colorful Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="Grid Table 7 Colorful Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="Grid Table 1 Light Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="Grid Table 2 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="Grid Table 3 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="Grid Table 4 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="Grid Table 5 Dark Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="Grid Table 6 Colorful Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="Grid Table 7 Colorful Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="Grid Table 1 Light Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="Grid Table 2 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="Grid Table 3 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="Grid Table 4 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="Grid Table 5 Dark Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="Grid Table 6 Colorful Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="Grid Table 7 Colorful Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="Grid Table 1 Light Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="Grid Table 2 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="Grid Table 3 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="Grid Table 4 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="Grid Table 5 Dark Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="Grid Table 6 Colorful Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="Grid Table 7 Colorful Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="Grid Table 1 Light Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="Grid Table 2 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="Grid Table 3 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="Grid Table 4 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="Grid Table 5 Dark Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="Grid Table 6 Colorful Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="Grid Table 7 Colorful Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="46" Name="List Table 1 Light"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="List Table 2"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="List Table 3"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="List Table 4"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="List Table 5 Dark"/>\r\n  <w:LsdException Locked="false" Priority="51" Name="List Table 6 Colorful"/>\r\n  <w:LsdException Locked="false" Priority="52" Name="List Table 7 Colorful"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="List Table 1 Light Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="List Table 2 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="List Table 3 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="List Table 4 Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="List Table 5 Dark Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="List Table 6 Colorful Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="List Table 7 Colorful Accent 1"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="List Table 1 Light Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="List Table 2 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="List Table 3 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="List Table 4 Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="List Table 5 Dark Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="List Table 6 Colorful Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="List Table 7 Colorful Accent 2"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="List Table 1 Light Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="List Table 2 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="List Table 3 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="List Table 4 Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="List Table 5 Dark Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="List Table 6 Colorful Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="List Table 7 Colorful Accent 3"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="List Table 1 Light Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="List Table 2 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="List Table 3 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="List Table 4 Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="List Table 5 Dark Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="List Table 6 Colorful Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="List Table 7 Colorful Accent 4"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="List Table 1 Light Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="List Table 2 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="List Table 3 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="List Table 4 Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="List Table 5 Dark Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="List Table 6 Colorful Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="List Table 7 Colorful Accent 5"/>\r\n  <w:LsdException Locked="false" Priority="46"\r\n   Name="List Table 1 Light Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="47" Name="List Table 2 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="48" Name="List Table 3 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="49" Name="List Table 4 Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="50" Name="List Table 5 Dark Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="51"\r\n   Name="List Table 6 Colorful Accent 6"/>\r\n  <w:LsdException Locked="false" Priority="52"\r\n   Name="List Table 7 Colorful Accent 6"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Mention"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Smart Hyperlink"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Hashtag"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Unresolved Mention"/>\r\n  <w:LsdException Locked="false" SemiHidden="true" UnhideWhenUsed="true"\r\n   Name="Smart Link"/>\r\n </w:LatentStyles>\r\n</xml><![endif]-->\r\n<style>\r\n<!--\r\n /* Font Definitions */\r\n @font-face\r\n\t{font-family:"Cambria Math";\r\n\tpanose-1:2 4 5 3 5 4 6 3 2 4;\r\n\tmso-font-charset:0;\r\n\tmso-generic-font-family:roman;\r\n\tmso-font-pitch:variable;\r\n\tmso-font-signature:-536869121 1107305727 33554432 0 415 0;}\r\n@font-face\r\n\t{font-family:Calibri;\r\n\tpanose-1:2 15 5 2 2 2 4 3 2 4;\r\n\tmso-font-charset:0;\r\n\tmso-generic-font-family:swiss;\r\n\tmso-font-pitch:variable;\r\n\tmso-font-signature:-469750017 -1040178053 9 0 511 0;}\r\n /* Style Definitions */\r\n p.MsoNormal, li.MsoNormal, div.MsoNormal\r\n\t{mso-style-unhide:no;\r\n\tmso-style-qformat:yes;\r\n\tmso-style-parent:"";\r\n\tmargin-top:0in;\r\n\tmargin-right:0in;\r\n\tmargin-bottom:8.0pt;\r\n\tmargin-left:0in;\r\n\tline-height:107%;\r\n\tmso-pagination:widow-orphan;\r\n\tfont-size:11.0pt;\r\n\tfont-family:"Calibri",sans-serif;\r\n\tmso-ascii-font-family:Calibri;\r\n\tmso-ascii-theme-font:minor-latin;\r\n\tmso-fareast-font-family:Calibri;\r\n\tmso-fareast-theme-font:minor-latin;\r\n\tmso-hansi-font-family:Calibri;\r\n\tmso-hansi-theme-font:minor-latin;\r\n\tmso-bidi-font-family:Arial;\r\n\tmso-bidi-theme-font:minor-bidi;\r\n\tmso-fareast-language:EN-US;}\r\n.MsoChpDefault\r\n\t{mso-style-type:export-only;\r\n\tmso-default-props:yes;\r\n\tfont-size:11.0pt;\r\n\tmso-ansi-font-size:11.0pt;\r\n\tmso-bidi-font-size:11.0pt;\r\n\tfont-family:"Calibri",sans-serif;\r\n\tmso-ascii-font-family:Calibri;\r\n\tmso-ascii-theme-font:minor-latin;\r\n\tmso-fareast-font-family:Calibri;\r\n\tmso-fareast-theme-font:minor-latin;\r\n\tmso-hansi-font-family:Calibri;\r\n\tmso-hansi-theme-font:minor-latin;\r\n\tmso-bidi-font-family:Arial;\r\n\tmso-bidi-theme-font:minor-bidi;\r\n\tmso-font-kerning:0pt;\r\n\tmso-ligatures:none;\r\n\tmso-fareast-language:EN-US;}\r\n.MsoPapDefault\r\n\t{mso-style-type:export-only;\r\n\tmargin-bottom:8.0pt;\r\n\tline-height:107%;}\r\n@page WordSection1\r\n\t{size:8.5in 11.0in;\r\n\tmargin:1.0in 1.0in 1.0in 1.0in;\r\n\tmso-header-margin:.5in;\r\n\tmso-footer-margin:.5in;\r\n\tmso-paper-source:0;}\r\ndiv.WordSection1\r\n\t{page:WordSection1;}\r\n-->\r\n</style>\r\n<!--[if gte mso 10]>\r\n<style>\r\n /* Style Definitions */\r\n table.MsoNormalTable\r\n\t{mso-style-name:"Table Normal";\r\n\tmso-tstyle-rowband-size:0;\r\n\tmso-tstyle-colband-size:0;\r\n\tmso-style-noshow:yes;\r\n\tmso-style-priority:99;\r\n\tmso-style-parent:"";\r\n\tmso-padding-alt:0in 5.4pt 0in 5.4pt;\r\n\tmso-para-margin-top:0in;\r\n\tmso-para-margin-right:0in;\r\n\tmso-para-margin-bottom:8.0pt;\r\n\tmso-para-margin-left:0in;\r\n\tline-height:107%;\r\n\tmso-pagination:widow-orphan;\r\n\tfont-size:11.0pt;\r\n\tfont-family:"Calibri",sans-serif;\r\n\tmso-ascii-font-family:Calibri;\r\n\tmso-ascii-theme-font:minor-latin;\r\n\tmso-hansi-font-family:Calibri;\r\n\tmso-hansi-theme-font:minor-latin;\r\n\tmso-bidi-font-family:Arial;\r\n\tmso-bidi-theme-font:minor-bidi;\r\n\tmso-fareast-language:EN-US;}\r\n</style>\r\n<![endif]-->\r\n</head>\r\n\r\n<body lang=EN-US style=\'tab-interval:.5in;word-wrap:break-word\'>\r\n<!--StartFragment-->\r\n\r\n<p class=MsoNormal>Test<o:p></o:p></p>\r\n\r\n<p class=MsoNormal>asdsad</p><!--EndFragment-->\r\n</body>\r\n\r\n</html>\r\n';
        paste(editor, clipboardData);

        const model = cloneModel(editor.getContentModelCopy('connected'), {
            includeCachedElement: false,
        });

        expect(wordFile.processPastedContentFromWordDesktop).toHaveBeenCalled();
        expectEqual(model, {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            text: 'Test',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                fontFamily: 'Calibri, sans-serif',
                                fontSize: '11pt',
                                textColor: 'rgb(0, 0, 0)',
                            },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: {
                        overflowWrap: 'break-word',
                        lineHeight: '1.284',
                        marginTop: '0in',
                        marginRight: '0in',
                        marginBottom: '8pt',
                        marginLeft: '0in',
                    },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: 'asdsad',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                fontFamily: 'Calibri, sans-serif',
                                fontSize: '11pt',
                                textColor: 'rgb(0, 0, 0)',
                            },
                        },
                    ],
                    segmentFormat: { fontFamily: 'Calibri, sans-serif', fontSize: '11pt' },
                    blockType: 'Paragraph',
                    format: {
                        overflowWrap: 'break-word',
                        lineHeight: '1.284',
                        marginTop: '0in',
                        marginRight: '0in',
                        marginBottom: '8pt',
                        marginLeft: '0in',
                    },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                lang: '',
                                backgroundColor: '',
                                fontFamily: '',
                                fontSize: '',
                                fontWeight: '',
                                italic: false,
                                letterSpacing: '',
                                textTransform: '',
                                fontVariantCaps: '',
                                textOffset: '',
                                lineHeight: '',
                                strikethrough: false,
                                spellCheck: '',
                                superOrSubScriptFontSize: '',
                                superOrSubScriptSequence: '',
                                textColor: '',
                                underline: false,
                            },
                        },
                        { segmentType: 'Br', format: {} },
                    ],
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {},
        });
    });

    itChromeOnly('E2E Content with Table, borders and text using windowtext', () => {
        clipboardData.rawHtml =
            '<html><head><meta http-equiv=Content-Type content="text/html; charset=utf-8"><meta name=ProgId content=Word.Document><meta name=Generator content="Microsoft Word 15"><meta name=Originator content="Microsoft Word 15"></head><body> <table class=MsoTableGrid border=1 cellspacing=0 cellpadding=0 style="border-collapse:collapse;border:none;mso-border-alt:solid windowtext .5pt; mso-yfti-tbllook:1184;mso-padding-alt:0in 5.4pt 0in 5.4pt"> <tr style="mso-yfti-irow:0;mso-yfti-firstrow:yes;mso-yfti-lastrow:yes"> <td width=312 valign=top style="width:233.75pt;border:solid windowtext 1.0pt; mso-border-alt:solid windowtext .5pt;padding:0in 5.4pt 0in 5.4pt"> <p class=MsoNormal style="margin-bottom:0in;line-height:normal">Asdasdsad<o:p></o:p></p> </td> <td width=312 valign=top style="width:233.75pt;border:solid windowtext 1.0pt; border-left:none;mso-border-left-alt:solid windowtext .5pt;mso-border-alt: solid windowtext .5pt;padding:0in 5.4pt 0in 5.4pt"> <p class=MsoNormal style="margin-bottom:0in;line-height:normal">asdadasd<o:p></o:p></p> </td> </tr> </table> <p class=MsoNormal><o:p> </o:p></p> <p class=MsoNormal style="color: windowtext; background-color: windowtext;">asdsadasdasdsadasdsadsad<o:p></o:p></p> <p class=MsoNormal><o:p> </o:p></p>  </body> </html>';

        paste(editor, clipboardData);

        const model = editor.getContentModelCopy('connected');

        expect(wordFile.processPastedContentFromWordDesktop).toHaveBeenCalled();
        expectEqual(model, {
            blockGroupType: 'Document',
            blocks: [
                {
                    widths: [],
                    rows: [
                        {
                            height: 0,
                            cells: [
                                {
                                    spanAbove: false,
                                    spanLeft: false,
                                    isHeader: false,
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            segments: [
                                                {
                                                    text: 'Asdasdsad',
                                                    segmentType: 'Text',
                                                    format: { textColor: 'rgb(0, 0, 0)' },
                                                },
                                            ],
                                            blockType: 'Paragraph',
                                            format: {
                                                lineHeight: 'normal',
                                                marginTop: '1em',
                                                marginBottom: '0in',
                                            },
                                            decorator: { tagName: 'p', format: {} },
                                        },
                                    ],
                                    format: {
                                        borderTop: '1pt solid currentcolor',
                                        borderRight: '1pt solid currentcolor',
                                        borderBottom: '1pt solid currentcolor',
                                        borderLeft: '1pt solid currentcolor',
                                        paddingTop: '0in',
                                        paddingRight: '5.4pt',
                                        paddingBottom: '0in',
                                        paddingLeft: '5.4pt',
                                        verticalAlign: 'top',
                                        width: '233.75pt',
                                    },
                                    dataset: {},
                                },
                                {
                                    spanAbove: false,
                                    spanLeft: false,
                                    isHeader: false,
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            segments: [
                                                {
                                                    text: 'asdadasd',
                                                    segmentType: 'Text',
                                                    format: { textColor: 'rgb(0, 0, 0)' },
                                                },
                                            ],
                                            blockType: 'Paragraph',
                                            format: {
                                                lineHeight: 'normal',
                                                marginTop: '1em',
                                                marginBottom: '0in',
                                            },
                                            decorator: { tagName: 'p', format: {} },
                                        },
                                    ],
                                    format: {
                                        borderTop: '1pt solid currentcolor',
                                        borderRight: '1pt solid currentcolor',
                                        borderBottom: '1pt solid currentcolor',
                                        borderLeft: 'medium none currentcolor',
                                        paddingTop: '0in',
                                        paddingRight: '5.4pt',
                                        paddingBottom: '0in',
                                        paddingLeft: '5.4pt',
                                        verticalAlign: 'top',
                                        width: '233.75pt',
                                    },
                                    dataset: {},
                                },
                            ],
                            format: {},
                        },
                    ],
                    blockType: 'Table',
                    format: {
                        useBorderBox: true,
                        borderCollapse: true,
                        legacyTableBorder: '1',
                        cellSpacing: '0',
                        cellPadding: '0',
                    },
                    dataset: {},
                },
                {
                    segments: [
                        { text: ' ', segmentType: 'Text', format: { textColor: 'rgb(0, 0, 0)' } },
                    ],
                    blockType: 'Paragraph',
                    format: { marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: 'asdsadasdasdsadasdsadsad',
                            segmentType: 'Text',
                            format: { textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        { text: ' ', segmentType: 'Text', format: { textColor: 'rgb(0, 0, 0)' } },
                    ],
                    blockType: 'Paragraph',
                    format: { marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                lang: '',
                                backgroundColor: '',
                                fontFamily: '',
                                fontSize: '',
                                fontWeight: '',
                                italic: false,
                                letterSpacing: '',
                                textTransform: '',
                                fontVariantCaps: '',
                                textOffset: '',
                                lineHeight: '',
                                strikethrough: false,
                                spellCheck: '',
                                superOrSubScriptFontSize: '',
                                superOrSubScriptSequence: '',
                                textColor: '',
                                underline: false,
                            },
                        },
                        { segmentType: 'Br', format: {} },
                    ],
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {},
        });
    });

    it('E2E Word Content ', () => {
        paste(editor, wordClipboardContent1);

        const model = editor.getContentModelCopy('connected');

        expect(wordFile.processPastedContentFromWordDesktop).toHaveBeenCalled();
        expectEqual(model, {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text:
                                '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)', italic: true },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                textColor: 'rgb(0, 0, 0)',
                                fontWeight: 'bold',
                            },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text:
                                '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                textColor: 'rgb(0, 0, 0)',
                                fontWeight: 'bold',
                            },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { startNumberOverride: 1, listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: {
                                        lang: 'EN-US',
                                        textColor: 'rgb(0, 0, 0)',
                                        fontWeight: 'bold',
                                    },
                                },
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: '■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: {
                                        lang: 'EN-US',
                                        textColor: 'rgb(0, 0, 0)',
                                        fontWeight: 'bold',
                                    },
                                },
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                textColor: 'rgb(0, 0, 0)',
                                fontWeight: 'bold',
                            },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { startNumberOverride: 1, listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: '■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: {
                                        lang: 'EN-US',
                                        textColor: 'rgb(0, 0, 0)',
                                        fontWeight: 'bold',
                                    },
                                },
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: {
                                        lang: 'EN-US',
                                        textColor: 'rgb(0, 0, 0)',
                                        fontWeight: 'bold',
                                    },
                                },
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                textColor: 'rgb(0, 0, 0)',
                                fontWeight: 'bold',
                            },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { startNumberOverride: 1, listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: '■■■■■■■■',
                                    segmentType: 'Text',
                                    format: {
                                        lang: 'EN-US',
                                        textColor: 'rgb(0, 0, 0)',
                                        fontWeight: 'bold',
                                    },
                                },
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: '■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: {
                                        lang: 'EN-US',
                                        textColor: 'rgb(0, 0, 0)',
                                        fontWeight: 'bold',
                                    },
                                },
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: {
                                        lang: 'EN-US',
                                        textColor: 'rgb(0, 0, 0)',
                                        fontWeight: 'bold',
                                    },
                                },
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                lang: '',
                                backgroundColor: '',
                                fontFamily: '',
                                fontSize: '',
                                fontWeight: '',
                                italic: false,
                                letterSpacing: '',
                                textTransform: '',
                                fontVariantCaps: '',
                                textOffset: '',
                                lineHeight: '',
                                strikethrough: false,
                                spellCheck: '',
                                superOrSubScriptFontSize: '',
                                superOrSubScriptSequence: '',
                                textColor: '',
                                underline: false,
                            },
                        },
                        { segmentType: 'Br', format: {} },
                    ],
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {},
        });
    });

    itChromeOnly('E2E bullet with font color', () => {
        paste(editor, wordClipboardContent2);

        const model = editor.getContentModelCopy('connected');
        expect(wordFile.processPastedContentFromWordDesktop).toHaveBeenCalled();
        expectEqual(model, {
            blockGroupType: 'Document',
            blocks: [
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: {
                            nativeLigatures: 3,
                            nativeKerningThresholdPt: 1,
                            lang: 'EN-US',
                            fontFamily: 'Aptos, sans-serif',
                            fontSize: '12pt',
                            textColor: 'rgb(192, 0, 0)',
                        },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: {
                                startNumberOverride: 1,
                                marginTop: '0cm',
                                listStyleType: 'decimal',
                            },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: { marginTop: '0cm', marginBottom: '0cm', lineHeight: '115%' },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: 'dsfa',
                                    segmentType: 'Text',
                                    format: {
                                        nativeLigatures: 3,
                                        nativeKerningThresholdPt: 1,
                                        lang: 'EN-US',
                                        fontFamily: 'Aptos, sans-serif',
                                        fontSize: '12pt',
                                        textColor: 'rgb(192, 0, 0)',
                                    },
                                },
                            ],
                            segmentFormat: {
                                fontFeatureSettings: 'normal',
                                fontKerning: 'auto',
                                fontFamily: 'Aptos, sans-serif',
                                fontSize: '12pt',
                                textColor: 'rgb(192, 0, 0)',
                            },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: {
                            nativeLigatures: 3,
                            nativeKerningThresholdPt: 1,
                            lang: 'EN-US',
                            fontFamily: 'Aptos, sans-serif',
                            fontSize: '12pt',
                            textColor: 'rgb(192, 0, 0)',
                        },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginTop: '0cm', listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: { marginTop: '0cm', marginBottom: '0cm', lineHeight: '115%' },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: 'dff',
                                    segmentType: 'Text',
                                    format: {
                                        nativeLigatures: 3,
                                        nativeKerningThresholdPt: 1,
                                        lang: 'EN-US',
                                        fontFamily: 'Aptos, sans-serif',
                                        fontSize: '12pt',
                                        textColor: 'rgb(192, 0, 0)',
                                    },
                                },
                            ],
                            segmentFormat: {
                                fontFeatureSettings: 'normal',
                                fontKerning: 'auto',
                                fontFamily: 'Aptos, sans-serif',
                                fontSize: '12pt',
                                textColor: 'rgb(192, 0, 0)',
                            },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: {
                            nativeLigatures: 3,
                            nativeKerningThresholdPt: 1,
                            lang: 'EN-US',
                            fontFamily: 'Aptos, sans-serif',
                            fontSize: '12pt',
                            textColor: 'rgb(192, 0, 0)',
                        },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginTop: '0cm', listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: { marginTop: '0cm', marginBottom: '0cm', lineHeight: '115%' },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: 'fdsfsd',
                                    segmentType: 'Text',
                                    format: {
                                        nativeLigatures: 3,
                                        nativeKerningThresholdPt: 1,
                                        lang: 'EN-US',
                                        fontFamily: 'Aptos, sans-serif',
                                        fontSize: '12pt',
                                        textColor: 'rgb(192, 0, 0)',
                                    },
                                },
                            ],
                            segmentFormat: {
                                fontFeatureSettings: 'normal',
                                fontKerning: 'auto',
                                fontFamily: 'Aptos, sans-serif',
                                fontSize: '12pt',
                                textColor: 'rgb(192, 0, 0)',
                            },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: {
                            nativeLigatures: 3,
                            nativeKerningThresholdPt: 1,
                            lang: 'EN-US',
                            fontFamily: 'Aptos, sans-serif',
                            fontSize: '12pt',
                            textColor: 'rgb(192, 0, 0)',
                        },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginTop: '0cm', listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                        {
                            listType: 'OL',
                            format: {
                                startNumberOverride: 1,
                                marginTop: '0cm',
                                listStyleType: 'lower-alpha',
                            },
                            dataset: { editingInfo: '{"orderedStyleType":5}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {
                        marginTop: '0cm',
                        marginBottom: '0cm',
                        lineHeight: '115%',
                    },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: 'dfsfd',
                                    segmentType: 'Text',
                                    format: {
                                        nativeLigatures: 3,
                                        nativeKerningThresholdPt: 1,
                                        lang: 'EN-US',
                                        fontFamily: 'Aptos, sans-serif',
                                        fontSize: '12pt',
                                        textColor: 'rgb(192, 0, 0)',
                                    },
                                },
                            ],
                            segmentFormat: {
                                fontFeatureSettings: 'normal',
                                fontKerning: 'auto',
                                fontFamily: 'Aptos, sans-serif',
                                fontSize: '12pt',
                                textColor: 'rgb(192, 0, 0)',
                            },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: {
                            nativeLigatures: 3,
                            nativeKerningThresholdPt: 1,
                            lang: 'EN-US',
                            fontFamily: 'Aptos, sans-serif',
                            fontSize: '12pt',
                            textColor: 'rgb(192, 0, 0)',
                        },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginTop: '0cm', listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                        {
                            listType: 'OL',
                            format: {
                                marginTop: '0cm',
                                listStyleType: 'lower-alpha',
                            },
                            dataset: { editingInfo: '{"orderedStyleType":5}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {
                        marginTop: '0cm',
                        marginBottom: '0cm',
                        lineHeight: '115%',
                    },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: 'fd',
                                    segmentType: 'Text',
                                    format: {
                                        nativeLigatures: 3,
                                        nativeKerningThresholdPt: 1,
                                        lang: 'EN-US',
                                        fontFamily: 'Aptos, sans-serif',
                                        fontSize: '12pt',
                                        textColor: 'rgb(192, 0, 0)',
                                    },
                                },
                            ],
                            segmentFormat: {
                                fontFeatureSettings: 'normal',
                                fontKerning: 'auto',
                                fontFamily: 'Aptos, sans-serif',
                                fontSize: '12pt',
                                textColor: 'rgb(192, 0, 0)',
                            },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: {
                            nativeLigatures: 3,
                            nativeKerningThresholdPt: 1,
                            lang: 'EN-US',
                            fontFamily: 'Aptos, sans-serif',
                            fontSize: '12pt',
                            textColor: 'rgb(192, 0, 0)',
                        },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginTop: '0cm', listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: { marginTop: '0cm', marginBottom: '8pt', lineHeight: '115%' },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: 'sdsd',
                                    segmentType: 'Text',
                                    format: {
                                        nativeLigatures: 3,
                                        nativeKerningThresholdPt: 1,
                                        lang: 'EN-US',
                                        fontFamily: 'Aptos, sans-serif',
                                        fontSize: '12pt',
                                        textColor: 'rgb(192, 0, 0)',
                                    },
                                },
                            ],
                            segmentFormat: {
                                fontFeatureSettings: 'normal',
                                fontKerning: 'auto',
                                fontFamily: 'Aptos, sans-serif',
                                fontSize: '12pt',
                                textColor: 'rgb(192, 0, 0)',
                            },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                lang: '',
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: '#000000',
                                backgroundColor: '',
                                fontWeight: '',
                                italic: false,
                                letterSpacing: '',
                                textTransform: '',
                                fontVariantCaps: '',
                                textOffset: '',
                                lineHeight: '',
                                strikethrough: false,
                                spellCheck: '',
                                superOrSubScriptFontSize: '',
                                superOrSubScriptSequence: '',
                                underline: false,
                            },
                        },
                        {
                            segmentType: 'Br',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: 'rgb(0, 0, 0)',
                            },
                        },
                    ],
                    segmentFormat: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: 'rgb(0, 0, 0)',
                    },
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {},
        });
    });

    itChromeOnly('E2E remove bullet padding if margin is in cm units', () => {
        paste(editor, wordClipboardContent3);

        const model = editor.getContentModelCopy('disconnected');

        expect(wordFile.processPastedContentFromWordDesktop).toHaveBeenCalled();
        expectEqual(model, {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-IN', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    widths: [],
                    rows: [
                        {
                            height: 258.733,
                            cells: [
                                {
                                    spanAbove: false,
                                    spanLeft: false,
                                    isHeader: false,
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            segments: [
                                                {
                                                    text: '■■■■■■■■■',
                                                    segmentType: 'Text',
                                                    format: {
                                                        lang: 'EN-IN',
                                                        textColor: 'rgb(0, 0, 0)',
                                                    },
                                                },
                                            ],
                                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                            blockType: 'Paragraph',
                                            format: { overflowWrap: 'break-word' },
                                        },
                                        {
                                            formatHolder: {
                                                isSelected: false,
                                                segmentType: 'SelectionMarker',
                                                format: {
                                                    lang: 'EN-IN',
                                                    textColor: 'rgb(0, 0, 0)',
                                                },
                                            },
                                            levels: [
                                                {
                                                    listType: 'OL',
                                                    format: {
                                                        overflowWrap: 'break-word',
                                                        startNumberOverride: 1,
                                                        listStyleType: 'decimal',
                                                    },
                                                    dataset: {
                                                        editingInfo: '{"orderedStyleType":1}',
                                                    },
                                                },
                                            ],
                                            blockType: 'BlockGroup',
                                            format: { lineHeight: 'normal', marginBottom: '0cm' },
                                            blockGroupType: 'ListItem',
                                            blocks: [
                                                {
                                                    segments: [
                                                        {
                                                            text:
                                                                '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                                            segmentType: 'Text',
                                                            format: {
                                                                lang: 'EN-US',
                                                                textColor: 'rgb(0, 0, 0)',
                                                            },
                                                        },
                                                    ],
                                                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                                    blockType: 'Paragraph',
                                                    format: {
                                                        role: 'presentation',
                                                        overflowWrap: 'break-word',
                                                    },
                                                },
                                            ],
                                        },
                                        {
                                            segments: [
                                                {
                                                    text: '■■■■■',
                                                    segmentType: 'Text',
                                                    format: {
                                                        lang: 'EN-IN',
                                                        textColor: 'rgb(0, 0, 0)',
                                                    },
                                                },
                                            ],
                                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                            blockType: 'Paragraph',
                                            format: { overflowWrap: 'break-word' },
                                        },
                                        {
                                            formatHolder: {
                                                isSelected: false,
                                                segmentType: 'SelectionMarker',
                                                format: {
                                                    lang: 'EN-IN',
                                                    textColor: 'rgb(0, 0, 0)',
                                                },
                                            },
                                            levels: [
                                                {
                                                    listType: 'OL',
                                                    format: {
                                                        overflowWrap: 'break-word',
                                                        listStyleType: 'decimal',
                                                    },
                                                    dataset: {
                                                        editingInfo: '{"orderedStyleType":1}',
                                                    },
                                                },
                                            ],
                                            blockType: 'BlockGroup',
                                            format: { lineHeight: 'normal', marginBottom: '0cm' },
                                            blockGroupType: 'ListItem',
                                            blocks: [
                                                {
                                                    segments: [
                                                        {
                                                            text:
                                                                '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                                            segmentType: 'Text',
                                                            format: {
                                                                lang: 'EN-US',
                                                                textColor: 'rgb(0, 0, 0)',
                                                            },
                                                        },
                                                    ],
                                                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                                    blockType: 'Paragraph',
                                                    format: {
                                                        role: 'presentation',
                                                        overflowWrap: 'break-word',
                                                    },
                                                },
                                            ],
                                        },
                                        {
                                            segments: [
                                                {
                                                    text: '■■■■■',
                                                    segmentType: 'Text',
                                                    format: {
                                                        lang: 'EN-IN',
                                                        textColor: 'rgb(0, 0, 0)',
                                                    },
                                                },
                                            ],
                                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                            blockType: 'Paragraph',
                                            format: { overflowWrap: 'break-word' },
                                        },
                                        {
                                            formatHolder: {
                                                isSelected: false,
                                                segmentType: 'SelectionMarker',
                                                format: {
                                                    lang: 'EN-IN',
                                                    textColor: 'rgb(0, 0, 0)',
                                                },
                                            },
                                            levels: [
                                                {
                                                    listType: 'OL',
                                                    format: {
                                                        overflowWrap: 'break-word',
                                                        listStyleType: 'decimal',
                                                    },
                                                    dataset: {
                                                        editingInfo: '{"orderedStyleType":1}',
                                                    },
                                                },
                                            ],
                                            blockType: 'BlockGroup',
                                            format: { lineHeight: 'normal', marginBottom: '0cm' },
                                            blockGroupType: 'ListItem',
                                            blocks: [
                                                {
                                                    segments: [
                                                        {
                                                            text: '■■■■■■■■■■■■',
                                                            segmentType: 'Text',
                                                            format: {
                                                                lang: 'EN-US',
                                                                textColor: 'rgb(0, 0, 0)',
                                                            },
                                                        },
                                                    ],
                                                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                                    blockType: 'Paragraph',
                                                    format: {
                                                        role: 'presentation',
                                                        overflowWrap: 'break-word',
                                                    },
                                                },
                                            ],
                                        },
                                        {
                                            segments: [
                                                {
                                                    text: '■■■■■■■■■■■',
                                                    segmentType: 'Text',
                                                    format: {
                                                        lang: 'EN-IN',
                                                        textColor: 'rgb(0, 0, 0)',
                                                    },
                                                },
                                            ],
                                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                            blockType: 'Paragraph',
                                            format: { overflowWrap: 'break-word' },
                                        },
                                        {
                                            formatHolder: {
                                                isSelected: false,
                                                segmentType: 'SelectionMarker',
                                                format: {
                                                    lang: 'EN-IN',
                                                    textColor: 'rgb(0, 0, 0)',
                                                },
                                            },
                                            levels: [
                                                {
                                                    listType: 'OL',
                                                    format: {
                                                        overflowWrap: 'break-word',
                                                        listStyleType: 'decimal',
                                                    },
                                                    dataset: {
                                                        editingInfo: '{"orderedStyleType":1}',
                                                    },
                                                },
                                                {
                                                    listType: 'OL',
                                                    format: {
                                                        overflowWrap: 'break-word',
                                                        startNumberOverride: 1,
                                                        listStyleType: 'decimal',
                                                    },
                                                    dataset: {
                                                        editingInfo: '{"orderedStyleType":1}',
                                                    },
                                                },
                                            ],
                                            blockType: 'BlockGroup',
                                            format: { lineHeight: 'normal', marginBottom: '0cm' },
                                            blockGroupType: 'ListItem',
                                            blocks: [
                                                {
                                                    segments: [
                                                        {
                                                            text:
                                                                '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                                            segmentType: 'Text',
                                                            format: {
                                                                lang: 'EN-US',
                                                                textColor: 'rgb(0, 0, 0)',
                                                            },
                                                        },
                                                    ],
                                                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                                    blockType: 'Paragraph',
                                                    format: {
                                                        role: 'presentation',
                                                        overflowWrap: 'break-word',
                                                    },
                                                },
                                            ],
                                        },
                                        {
                                            segments: [
                                                {
                                                    text: '■■■■■■',
                                                    segmentType: 'Text',
                                                    format: {
                                                        lang: 'EN-IN',
                                                        textColor: 'rgb(0, 0, 0)',
                                                    },
                                                },
                                            ],
                                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                            blockType: 'Paragraph',
                                            format: { overflowWrap: 'break-word' },
                                        },
                                        {
                                            formatHolder: {
                                                isSelected: false,
                                                segmentType: 'SelectionMarker',
                                                format: {
                                                    lang: 'EN-IN',
                                                    textColor: 'rgb(0, 0, 0)',
                                                },
                                            },
                                            levels: [
                                                {
                                                    listType: 'OL',
                                                    format: {
                                                        overflowWrap: 'break-word',
                                                        listStyleType: 'decimal',
                                                    },
                                                    dataset: {
                                                        editingInfo: '{"orderedStyleType":1}',
                                                    },
                                                },
                                                {
                                                    listType: 'OL',
                                                    format: {
                                                        overflowWrap: 'break-word',
                                                        startNumberOverride: 1,
                                                        listStyleType: 'decimal',
                                                    },
                                                    dataset: {
                                                        editingInfo: '{"orderedStyleType":1}',
                                                    },
                                                },
                                            ],
                                            blockType: 'BlockGroup',
                                            format: { lineHeight: 'normal', marginBottom: '0cm' },
                                            blockGroupType: 'ListItem',
                                            blocks: [
                                                {
                                                    segments: [
                                                        {
                                                            text:
                                                                '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                                            segmentType: 'Text',
                                                            format: {
                                                                lang: 'EN-US',
                                                                textColor: 'rgb(0, 0, 0)',
                                                            },
                                                        },
                                                    ],
                                                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                                    blockType: 'Paragraph',
                                                    format: {
                                                        role: 'presentation',
                                                        overflowWrap: 'break-word',
                                                    },
                                                },
                                            ],
                                        },
                                        {
                                            segments: [
                                                {
                                                    text: '■■■■■■',
                                                    segmentType: 'Text',
                                                    format: {
                                                        lang: 'EN-IN',
                                                        textColor: 'rgb(0, 0, 0)',
                                                    },
                                                },
                                            ],
                                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                            blockType: 'Paragraph',
                                            format: { overflowWrap: 'break-word' },
                                        },
                                        {
                                            formatHolder: {
                                                isSelected: false,
                                                segmentType: 'SelectionMarker',
                                                format: {
                                                    lang: 'EN-IN',
                                                    textColor: 'rgb(0, 0, 0)',
                                                },
                                            },
                                            levels: [
                                                {
                                                    listType: 'OL',
                                                    format: {
                                                        overflowWrap: 'break-word',
                                                        listStyleType: 'decimal',
                                                    },
                                                    dataset: {
                                                        editingInfo: '{"orderedStyleType":1}',
                                                    },
                                                },
                                                {
                                                    listType: 'OL',
                                                    format: {
                                                        overflowWrap: 'break-word',
                                                        startNumberOverride: 1,
                                                        listStyleType: 'decimal',
                                                    },
                                                    dataset: {
                                                        editingInfo: '{"orderedStyleType":1}',
                                                    },
                                                },
                                            ],
                                            blockType: 'BlockGroup',
                                            format: { lineHeight: 'normal', marginBottom: '0cm' },
                                            blockGroupType: 'ListItem',
                                            blocks: [
                                                {
                                                    segments: [
                                                        {
                                                            text: '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                                            segmentType: 'Text',
                                                            format: {
                                                                lang: 'EN-US',
                                                                textColor: 'rgb(0, 0, 0)',
                                                            },
                                                        },
                                                    ],
                                                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                                    blockType: 'Paragraph',
                                                    format: {
                                                        role: 'presentation',
                                                        overflowWrap: 'break-word',
                                                    },
                                                },
                                            ],
                                        },
                                        {
                                            segments: [
                                                {
                                                    text: '■■■■■■■■■■■■■',
                                                    segmentType: 'Text',
                                                    format: {
                                                        lang: 'EN-IN',
                                                        textColor: 'rgb(0, 0, 0)',
                                                    },
                                                },
                                            ],
                                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                                            blockType: 'Paragraph',
                                            format: { overflowWrap: 'break-word' },
                                        },
                                    ],
                                    format: {
                                        overflowWrap: 'break-word',
                                        borderTop: '1pt solid rgb(163, 163, 163)',
                                        borderRight: '1pt solid rgb(163, 163, 163)',
                                        borderBottom: '1pt solid rgb(163, 163, 163)',
                                        borderLeft: '1pt solid rgb(163, 163, 163)',
                                        paddingTop: '4pt',
                                        paddingRight: '4pt',
                                        paddingBottom: '4pt',
                                        paddingLeft: '4pt',
                                        verticalAlign: 'top',
                                        width: '261pt',
                                        height: '194.05pt',
                                    },
                                    dataset: {},
                                },
                            ],
                            format: { height: '194.05pt' },
                        },
                    ],
                    blockType: 'Table',
                    format: {
                        overflowWrap: 'break-word',
                        marginRight: '6.75pt',
                        marginLeft: '6.75pt',
                        htmlAlign: 'start',
                        width: '580.5pt',
                        useBorderBox: true,
                        borderCollapse: true,
                        legacyTableBorder: '1',
                        cellSpacing: '0',
                        cellPadding: '0',
                    },
                    dataset: {},
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-IN', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                lang: '',
                                backgroundColor: '',
                                fontFamily: '',
                                fontSize: '',
                                fontWeight: '',
                                italic: false,
                                letterSpacing: '',
                                textTransform: '',
                                fontVariantCaps: '',
                                textOffset: '',
                                lineHeight: '',
                                strikethrough: false,
                                spellCheck: '',
                                superOrSubScriptFontSize: '',
                                superOrSubScriptSequence: '',
                                textColor: '',
                                underline: false,
                            },
                        },
                        { segmentType: 'Br', format: {} },
                    ],
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {},
        });
    });

    itChromeOnly('E2E paragraphs that are handled as list and with unneeded styles', () => {
        // The masked fixture has no list definitions or readable markers. Supply its intended type.
        paste(editor, {
            ...wordClipboardContent4,
            rawHtml: wordClipboardContent4.rawHtml?.replace(
                '<head>',
                '<head><style>@list l0:level1 { mso-level-number-format:decimal; }' +
                    '@list l1:level1 { mso-level-number-format:decimal; }' +
                    '@list l2:level1 { mso-level-number-format:decimal; }</style>'
            ),
        });
        const model = editor.getContentModelCopy('disconnected');

        expect(wordFile.processPastedContentFromWordDesktop).toHaveBeenCalled();
        debugger;
        expectEqual(model, {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                    decorator: { tagName: 'h1', format: { fontSize: '2em', fontWeight: 'bold' } },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: {
                                startNumberOverride: 1,
                                marginTop: '1em',
                                listStyleType: 'decimal',
                            },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: { marginBottom: '2pt' },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginTop: '1em', listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: { marginBottom: '2pt' },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                        {
                            text: '■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                            link: { format: { name: '_Int_hqC0OfdX' }, dataset: {} },
                        },
                        {
                            text: '■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                    decorator: { tagName: 'h1', format: { fontSize: '2em', fontWeight: 'bold' } },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: {
                                marginTop: '1em',
                                listStyleType: 'decimal',
                                startNumberOverride: 1,
                            },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: { marginBottom: '2pt' },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginTop: '1em', listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: { marginBottom: '2pt' },
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'black', italic: true },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                fontFamily: '"Aptos Light", sans-serif',
                                textColor: 'rgb(127, 127, 127)',
                            },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: {
                        overflowWrap: 'break-word',
                        textAlign: 'center',
                        marginTop: '0in',
                        marginRight: '0in',
                        marginBottom: '20pt',
                        marginLeft: '0.25in',
                    },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                    decorator: { tagName: 'h1', format: { fontSize: '2em', fontWeight: 'bold' } },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                fontFamily: 'Aptos, sans-serif',
                                fontSize: '9pt',
                                textColor: 'rgb(37, 37, 37)',
                            },
                        },
                        {
                            text: '■■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                fontFamily: 'Aptos, sans-serif',
                                textColor: 'rgb(52, 171, 255)',
                            },
                        },
                        {
                            text: '■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                fontFamily: 'Aptos, sans-serif',
                                fontSize: '9pt',
                                textColor: 'rgb(37, 37, 37)',
                            },
                        },
                        {
                            text: '■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                fontFamily: 'Aptos, sans-serif',
                                textColor: 'rgb(52, 171, 255)',
                            },
                        },
                        {
                            text: '■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                fontFamily: 'Aptos, sans-serif',
                                fontSize: '9pt',
                                textColor: 'rgb(0, 0, 0)',
                            },
                        },
                        {
                            text: '■■■■■■',
                            segmentType: 'Text',
                            format: {
                                lang: 'EN-US',
                                fontFamily: 'Aptos, sans-serif',
                                textColor: 'rgb(52, 171, 255)',
                            },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                    decorator: { tagName: 'h2', format: { fontSize: '1.5em', fontWeight: 'bold' } },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text:
                                '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: {
                                marginTop: '1em',
                                listStyleType: 'decimal',
                                startNumberOverride: 1,
                            },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginTop: '1em', listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text:
                                        '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    formatHolder: {
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                        format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                    },
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginTop: '1em', listStyleType: 'decimal' },
                            dataset: { editingInfo: '{"orderedStyleType":1}' },
                        },
                    ],
                    blockType: 'BlockGroup',
                    format: {},
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            segments: [
                                {
                                    text: '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                                    segmentType: 'Text',
                                    format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                                },
                            ],
                            segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                            blockType: 'Paragraph',
                            format: { role: 'presentation', overflowWrap: 'break-word' },
                        },
                    ],
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text: '■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            text:
                                '■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word', marginTop: '1em', marginBottom: '1em' },
                    decorator: { tagName: 'p', format: {} },
                },
                {
                    segments: [
                        {
                            text: '■■■■',
                            segmentType: 'Text',
                            format: { lang: 'EN-US', textColor: 'rgb(0, 0, 0)' },
                        },
                    ],
                    segmentFormat: { textColor: 'rgb(0, 0, 0)' },
                    blockType: 'Paragraph',
                    format: { overflowWrap: 'break-word' },
                },
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                lang: '',
                                backgroundColor: '',
                                fontFamily: '',
                                fontSize: '',
                                fontWeight: '',
                                italic: false,
                                letterSpacing: '',
                                textTransform: '',
                                fontVariantCaps: '',
                                textOffset: '',
                                lineHeight: '',
                                strikethrough: false,
                                spellCheck: '',
                                superOrSubScriptFontSize: '',
                                superOrSubScriptSequence: '',
                                textColor: '',
                                underline: false,
                            },
                        },
                        { segmentType: 'Br', format: {} },
                    ],
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {},
        });
    });
});
