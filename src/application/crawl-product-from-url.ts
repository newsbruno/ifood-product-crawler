import type { ClassifiedError } from '../domain/classified-error.schema.js';
import type { ProductCrawlDiagnostics } from '../domain/product-crawl-diagnostics.schema.js';
import {
  productCrawlObservationSchema,
  type ProductCrawlObservation,
} from '../domain/product-crawl-observation.schema.js';
import {
  productCrawlOutcomeSchema,
  type ProductCrawlOutcome,
} from '../domain/product-crawl-outcome.schema.js';
import type { NonSuccessProductResult } from '../domain/product-result.schema.js';
import { ProductExtractionError } from './product-extraction-error.js';
import { ProductPageLoadError } from './product-page-load-error.js';
import type { ProductPageGateway } from './interfaces/product-page-gateway.interface.js';
import type { ProductPageErrorClassifier } from './interfaces/product-page-error-classifier.interface.js';
import type { ProductCrawler } from './interfaces/product-crawler.interface.js';
import type { ProductResponseExtractor } from './interfaces/product-response-extractor.interface.js';
import type { ProductPageSnapshot } from './schemas/product-page-snapshot.schema.js';

export class CrawlProductFromUrl implements ProductCrawler {
  constructor(
    private readonly pageGateway: ProductPageGateway,
    private readonly responseExtractor: ProductResponseExtractor,
    private readonly pageErrorClassifier: ProductPageErrorClassifier,
  ) {}

  async execute(url: string): Promise<ProductCrawlObservation> {
    const productUrl = new URL(url).toString();
    let snapshot: ProductPageSnapshot;

    try {
      snapshot = await this.pageGateway.load(productUrl);
    } catch (error) {
      if (error instanceof ProductPageLoadError) {
        return productCrawlObservationSchema.parse({
          diagnostics: error.diagnostics,
          outcome: this.failureFromError(productUrl, error.classifiedError),
        });
      }

      throw error;
    }

    const pageError = this.pageErrorClassifier.classify(snapshot);
    if (pageError !== null) {
      return this.createObservation(
        snapshot,
        this.failureFromSnapshot(snapshot, pageError),
      );
    }

    try {
      const result = this.responseExtractor.extract({
        itemResponsePayload: snapshot.itemResponse?.payload ?? null,
        jsonLdPayloads: snapshot.jsonLdPayloads,
        embeddedProductPayload: snapshot.embeddedProduct,
        metadata: snapshot.metadata,
        domProduct: snapshot.domProduct,
        productUrl,
      });

      return this.createObservation(
        snapshot,
        productCrawlOutcomeSchema.parse({ kind: 'success', result }),
      );
    } catch (error) {
      if (error instanceof ProductExtractionError) {
        return this.createObservation(
          snapshot,
          this.failureFromSnapshot(snapshot, {
            code: error.code,
            retryable: false,
            message: error.message,
          }),
        );
      }

      throw error;
    }
  }

  private createObservation(
    snapshot: ProductPageSnapshot,
    outcome: ProductCrawlOutcome,
  ): ProductCrawlObservation {
    return productCrawlObservationSchema.parse({
      diagnostics: this.createDiagnostics(snapshot),
      outcome,
    });
  }

  private createDiagnostics(
    snapshot: ProductPageSnapshot,
  ): ProductCrawlDiagnostics {
    const commonDiagnostics = {
      requestedUrl: snapshot.requestedUrl,
      finalUrl: snapshot.finalUrl,
      documentStatus: snapshot.documentStatus,
      retryAfter:
        snapshot.itemResponse?.retryAfter ?? snapshot.documentRetryAfter,
    };

    if (snapshot.itemResponseState === 'received') {
      if (snapshot.itemResponse === null) {
        throw new Error('Received item response data was not found');
      }

      return {
        ...commonDiagnostics,
        itemResponseStatus: snapshot.itemResponse.status,
        itemResponseState: 'received',
      };
    }

    return {
      ...commonDiagnostics,
      itemResponseStatus: null,
      itemResponseState: snapshot.itemResponseState,
    };
  }

  private failureFromSnapshot(
    snapshot: ProductPageSnapshot,
    error: ClassifiedError,
  ): ProductCrawlOutcome {
    const unavailable = this.isUnavailable(error.code);
    const result: NonSuccessProductResult = {
      title: unavailable ? null : snapshot.metadata.title,
      normal_price: null,
      discount_price: null,
      product_url: snapshot.requestedUrl,
      image_url: unavailable ? null : snapshot.metadata.imageUrl,
      status: unavailable ? 'unavailable' : 'error',
      error_message: error.message,
    };

    return productCrawlOutcomeSchema.parse({
      kind: 'failure',
      result,
      error,
    });
  }

  private failureFromError(
    productUrl: string,
    error: ClassifiedError,
  ): ProductCrawlOutcome {
    return productCrawlOutcomeSchema.parse({
      kind: 'failure',
      result: {
        title: null,
        normal_price: null,
        discount_price: null,
        product_url: productUrl,
        image_url: null,
        status: this.isUnavailable(error.code) ? 'unavailable' : 'error',
        error_message: error.message,
      },
      error,
    });
  }

  private isUnavailable(code: ClassifiedError['code']): boolean {
    return code === 'NOT_FOUND' || code === 'UNAVAILABLE';
  }
}
