import { inspectInputArgumentsSchema } from './schemas/inspect-input-arguments.schema.js';
import { XlsxUrlInputReader } from '../infrastructure/input/xlsx-url-input-reader.js';

const argumentsResult = inspectInputArgumentsSchema.safeParse({
  filePath: process.argv[2],
  sheetName: process.argv[3],
  columnName: process.argv[4] ?? 'url',
});

if (!argumentsResult.success) {
  throw new Error('Usage: npm run inspect:input -- <xlsx-file> [sheet-name] [column-name]');
}

const reader = new XlsxUrlInputReader(undefined, undefined, {
  columnName: argumentsResult.data.columnName,
  ...(argumentsResult.data.sheetName === undefined
    ? {}
    : { sheetName: argumentsResult.data.sheetName }),
});
const report = await reader.read(argumentsResult.data.filePath);
const invalidRecords = report.records.filter((record) => record.status === 'invalid');
const duplicateRecords = report.records.filter(
  (record) => record.status === 'valid' && record.duplicateOfRowNumber !== null,
);

process.stdout.write(
  `${JSON.stringify(
    {
      sourceFile: report.sourceFile,
      sheetName: report.sheetName,
      columnName: report.columnName,
      totalDataRows: report.totalDataRows,
      emptyRows: report.emptyRows,
      validRows: report.validRows,
      invalidRows: report.invalidRows,
      duplicateRows: report.duplicateRows,
      uniqueUrls: report.uniqueUrls,
      invalidRecords,
      duplicateRecords,
      sample: report.records.slice(0, 3),
    },
    null,
    2,
  )}\n`,
);
