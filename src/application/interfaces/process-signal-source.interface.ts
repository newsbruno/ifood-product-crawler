import type { ProcessSignal } from '../schemas/process-signal.schema.js';

export type ProcessSignalListener = (signal: ProcessSignal) => void;

export interface ProcessSignalSource {
  subscribe(listener: ProcessSignalListener): () => void;
}
