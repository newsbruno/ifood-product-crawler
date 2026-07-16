import { z } from 'zod';

export const migrationStatusItemSchema = z.object({
  version: z.number().int().positive(),
  name: z.string().trim().min(1),
  checksum: z.string().regex(/^[a-f0-9]{64}$/),
  status: z.enum(['applied', 'pending']),
  appliedAt: z.string().datetime().nullable(),
});

export const migrationStatusSchema = z.object({
  databasePath: z.string().trim().min(1),
  appliedCount: z.number().int().nonnegative(),
  pendingCount: z.number().int().nonnegative(),
  migrations: z.array(migrationStatusItemSchema),
});

export type MigrationStatus = z.infer<typeof migrationStatusSchema>;
