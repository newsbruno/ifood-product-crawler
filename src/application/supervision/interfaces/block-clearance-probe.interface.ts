export interface BlockClearanceProbe {
  isClear(): Promise<boolean>;
}
