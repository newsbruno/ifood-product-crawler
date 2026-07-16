import type { CrawlRunSummary } from './schemas/crawl-run-summary.schema.js';

export interface ExecutionSummaryTextCounts {
  totalInput: number;
  totalProcessed: number;
  extracted: number;
  unavailable: number;
  blocked: number;
  otherErrors: number;
  pending: number;
  elapsedMs: number;
  status: string;
}

export function formatExecutionSummaryText(
  counts: ExecutionSummaryTextCounts,
): string {
  const successes = counts.extracted;
  const rate =
    counts.totalProcessed === 0
      ? 0
      : (successes / counts.totalProcessed) * 100;
  const rateText = rate.toFixed(1).replace('.', ',');
  const overallRate =
    counts.totalInput === 0
      ? 0
      : (successes / counts.totalInput) * 100;
  const overallRateText = overallRate.toFixed(1).replace('.', ',');
  const minutes = Math.max(1, Math.round(counts.elapsedMs / 60_000));
  const minutesLabel = minutes === 1 ? 'minuto' : 'minutos';

  const statusLabel = counts.status === 'completed'
    ? 'concluída'
    : 'parcial (interrompida)';

  return [
    `Total de URLs na entrada: ${counts.totalInput}`,
    `URLs tentadas/processadas: ${counts.totalProcessed}`,
    `Produtos extraídos com sucesso: ${successes}`,
    `Produtos indisponíveis: ${counts.unavailable}`,
    `Páginas bloqueadas pelo anti-bot: ${counts.blocked}`,
    `Erros de processamento: ${counts.otherErrors}`,
    `URLs ainda pendentes: ${counts.pending}`,
    `Taxa de sucesso entre as processadas: ${rateText}%`,
    `Taxa de extração sobre toda a entrada: ${overallRateText}%`,
    `Tempo total de execução: ${minutes} ${minutesLabel}`,
    `Status da execução: ${statusLabel}`,
    '',
  ].join('\n');
}

export function executionSummaryTextFromRunSummary(
  summary: CrawlRunSummary,
): string {
  const extracted = summary.successes;
  const unavailable = summary.unavailable_count;
  const blocked = summary.blocked_unresolved_count;
  const pending = summary.total_unique - summary.processed;

  return formatExecutionSummaryText({
    totalInput: summary.total_unique,
    totalProcessed: summary.processed,
    extracted,
    unavailable,
    blocked,
    otherErrors: summary.processed - extracted - unavailable - blocked,
    pending,
    elapsedMs: summary.elapsed_ms,
    status: summary.status,
  });
}
