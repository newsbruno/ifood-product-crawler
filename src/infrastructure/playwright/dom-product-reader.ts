import type { Page } from 'playwright';

export type DomProductSnapshot = {
  title: string | null;
  currentPrice: string | null;
  originalPrice: string | null;
  imageUrl: string | null;
};

export class DomProductReader {
  async read(page: Page): Promise<DomProductSnapshot | null> {
    const product = page.locator('[data-test-id="product-detail"]');

    if ((await product.count()) === 0) {
      return null;
    }

    const readText = async (selector: string): Promise<string | null> => {
      const locator = product.locator(selector).first();
      const value = (await locator.count()) === 0 ? null : await locator.textContent();
      const normalized = value?.replace(/\s+/g, ' ').trim() ?? '';
      return normalized.length === 0 ? null : normalized;
    };
    const readPrice = async (selector: string): Promise<string | null> => {
      const value = await readText(selector);
      return value?.match(/R\$\s*[\d.]+,\d{2}/)?.[0] ?? null;
    };
    const image = product.locator('img.product-detail__image').first();

    return {
      title: await readText('.product-detail__description'),
      currentPrice:
        (await readPrice('.product-card__price--discount')) ??
        (await readPrice('.product-card__price')),
      originalPrice: await readPrice('.product-card__price--original'),
      imageUrl: (await image.count()) === 0 ? null : await image.getAttribute('src'),
    };
  }
}
