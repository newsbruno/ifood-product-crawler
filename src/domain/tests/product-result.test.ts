import { describe, expect, it } from 'vitest';

import { productResultSchema } from '../product-result.schema.js';

const productUrl = 'https://www.ifood.com.br/delivery/store/item?item=123';

describe('productResultSchema', () => {
  it('accepts a successful product with a normal price', () => {
    const result = productResultSchema.safeParse({
      title: 'Chocolate Bar',
      normal_price: 'R$ 9,90',
      discount_price: null,
      product_url: productUrl,
      image_url: null,
      status: 'success',
      error_message: null,
    });

    expect(result.success).toBe(true);
  });

  it('accepts a successful discounted product', () => {
    const result = productResultSchema.safeParse({
      title: 'Coffee',
      normal_price: 'R$ 24,90',
      discount_price: 'R$ 19,90',
      product_url: productUrl,
      image_url: 'https://static.ifood-static.com.br/image.jpg',
      status: 'success',
      error_message: null,
    });

    expect(result.success).toBe(true);
  });

  it('accepts the mapped real product observed during discovery', () => {
    const result = productResultSchema.safeParse({
      title: 'Pastilha Adesiva Sanitária Pinho Harpic 5un Embalagem Econômica',
      normal_price: 'R$ 17,12',
      discount_price: 'R$ 14,55',
      product_url:
        'https://www.ifood.com.br/delivery/sao-paulo-sp/carrefour-hiper---giovani-gronchi-vila-andrade/26dc0387-2264-4566-9f53-0d8b3bdbd994?item=04264723-a92c-4066-999b-cf7e5b219e92',
      image_url:
        'https://static.ifood-static.com.br/image/upload/t_high/pratos/820af392-002c-47b1-bfae-d7ef31743c7f/202512201302_ao0vfapehgj.jpeg',
      status: 'success',
      error_message: null,
    });

    expect(result.success).toBe(true);
  });

  it('rejects a successful product without a title', () => {
    const result = productResultSchema.safeParse({
      title: null,
      normal_price: 'R$ 9,90',
      discount_price: null,
      product_url: productUrl,
      image_url: null,
      status: 'success',
      error_message: null,
    });

    expect(result.success).toBe(false);
  });

  it('rejects a successful product without a price', () => {
    const result = productResultSchema.safeParse({
      title: 'Chocolate Bar',
      normal_price: null,
      discount_price: null,
      product_url: productUrl,
      image_url: null,
      status: 'success',
      error_message: null,
    });

    expect(result.success).toBe(false);
  });

  it('rejects a successful product with an error message', () => {
    const result = productResultSchema.safeParse({
      title: 'Chocolate Bar',
      normal_price: 'R$ 9,90',
      discount_price: null,
      product_url: productUrl,
      image_url: null,
      status: 'success',
      error_message: 'Unexpected message',
    });

    expect(result.success).toBe(false);
  });

  it('accepts an error result with a readable message', () => {
    const result = productResultSchema.safeParse({
      title: null,
      normal_price: null,
      discount_price: null,
      product_url: productUrl,
      image_url: null,
      status: 'error',
      error_message: 'Product unavailable',
    });

    expect(result.success).toBe(true);
  });

  it('accepts partial product data when the final result is blocked', () => {
    const result = productResultSchema.safeParse({
      title: 'Chocolate Bar',
      normal_price: null,
      discount_price: null,
      product_url: productUrl,
      image_url: 'https://static.ifood-static.com.br/image.jpg',
      status: 'error',
      error_message: 'Product request blocked',
    });

    expect(result.success).toBe(true);
  });

  it('rejects an error result without an error message', () => {
    const result = productResultSchema.safeParse({
      title: null,
      normal_price: null,
      discount_price: null,
      product_url: productUrl,
      image_url: null,
      status: 'error',
      error_message: null,
    });

    expect(result.success).toBe(false);
  });

  it('rejects missing output fields', () => {
    const result = productResultSchema.safeParse({
      title: 'Chocolate Bar',
      normal_price: 'R$ 9,90',
      product_url: productUrl,
      status: 'success',
      error_message: null,
    });

    expect(result.success).toBe(false);
  });
});
