import type { Page } from 'playwright';

export class JsonLdReader {
  async read(page: Page): Promise<unknown[]> {
    const contents = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();

    return contents.flatMap((content) => {
      try {
        return [JSON.parse(content) as unknown];
      } catch {
        return [];
      }
    });
  }
}
