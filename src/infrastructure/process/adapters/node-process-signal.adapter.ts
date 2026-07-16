import type {
  ProcessSignalListener,
  ProcessSignalSource,
} from '../../../application/interfaces/process-signal-source.interface.js';

export class NodeProcessSignalAdapter implements ProcessSignalSource {
  subscribe(listener: ProcessSignalListener): () => void {
    const handleSigint = (): void => listener('SIGINT');
    const handleSigterm = (): void => listener('SIGTERM');
    let subscribed = true;

    process.on('SIGINT', handleSigint);
    process.on('SIGTERM', handleSigterm);

    return () => {
      if (!subscribed) {
        return;
      }
      subscribed = false;
      process.off('SIGINT', handleSigint);
      process.off('SIGTERM', handleSigterm);
    };
  }
}
