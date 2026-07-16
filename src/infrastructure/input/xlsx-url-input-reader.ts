import { basename } from 'node:path';

import type { UrlInputReader } from '../../application/interfaces/url-input-reader.interface.js';
import type { UrlNormalizer } from '../../application/interfaces/url-normalizer.interface.js';
import {
  urlInputReportSchema,
  type UrlInputReport,
} from '../../application/schemas/url-input-report.schema.js';
import type { InputUrlRecord } from '../../domain/input-url-record.schema.js';
import { HttpUrlNormalizer } from './http-url-normalizer.js';
import type {
  SpreadsheetCellValue,
  SpreadsheetFileReader,
  SpreadsheetSheet,
} from './interfaces/spreadsheet-file-reader.interface.js';
import { ReadExcelFileSpreadsheetReader } from './read-excel-file-spreadsheet-reader.js';

type XlsxUrlInputReaderOptions = {
  columnName: string;
  sheetName?: string;
};

const defaultOptions: XlsxUrlInputReaderOptions = {
  columnName: 'url',
};

export class XlsxUrlInputReader implements UrlInputReader {
  constructor(
    private readonly spreadsheetReader: SpreadsheetFileReader =
      new ReadExcelFileSpreadsheetReader(),
    private readonly urlNormalizer: UrlNormalizer = new HttpUrlNormalizer(),
    private readonly options: XlsxUrlInputReaderOptions = defaultOptions,
  ) { }

  async read(filePath: string): Promise<UrlInputReport> {
    const sheets = await this.spreadsheetReader.read(filePath);
    const sheet = this.selectSheet(sheets);
    const headerRow = sheet.rows[0];

    if (headerRow === undefined) {
      throw new Error('The spreadsheet is empty');
    }

    const columnIndex = this.findColumnIndex(headerRow);
    const records: InputUrlRecord[] = [];
    const firstRowsByUrl = new Map<string, number>();
    let emptyRows = 0;

    sheet.rows.slice(1).forEach((row, index) => {
      const rowNumber = index + 2;
      const rawValue = this.toRawValue(row[columnIndex]);

      if (rawValue.trim().length === 0) {
        emptyRows += 1;
        return;
      }

      try {
        const normalizedUrl = this.urlNormalizer.normalize(rawValue);
        const duplicateOfRowNumber = firstRowsByUrl.get(normalizedUrl) ?? null;

        if (duplicateOfRowNumber === null) {
          firstRowsByUrl.set(normalizedUrl, rowNumber);
        }

        records.push({
          rowNumber,
          rawValue,
          normalizedUrl,
          status: 'valid',
          duplicateOfRowNumber,
          errorMessage: null,
        });
      } catch (error) {
        records.push({
          rowNumber,
          rawValue,
          normalizedUrl: null,
          status: 'invalid',
          duplicateOfRowNumber: null,
          errorMessage: error instanceof Error ? error.message : 'URL is invalid',
        });
      }
    });

    const validRows = records.filter((record) => record.status === 'valid').length;
    const invalidRows = records.length - validRows;
    const duplicateRows = records.filter(
      (record) => record.status === 'valid' && record.duplicateOfRowNumber !== null,
    ).length;

    return urlInputReportSchema.parse({
      sourceFile: basename(filePath),
      sheetName: sheet.name,
      columnName: this.options.columnName,
      totalDataRows: sheet.rows.length - 1,
      emptyRows,
      validRows,
      invalidRows,
      duplicateRows,
      uniqueUrls: firstRowsByUrl.size,
      records,
    });
  }

  private selectSheet(sheets: SpreadsheetSheet[]): SpreadsheetSheet {
    const sheet = this.options.sheetName === undefined
      ? sheets[0]
      : sheets.find((candidate) => candidate.name === this.options.sheetName);

    if (sheet === undefined) {
      throw new Error('The requested spreadsheet sheet was not found');
    }

    return sheet;
  }

  private findColumnIndex(headerRow: SpreadsheetCellValue[]): number {
    const expectedColumnName = this.options.columnName.trim().toLocaleLowerCase('en-US');
    const columnIndex = headerRow.findIndex(
      (cell) => this.toRawValue(cell).trim().toLocaleLowerCase('en-US') === expectedColumnName,
    );

    if (columnIndex === -1) {
      throw new Error(`Column "${this.options.columnName}" was not found`);
    }

    return columnIndex;
  }

  private toRawValue(value: SpreadsheetCellValue | undefined): string {
    if (value === null || value === undefined) {
      return '';
    }

    if (value instanceof Date) {
      return value.toISOString();
    }

    if (['string', 'number', 'boolean'].includes(typeof value)) {
      return String(value);
    }

    return '';
  }
}
