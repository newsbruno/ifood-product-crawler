import { describe, expect, it } from 'vitest';

import { formatExecutionSummaryText } from '../format-execution-summary-text.js';

describe('formatExecutionSummaryText', () => {
  it('counts only extracted products as success', () => {
    const text = formatExecutionSummaryText({
      totalInput: 1000,
      totalProcessed: 999,
      extracted: 900,
      unavailable: 50,
      blocked: 30,
      otherErrors: 19,
      pending: 1,
      elapsedMs: 18 * 60_000,
      status: 'completed',
    });

    expect(text).toContain('Total de URLs na entrada: 1000');
    expect(text).toContain('URLs tentadas/processadas: 999');
    expect(text).toContain('Produtos extraídos com sucesso: 900');
    expect(text).toContain('Produtos indisponíveis: 50');
    expect(text).toContain('Páginas bloqueadas pelo anti-bot: 30');
    expect(text).toContain('Erros de processamento: 19');
    expect(text).toContain('Taxa de sucesso entre as processadas: 90,1%');
    expect(text).toContain('Taxa de extração sobre toda a entrada: 90,0%');
    expect(text).toContain('Tempo total de execução: 18 minutos');
    expect(text).toContain('Status da execução: concluída');
  });

  it('shows interrupted status for partial runs', () => {
    const text = formatExecutionSummaryText({
      totalInput: 999,
      totalProcessed: 80,
      extracted: 50,
      unavailable: 12,
      blocked: 18,
      otherErrors: 0,
      pending: 919,
      elapsedMs: 14 * 60 * 60_000,
      status: 'interrupted',
    });

    expect(text).toContain('URLs ainda pendentes: 919');
    expect(text).toContain('Taxa de sucesso entre as processadas: 62,5%');
    expect(text).toContain('Taxa de extração sobre toda a entrada: 5,0%');
    expect(text).toContain('Status da execução: parcial (interrompida)');
  });

  it('formats an empty run without dividing by zero', () => {
    const text = formatExecutionSummaryText({
      totalInput: 0,
      totalProcessed: 0,
      extracted: 0,
      unavailable: 0,
      blocked: 0,
      otherErrors: 0,
      pending: 0,
      elapsedMs: 0,
      status: 'completed',
    });

    expect(text).toContain('Taxa de sucesso entre as processadas: 0,0%');
    expect(text).toContain('Tempo total de execução: 1 minuto');
  });
});
