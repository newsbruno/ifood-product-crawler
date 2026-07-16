import { describe, expect, it } from 'vitest';

import { IfoodMetadataSanitizer } from '../ifood-metadata-sanitizer.js';

describe('IfoodMetadataSanitizer', () => {
  it('removes malformed product metadata', () => {
    const sanitizer = new IfoodMetadataSanitizer();

    expect(
      sanitizer.sanitize({
        title: '| undefined | iFood',
        imageUrl:
          'https://static.ifood-static.com.br/image/upload/t_high/webapp/assets/logo-ifood.png',
      }),
    ).toEqual({ title: null, imageUrl: null });
  });

  it('keeps product metadata', () => {
    const sanitizer = new IfoodMetadataSanitizer();
    const metadata = {
      title: 'Product | Store | iFood',
      imageUrl: 'https://static.ifood-static.com.br/image/upload/product.jpeg',
    };

    expect(sanitizer.sanitize(metadata)).toEqual(metadata);
  });
});
