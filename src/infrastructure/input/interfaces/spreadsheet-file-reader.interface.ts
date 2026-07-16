export type SpreadsheetCellValue = unknown;
export type SpreadsheetRow = SpreadsheetCellValue[];

export type SpreadsheetSheet = {
  name: string;
  rows: SpreadsheetRow[];
};

export interface SpreadsheetFileReader {
  read(filePath: string): Promise<SpreadsheetSheet[]>;
}
