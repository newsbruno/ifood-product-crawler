import { createHash } from 'node:crypto';

import type { StringHasher } from '../../application/interfaces/string-hasher.interface.js';

export class Sha256StringHasher implements StringHasher {
  hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
