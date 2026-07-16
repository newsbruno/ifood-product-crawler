import type { Page } from 'playwright';

import type { IfoodItemApiResponse } from './interfaces/ifood-item-api-response.interface.js';

export class IfoodItemApiReader {
  async read(
    page: Page,
    productUrl: string,
    timeoutMs: number,
  ): Promise<IfoodItemApiResponse | null> {
    const parsedUrl = new URL(productUrl);
    const itemId = parsedUrl.searchParams.get('item');
    const merchantId = parsedUrl.pathname.split('/').filter(Boolean).at(-1);

    if (itemId === null || merchantId === undefined) {
      return null;
    }

    const apiUrl = new URL(
      `/site-api/v1/merchants/restaurant/${merchantId}/items/${itemId}`,
      parsedUrl.origin,
    );

    try {
      const response = await page.context().request.get(apiUrl.toString(), {
        timeout: timeoutMs,
      });
      const contentType = response.headers()['content-type'] ?? null;
      const payload =
        contentType?.includes('json') === true
          ? await response.json().catch(() => null)
          : null;

      return {
        status: response.status(),
        contentType,
        retryAfter: response.headers()['retry-after'] ?? null,
        payload,
      };
    } catch {
      return null;
    }
  }
}
