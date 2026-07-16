import type { RawPrice } from '../../domain/partial-product.schema.js';

export class BrlPriceFormatter {
  private readonly formatter = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  format(value: RawPrice): string {
    if (typeof value === 'string') {
      const normalized = value.replace(/\s+/g, ' ').trim();

      if (/^\d+(\.\d+)?$/.test(normalized)) {
        return this.formatter.format(Number(normalized)).replace(/\u00a0/g, ' ');
      }

      return normalized;
    }

    return this.formatter.format(value).replace(/\u00a0/g, ' ');
  }
}
