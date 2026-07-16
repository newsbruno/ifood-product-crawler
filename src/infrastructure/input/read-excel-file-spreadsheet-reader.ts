import readXlsxFile from 'read-excel-file/node';

import type {
  SpreadsheetFileReader,
  SpreadsheetSheet,
} from './interfaces/spreadsheet-file-reader.interface.js';

export class ReadExcelFileSpreadsheetReader implements SpreadsheetFileReader {
  async read(filePath: string): Promise<SpreadsheetSheet[]> {
    const sheets = await readXlsxFile(filePath);

    return sheets.map((sheet) => ({
      name: sheet.sheet,
      rows: sheet.data,
    }));
  }
}
