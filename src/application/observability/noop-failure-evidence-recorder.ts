import type {
  FailureEvidenceCapture,
  FailureEvidenceRecorder,
} from './interfaces/failure-evidence-recorder.interface.js';

export class NoopFailureEvidenceRecorder implements FailureEvidenceRecorder {
  capture(_input: FailureEvidenceCapture): Promise<void> {
    return Promise.resolve();
  }
}
