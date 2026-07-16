import { z } from 'zod';

export const initialAttemptNumberSchema = z.number().int().positive();
