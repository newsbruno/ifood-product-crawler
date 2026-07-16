import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import type {
  SpreadsheetFileReader,
  SpreadsheetSheet,
} from '../interfaces/spreadsheet-file-reader.interface.js';
import { ReadExcelFileSpreadsheetReader } from '../read-excel-file-spreadsheet-reader.js';
import { XlsxUrlInputReader } from '../xlsx-url-input-reader.js';

class StubSpreadsheetFileReader implements SpreadsheetFileReader {
  constructor(private readonly sheets: SpreadsheetSheet[]) {}

  async read(): Promise<SpreadsheetSheet[]> {
    return this.sheets;
  }
}

describe('XlsxUrlInputReader', () => {
  it('preserves rows and reports invalid, empty, and duplicate values', async () => {
    const spreadsheetReader = new StubSpreadsheetFileReader([
      {
        name: 'Products',
        rows: [
          ['URL'],
          [' https://example.com/product?item=1#details '],
          ['https://example.com/product?item=1'],
          ['not-a-url'],
          [null],
        ],
      },
    ]);
    const reader = new XlsxUrlInputReader(spreadsheetReader);

    const report = await reader.read('/tmp/products.xlsx');

    expect(report).toMatchObject({
      sourceFile: 'products.xlsx',
      sheetName: 'Products',
      columnName: 'url',
      totalDataRows: 4,
      emptyRows: 1,
      validRows: 2,
      invalidRows: 1,
      duplicateRows: 1,
      uniqueUrls: 1,
    });
    expect(report.records).toEqual([
      {
        rowNumber: 2,
        rawValue: ' https://example.com/product?item=1#details ',
        normalizedUrl: 'https://example.com/product?item=1',
        status: 'valid',
        duplicateOfRowNumber: null,
        errorMessage: null,
      },
      {
        rowNumber: 3,
        rawValue: 'https://example.com/product?item=1',
        normalizedUrl: 'https://example.com/product?item=1',
        status: 'valid',
        duplicateOfRowNumber: 2,
        errorMessage: null,
      },
      {
        rowNumber: 4,
        rawValue: 'not-a-url',
        normalizedUrl: null,
        status: 'invalid',
        duplicateOfRowNumber: null,
        errorMessage: 'URL is invalid',
      },
    ]);
  });

  it('rejects a spreadsheet without the configured column', async () => {
    const spreadsheetReader = new StubSpreadsheetFileReader([
      { name: 'Products', rows: [['product_link'], ['https://example.com']] },
    ]);
    const reader = new XlsxUrlInputReader(spreadsheetReader);

    await expect(reader.read('/tmp/products.xlsx')).rejects.toThrowError(
      'Column "url" was not found',
    );
  });

  it('reads the supplied official workbook', async () => {
    const reader = new XlsxUrlInputReader(new ReadExcelFileSpreadsheetReader());
    const filePath = resolve('ifood_urls_padrao_item_1000 - JULHO.xlsx');

    const report = await reader.read(filePath);

    expect(report).toMatchObject({
      sourceFile: 'ifood_urls_padrao_item_1000 - JULHO.xlsx',
      sheetName: 'Planilha1',
      columnName: 'url',
      totalDataRows: 999,
      emptyRows: 0,
      validRows: 999,
      invalidRows: 0,
      duplicateRows: 0,
      uniqueUrls: 999,
    });
  });
});
