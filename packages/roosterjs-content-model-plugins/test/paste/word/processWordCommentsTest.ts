import { processWordComments } from '../../../lib/paste/WordDesktop/processWordComments';

describe('processWordComments', () => {
    [
        'https://example.invalid/reference#_msocom_1',
        '//example.invalid/reference#_msocom_1',
        'reference.html#_msocom_1',
        '/reference#_msocom_1',
        '?document=reference#_msocom_1',
        '#section_msocom_1',
        '#section#_msocom_1',
        '',
    ].forEach(href => {
        it('preserves ordinary href ' + href, () => {
            const element = document.createElement('a');
            element.setAttribute('href', href);
            expect(processWordComments({}, element)).toBeFalse();
        });
    });

    ['#_msocom_1', '#_msocom_11', ' \t#_msocom_1\n'].forEach(href => {
        it('suppresses local comment reference ' + JSON.stringify(href), () => {
            const element = document.createElement('a');
            element.setAttribute('href', href);
            expect(processWordComments({}, element)).toBeTrue();
        });
    });

    it('does not use the resolved document URL to classify a missing href', () => {
        const doc = document.implementation.createHTMLDocument();
        const base = doc.createElement('base');
        base.href = 'https://example.invalid/reference#_msocom_1';
        doc.head.appendChild(base);
        const element = doc.createElement('a');
        element.setAttribute('href', '');
        expect(processWordComments({}, element)).toBeFalse();
        element.removeAttribute('href');
        expect(processWordComments({}, element)).toBeFalse();
    });

    it('does not classify a non-anchor href as a comment', () => {
        const element = document.createElement('span');
        element.setAttribute('href', '#_msocom_1');
        expect(processWordComments({}, element)).toBeFalse();
    });

    [{ 'mso-special-character': 'comment' }, { 'mso-element': 'comment-list' }].forEach(styles => {
        it('retains explicit comment removal for ' + JSON.stringify(styles), () => {
            const element = document.createElement('a');
            element.href = 'https://example.invalid/reference#_msocom_1';
            expect(processWordComments(styles, element)).toBeTrue();
        });
    });
});
