import type { ClassifiedError } from '../../domain/classified-error.schema.js';
import type { ProductPageSnapshot } from '../schemas/product-page-snapshot.schema.js';

export interface ProductPageErrorClassifier {
  classify(snapshot: ProductPageSnapshot): ClassifiedError | null;
}
