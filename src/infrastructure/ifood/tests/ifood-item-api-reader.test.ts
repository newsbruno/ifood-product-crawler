import type { APIResponse, Page } from 'playwright';
import { describe, expect, it, vi } from 'vitest';

import { IfoodItemApiReader } from '../ifood-item-api-reader.js';

const productUrl =
  'https://www.ifood.com.br/delivery/sao-paulo-sp/store/11111111-1111-4111-8111-111111111111?item=22222222-2222-4222-8222-222222222222';

function createPage(response: APIResponse): {
  page: Page;
  get: ReturnType<typeof vi.fn>;
} {
  const get = vi.fn(async () => response);
  const page = {
    context: () => ({ request: { get } }),
  } as unknown as Page;

  return { page, get };
}

function createResponse(
  status: number,
  body: unknown,
  contentType = 'application/json',
): APIResponse {
  return {
    status: () => status,
    headers: () => ({ 'content-type': contentType }),
    json: async () => body,
  } as unknown as APIResponse;
}

describe('IfoodItemApiReader', () => {
  it('queries the item endpoint with the current browser session', async () => {
    const responseBody = { code: '00', data: { menu: [] } };
    const { page, get } = createPage(createResponse(200, responseBody));

    await expect(
      new IfoodItemApiReader().read(page, productUrl, 10_000),
    ).resolves.toEqual({
      status: 200,
      contentType: 'application/json',
      retryAfter: null,
      payload: responseBody,
    });
    expect(get).toHaveBeenCalledWith(
      'https://www.ifood.com.br/site-api/v1/merchants/restaurant/11111111-1111-4111-8111-111111111111/items/22222222-2222-4222-8222-222222222222',
      { timeout: 10_000 },
    );
  });

  it('preserves a blocked response for retry classification', async () => {
    const { page } = createPage(createResponse(403, null, 'text/html'));

    await expect(
      new IfoodItemApiReader().read(page, productUrl, 10_000),
    ).resolves.toEqual({
      status: 403,
      contentType: 'text/html',
      retryAfter: null,
      payload: null,
    });
  });

  it('returns null when the URL does not identify an item', async () => {
    const { page, get } = createPage(createResponse(200, {}));

    await expect(
      new IfoodItemApiReader().read(
        page,
        'https://www.ifood.com.br/delivery/sao-paulo-sp/store/merchant',
        10_000,
      ),
    ).resolves.toBeNull();
    expect(get).not.toHaveBeenCalled();
  });
});
