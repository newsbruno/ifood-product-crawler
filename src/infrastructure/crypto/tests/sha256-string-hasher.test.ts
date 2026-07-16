import { describe, expect, it } from 'vitest';

import { Sha256StringHasher } from '../sha256-string-hasher.js';

describe('Sha256StringHasher', () => {
  it('creates a stable lowercase SHA-256 digest', () => {
    expect(new Sha256StringHasher().hash('example')).toBe(
      '50d858e0985ecc7f60418aaf0cc5ab587f42c2570a884095a9e8ccacd0f6545c',
    );
  });
});
