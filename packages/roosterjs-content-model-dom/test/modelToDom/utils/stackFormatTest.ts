import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { stackFormat } from '../../../lib/modelToDom/utils/stackFormat';

describe('stackFormat', () => {
    it('no tag', () => {
        const context = createModelToDomContext();
        const format = {
            fontSize: '10px',
        };
        const callback = jasmine.createSpy().and.callFake(() => {
            expect(context.implicitFormat).toBe(format);
        });

        context.implicitFormat = format;

        stackFormat(context, null, callback);

        expect(callback).toHaveBeenCalled();
        expect(context.implicitFormat).toEqual({
            fontSize: '10px',
        });
    });

    it('has a tag', () => {
        const context = createModelToDomContext();
        const callback = jasmine.createSpy().and.callFake(() => {
            expect(context.implicitFormat).toEqual({
                underline: true,
                textColor: undefined,
            });
            context.implicitFormat.fontSize = '10px';
        });

        stackFormat(context, 'a', callback);

        expect(callback).toHaveBeenCalled();
        expect(context.implicitFormat).toEqual({});
    });

    it('has a tag and throw', () => {
        const context = createModelToDomContext();
        const callback = jasmine.createSpy().and.callFake(() => {
            expect(context.implicitFormat).toEqual({
                underline: true,
                textColor: undefined,
            });
            context.implicitFormat.fontSize = '10px';
            throw new Error('test');
        });

        const func = () => stackFormat(context, 'a', callback);

        expect(func).toThrow();
        expect(callback).toHaveBeenCalled();
        expect(context.implicitFormat).toEqual({});
    });

    it('has nodeStack', () => {
        const context = createModelToDomContext();
        context.listFormat.nodeStack = ['testNode'] as any;
        const callback = jasmine.createSpy().and.callFake(() => {
            expect(context.listFormat.nodeStack).toEqual([]);
            context.listFormat.nodeStack.push('innerNode' as any);
        });
        stackFormat(context, 'a', callback);

        expect(callback).toHaveBeenCalled();
        expect(context.listFormat.nodeStack).toEqual(['testNode'] as any);
    });

    it('block format leaves out decorations that are turned on, without changing the format', () => {
        const context = createModelToDomContext();
        const format = {
            underline: true,
            strikethrough: true,
            italic: true,
            fontWeight: 'bold',
            textColor: 'red',
        };
        const callback = jasmine.createSpy().and.callFake(() => {
            expect(context.implicitFormat).toEqual({
                fontSize: '10px',
                italic: true,
                fontWeight: 'bold',
                textColor: 'red',
            });
        });

        context.implicitFormat = { fontSize: '10px' };

        stackFormat(context, format, callback, true /*isBlock*/);

        expect(callback).toHaveBeenCalled();
        expect(context.implicitFormat).toEqual({ fontSize: '10px' });
        expect(format).toEqual({
            underline: true,
            strikethrough: true,
            italic: true,
            fontWeight: 'bold',
            textColor: 'red',
        });
    });

    it('block format keeps decorations that are turned off', () => {
        const context = createModelToDomContext();
        const callback = jasmine.createSpy().and.callFake(() => {
            expect(context.implicitFormat).toEqual({
                underline: false,
                strikethrough: false,
            });
        });

        context.implicitFormat = { underline: true, strikethrough: true };

        stackFormat(
            context,
            { underline: false, strikethrough: false },
            callback,
            true /*isBlock*/
        );

        expect(callback).toHaveBeenCalled();
        expect(context.implicitFormat).toEqual({ underline: true, strikethrough: true });
    });

    it('format that is not for a block keeps its decorations', () => {
        const context = createModelToDomContext();
        const callback = jasmine.createSpy().and.callFake(() => {
            expect(context.implicitFormat).toEqual({
                underline: true,
                strikethrough: true,
            });
        });

        stackFormat(context, { underline: true, strikethrough: true }, callback);

        expect(callback).toHaveBeenCalled();
        expect(context.implicitFormat).toEqual({});
    });
});
