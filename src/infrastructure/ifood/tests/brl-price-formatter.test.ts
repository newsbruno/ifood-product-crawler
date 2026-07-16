import { describe, expect, it } from 'vitest';

import { BrlPriceFormatter } from '../brl-price-formatter.js';

describe('BrlPriceFormatter', () => {
  it('formats a numeric price with Brazilian currency rules', () => {
    const formatter = new BrlPriceFormatter();

    expect(formatter.format(17.12)).toBe('R$ 17,12');
  });
});
