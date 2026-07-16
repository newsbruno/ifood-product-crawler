export type BlockStrategy = 'pause' | 'continue';

export function blockStrategyFromEnv(
  value: string | undefined = process.env.BLOCK_STRATEGY,
): BlockStrategy {
  return value?.trim().toLowerCase() === 'continue' ? 'continue' : 'pause';
}
