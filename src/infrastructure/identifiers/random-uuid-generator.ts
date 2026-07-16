import { randomUUID } from 'node:crypto';

import type { IdentifierGenerator } from '../../application/interfaces/identifier-generator.interface.js';

export class RandomUuidGenerator implements IdentifierGenerator {
  generate(): string {
    return randomUUID();
  }
}
