import { z } from 'zod';

import { migrationMetadataSchema } from './migration-metadata.schema.js';

export const migrationDefinitionSchema = migrationMetadataSchema.extend({
  directoryName: z.string().trim().min(1),
  checksum: z.string().regex(/^[a-f0-9]{64}$/),
  upSql: z.string().trim().min(1),
  downSql: z.string().trim().min(1).nullable(),
});

export type MigrationDefinition = z.infer<typeof migrationDefinitionSchema>;
