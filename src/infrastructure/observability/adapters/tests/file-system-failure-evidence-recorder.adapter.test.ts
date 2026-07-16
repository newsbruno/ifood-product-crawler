import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { FileSystemFailureEvidenceRecorderAdapter } from '../file-system-failure-evidence-recorder.adapter.js';

describe('FileSystemFailureEvidenceRecorderAdapter', () => {
  it('writes capped, redacted HTML, PNG, and metadata artifacts', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'failure-evidence-'));
    const recorder = new FileSystemFailureEvidenceRecorderAdapter(directory, 1);
    const source = {
      readHtml: () =>
        Promise.resolve(
          '<html data-access_token="secret"><body>Bearer abc.def</body></html>',
        ),
      takeScreenshot: () => Promise.resolve(Uint8Array.from([1, 2, 3])),
    };

    try {
      await recorder.capture({
        requestedUrl: 'https://example.com/product?item=1',
        finalUrl: 'https://example.com/challenge',
        errorCode: 'BLOCKED',
        observedAt: '2026-07-13T12:00:00.000Z',
        source,
      });
      await recorder.capture({
        requestedUrl: 'https://example.com/product?item=2',
        finalUrl: null,
        errorCode: 'TIMEOUT',
        observedAt: '2026-07-13T12:01:00.000Z',
        source,
      });

      const files = readdirSync(directory).sort();
      expect(files).toHaveLength(3);
      const htmlFile = files.find((file) => file.endsWith('.html'));
      const metadataFile = files.find((file) => file.endsWith('.json'));
      expect(htmlFile).toBeDefined();
      expect(metadataFile).toBeDefined();
      expect(readFileSync(join(directory, htmlFile!), 'utf8')).toContain(
        '[REDACTED]',
      );
      expect(
        JSON.parse(readFileSync(join(directory, metadataFile!), 'utf8')),
      ).toMatchObject({
        error_code: 'BLOCKED',
        requested_url: 'https://example.com/product?item=1',
      });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('ignores unselected network failures', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'failure-evidence-'));
    const recorder = new FileSystemFailureEvidenceRecorderAdapter(directory);

    try {
      await recorder.capture({
        requestedUrl: 'https://example.com/product?item=1',
        finalUrl: null,
        errorCode: 'NETWORK',
        observedAt: '2026-07-13T12:00:00.000Z',
        source: {
          readHtml: () => Promise.resolve('<html></html>'),
          takeScreenshot: () => Promise.resolve(Uint8Array.from([])),
        },
      });
      expect(readdirSync(directory)).toEqual([]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
