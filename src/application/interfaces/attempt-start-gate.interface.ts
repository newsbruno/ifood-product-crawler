export interface AttemptStartGate {
  acquire(): Promise<void>;
}
