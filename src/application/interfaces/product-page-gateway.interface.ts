import type { ProductPageSnapshot } from '../schemas/product-page-snapshot.schema.js';

export interface ProductPageGateway {
  load(url: string): Promise<ProductPageSnapshot>;
}
