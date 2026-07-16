import { readdir, stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';

export class XlsxInputFileLocator {
  constructor(private readonly projectDirectory = process.cwd()) {}

  async locate(): Promise<string> {
    const preferredPath = resolve(
      this.projectDirectory,
      'input',
      'input.xlsx',
    );

    if (await this.isSupportedFile(preferredPath)) {
      return preferredPath;
    }

    const candidates = [
      ...(await this.findCandidates(resolve(this.projectDirectory, 'input'))),
      ...(await this.findCandidates(this.projectDirectory)),
    ];
    const firstCandidate = candidates[0];

    if (firstCandidate === undefined) {
      throw new Error(
        'Nenhuma planilha XLSX foi encontrada em input/ ou na raiz do projeto',
      );
    }

    return firstCandidate;
  }

  private async findCandidates(directory: string): Promise<string[]> {
    try {
      const entries = await readdir(directory, { withFileTypes: true });

      return entries
        .filter(
          (entry) =>
            entry.isFile() &&
            !entry.name.startsWith('~$') &&
            extname(entry.name).toLowerCase() === '.xlsx',
        )
        .map((entry) => resolve(directory, entry.name))
        .sort((left, right) => left.localeCompare(right));
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return [];
      }
      throw error;
    }
  }

  private async isSupportedFile(filePath: string): Promise<boolean> {
    try {
      return (await stat(filePath)).isFile();
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return false;
      }
      throw error;
    }
  }
}
