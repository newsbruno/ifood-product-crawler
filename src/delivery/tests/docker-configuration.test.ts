import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readProjectFile = (path: string): string =>
  readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('Docker delivery configuration', () => {
  it('uses the matching official Playwright image and a non-root runtime', () => {
    const dockerfile = readProjectFile('Dockerfile');
    const packageJson = JSON.parse(readProjectFile('package.json')) as {
      dependencies: { playwright: string };
    };
    const playwrightVersion = packageJson.dependencies.playwright.replace(/^\^/, '');

    expect(dockerfile).toContain(
      `FROM mcr.microsoft.com/playwright:v${playwrightVersion}-noble AS build`,
    );
    expect(dockerfile).toContain(
      `FROM mcr.microsoft.com/playwright:v${playwrightVersion}-noble AS runtime`,
    );
    expect(dockerfile).toContain('RUN npm ci --omit=dev');
    expect(dockerfile).toContain('COPY --chown=pwuser:pwuser database ./database');
    expect(dockerfile).toContain('USER pwuser');
  });

  it('mounts input read-only and persists runtime artifacts', () => {
    const compose = readProjectFile('compose.yaml');

    expect(compose).toContain('source: ./input');
    expect(compose).toContain('target: /app/input');
    expect(compose).toContain('read_only: true');
    expect(compose).toContain('source: ./data');
    expect(compose).toContain('target: /app/data');
    expect(compose).toContain('source: ./evidence');
    expect(compose).toContain('target: /app/evidence');
    expect(compose).toContain('init: true');
  });

  it('keeps local and sensitive artifacts out of the image context', () => {
    const dockerIgnore = readProjectFile('.dockerignore');

    for (const entry of [
      '.git',
      '.agents',
      '.codex',
      'node_modules',
      'data',
      'evidence',
      '*.pdf',
      '*.xlsx',
      '.env.*',
    ]) {
      expect(dockerIgnore.split('\n')).toContain(entry);
    }
  });
});
