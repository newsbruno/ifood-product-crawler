import { describe, expect, it } from 'vitest';

import { HttpUrlNormalizer } from '../http-url-normalizer.js';

describe('HttpUrlNormalizer', () => {
  it('trims the URL and removes its fragment', () => {
    const normalizer = new HttpUrlNormalizer();

    expect(normalizer.normalize('  https://example.com/product?item=1#details  ')).toBe(
      'https://example.com/product?item=1',
    );
  });

  it('rejects an invalid URL', () => {
    const normalizer = new HttpUrlNormalizer();

    expect(() => normalizer.normalize('not-a-url')).toThrowError('URL is invalid');
  });

  it('rejects unsupported protocols', () => {
    const normalizer = new HttpUrlNormalizer();

    expect(() => normalizer.normalize('ftp://example.com/file')).toThrowError(
      'URL protocol must be HTTP or HTTPS',
    );
  });
});
