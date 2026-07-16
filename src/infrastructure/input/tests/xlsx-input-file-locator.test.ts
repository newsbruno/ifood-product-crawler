import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { XlsxInputFileLocator } from '../xlsx-input-file-locator.js';

const directories: string[] = [];

async function createProjectDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'xlsx-locator-'));
  directories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
});

describe('XlsxInputFileLocator', () => {
  it('prioritizes input/input.xlsx', async () => {
    const projectDirectory = await createProjectDirectory();
    await mkdir(join(projectDirectory, 'input'));
    await writeFile(join(projectDirectory, 'input', 'other.xlsx'), 'other');
    await writeFile(join(projectDirectory, 'input', 'input.xlsx'), 'preferred');

    await expect(
      new XlsxInputFileLocator(projectDirectory).locate(),
    ).resolves.toBe(join(projectDirectory, 'input', 'input.xlsx'));
  });

  it('finds the first XLSX in input before searching the project root', async () => {
    const projectDirectory = await createProjectDirectory();
    await mkdir(join(projectDirectory, 'input'));
    await writeFile(join(projectDirectory, 'root.xlsx'), 'root');
    await writeFile(join(projectDirectory, 'input', 'b.xlsx'), 'b');
    await writeFile(join(projectDirectory, 'input', 'a.xlsx'), 'a');
    await writeFile(join(projectDirectory, 'input', '~$temporary.xlsx'), 'temp');

    await expect(
      new XlsxInputFileLocator(projectDirectory).locate(),
    ).resolves.toBe(join(projectDirectory, 'input', 'a.xlsx'));
  });

  it('falls back to the first XLSX in the project root', async () => {
    const projectDirectory = await createProjectDirectory();
    await writeFile(join(projectDirectory, 'b.xlsx'), 'b');
    await writeFile(join(projectDirectory, 'a.xlsx'), 'a');

    await expect(
      new XlsxInputFileLocator(projectDirectory).locate(),
    ).resolves.toBe(join(projectDirectory, 'a.xlsx'));
  });

  it('reports when no supported input exists', async () => {
    const projectDirectory = await createProjectDirectory();

    await expect(
      new XlsxInputFileLocator(projectDirectory).locate(),
    ).rejects.toThrow('Nenhuma planilha XLSX foi encontrada');
  });
});
