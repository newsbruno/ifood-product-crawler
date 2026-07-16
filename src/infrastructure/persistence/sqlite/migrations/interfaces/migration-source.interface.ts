import type { MigrationDefinition } from '../schemas/migration-definition.schema.js';

export interface MigrationSource {
  load(): MigrationDefinition[];
}
