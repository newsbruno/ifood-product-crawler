import { z } from 'zod';

export const persistedRunConcurrencySchema = z.number().int().positive().max(10);
