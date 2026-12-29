import { ContentModelWithDataset, ListMetadataFormat } from 'roosterjs-content-model-types';
import {
    getListMetadata,
    updateListMetadata,
} from '../../../lib/modelApi/metadata/updateListMetadata';

describe('getListMetadata', () => {
    it('No value', () => {
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {},
        };
        const result = getListMetadata(list);

        expect(result).toBeNull();
    });

    it('Empty value', () => {
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: '',
            },
        };
        const result = getListMetadata(list);

        expect(result).toBeNull();
    });

    it('Full valid value, return original value', () => {
        const listFormat: ListMetadataFormat = {
            orderedStyleType: 2,
            unorderedStyleType: 3,
        };
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        };
        const result = getListMetadata(list);

        expect(result).toEqual({
            orderedStyleType: 2,
            unorderedStyleType: 3,
        });
    });

    it('Valid value with custom marker, return original value', () => {
        const listFormat: ListMetadataFormat = {
            unorderedStyleType: 3,
            customMarkerStyle: '★',
        };
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        };
        const result = getListMetadata(list);

        expect(result).toEqual({
            unorderedStyleType: 3,
            customMarkerStyle: '★',
        });
    });

    it('Custom marker is not a string, return null', () => {
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: JSON.stringify({
                    unorderedStyleType: 3,
                    customMarkerStyle: 5,
                }),
            },
        };
        const result = getListMetadata(list);

        expect(result).toBeNull();
    });
});

describe('updateListMetadata', () => {
    it('No value', () => {
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {},
        };
        const callback = jasmine.createSpy('callback').and.returnValue(null);

        updateListMetadata(list, callback);

        expect(callback).toHaveBeenCalledWith(null);
        expect(list).toEqual({
            dataset: {},
        });
    });

    it('Empty value', () => {
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: '',
            },
        };
        const callback = jasmine.createSpy('callback').and.returnValue(null);

        updateListMetadata(list, callback);

        expect(callback).toHaveBeenCalledWith(null);
        expect(list).toEqual({
            dataset: {},
        });
    });

    it('Full valid value, return original value', () => {
        const listFormat: ListMetadataFormat = {
            orderedStyleType: 2,
            unorderedStyleType: 3,
        };
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        };
        const callback = jasmine.createSpy('callback').and.callFake(format => format);

        updateListMetadata(list, callback);

        expect(callback).toHaveBeenCalledWith(listFormat);
        expect(list).toEqual({
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        });
    });

    it('Full valid value, return partial value', () => {
        const listFormat: ListMetadataFormat = {
            orderedStyleType: 2,
            unorderedStyleType: 3,
        };
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        };
        const callback = jasmine.createSpy('callback').and.returnValue('test');

        updateListMetadata(list, callback);

        expect(callback).toHaveBeenCalledWith(listFormat);
        expect(list).toEqual({
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        });
    });

    it('Full valid value, change value', () => {
        const listFormat: ListMetadataFormat = {
            orderedStyleType: 2,
            unorderedStyleType: 3,
        };
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        };
        const callback = jasmine.createSpy('callback').and.callFake(format => {
            const result = {
                ...format,
                orderedStyleType: 4,
            };
            return result;
        });

        updateListMetadata(list, callback);

        expect(callback).toHaveBeenCalledWith(listFormat);

        listFormat.orderedStyleType = 4;
        expect(list).toEqual({
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        });
    });

    it('Full valid value, return null', () => {
        const listFormat: ListMetadataFormat = {
            orderedStyleType: 2,
            unorderedStyleType: 3,
        };
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        };
        const callback = jasmine.createSpy('callback').and.returnValue(null);

        updateListMetadata(list, callback);

        expect(callback).toHaveBeenCalledWith(listFormat);
        expect(list).toEqual({
            dataset: {},
        });
    });

    it('Partial value, return original value', () => {
        const listFormat: ListMetadataFormat = ({
            a: 'b',
        } as any) as ListMetadataFormat;
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        };
        const callback = jasmine.createSpy('callback').and.callFake(format => format);

        updateListMetadata(list, callback);

        expect(callback).toHaveBeenCalledWith({ a: 'b' });
        expect(list).toEqual({
            dataset: {
                editingInfo: '{"a":"b"}',
            },
        });
    });

    it('Partial value, return a valid value', () => {
        const listFormat: ListMetadataFormat = ({
            a: 'b',
        } as any) as ListMetadataFormat;
        const validFormat: ListMetadataFormat = {
            orderedStyleType: 2,
            unorderedStyleType: 3,
        };
        const list: ContentModelWithDataset<ListMetadataFormat> = {
            dataset: {
                editingInfo: JSON.stringify(listFormat),
            },
        };
        const callback = jasmine.createSpy('callback').and.returnValue(validFormat);

        updateListMetadata(list, callback);

        expect(callback).toHaveBeenCalledWith({ a: 'b' });
        expect(list).toEqual({
            dataset: {
                editingInfo: JSON.stringify(validFormat),
            },
        });
    });
});
