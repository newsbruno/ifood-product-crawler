import { z } from 'zod';

export const migrationMetadataSchema = z.object({
  version: z.number().int().positive(),
  name: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});

export type MigrationMetadata = z.infer<typeof migrationMetadataSchema>;
