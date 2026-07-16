import { z } from 'zod';

export const processSignals = ['SIGINT', 'SIGTERM'] as const;

export const processSignalSchema = z.enum(processSignals);

export type ProcessSignal = z.infer<typeof processSignalSchema>;
