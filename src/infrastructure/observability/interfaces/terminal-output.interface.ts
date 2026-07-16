export interface TerminalOutput {
  readonly interactive: boolean;
  readonly columns: number;
  write(value: string): void;
}
