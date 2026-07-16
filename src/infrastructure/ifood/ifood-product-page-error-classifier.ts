import type { ProductPageErrorClassifier } from '../../application/interfaces/product-page-error-classifier.interface.js';
import type { ProductPageSnapshot } from '../../application/schemas/product-page-snapshot.schema.js';
import {
  classifiedErrorSchema,
  type ClassifiedError,
} from '../../domain/classified-error.schema.js';

export class IfoodProductPageErrorClassifier implements ProductPageErrorClassifier {
  classify(snapshot: ProductPageSnapshot): ClassifiedError | null {
    const forbiddenResponse = this.findResponse(snapshot, (status) => status === 403);
    if (snapshot.challengeDetected || forbiddenResponse !== null) {
      return this.createError(
        'BLOCKED',
        true,
        'Product request blocked',
        forbiddenResponse,
      );
    }

    const rateLimitedResponse = this.findResponse(snapshot, (status) => status === 429);
    if (rateLimitedResponse !== null) {
      return this.createError(
        'RATE_LIMITED',
        true,
        'Product request rate limited',
        rateLimitedResponse,
      );
    }

    const timedOutResponse = this.findResponse(snapshot, (status) => status === 408);
    if (timedOutResponse !== null) {
      return this.createError(
        'TIMEOUT',
        true,
        'Product request timed out',
        timedOutResponse,
      );
    }

    if (this.isUnavailableRedirect(snapshot)) {
      return this.createError(
        'TIMEOUT',
        true,
        'Product availability could not be confirmed after redirect',
      );
    }

    const notFoundResponse = this.findResponse(snapshot, (status) => status === 404);
    if (notFoundResponse !== null) {
      return this.createError(
        'NOT_FOUND',
        false,
        'Product not found',
        notFoundResponse,
      );
    }

    const serverResponse = this.findResponse(
      snapshot,
      (status) => status >= 500 && status <= 599,
    );
    if (serverResponse !== null) {
      return this.createError(
        'SERVER_ERROR',
        true,
        'Product service unavailable',
        serverResponse,
      );
    }

    if (snapshot.itemResponseState === 'timed_out') {
      return classifiedErrorSchema.parse({
        code: 'TIMEOUT',
        retryable: true,
        message: 'Product response timed out',
      });
    }

    return null;
  }

  private findResponse(
    snapshot: ProductPageSnapshot,
    predicate: (status: number) => boolean,
  ): { status: number; retryAfter: string | null } | null {
    if (
      snapshot.itemResponse !== null &&
      predicate(snapshot.itemResponse.status)
    ) {
      return {
        status: snapshot.itemResponse.status,
        retryAfter: snapshot.itemResponse.retryAfter,
      };
    }

    if (snapshot.documentStatus !== null && predicate(snapshot.documentStatus)) {
      return {
        status: snapshot.documentStatus,
        retryAfter: snapshot.documentRetryAfter,
      };
    }

    return null;
  }

  private isUnavailableRedirect(snapshot: ProductPageSnapshot): boolean {
    const finalUrl = new URL(snapshot.finalUrl);
    return finalUrl.pathname === '/' && snapshot.itemResponse === null;
  }

  private createError(
    code: ClassifiedError['code'],
    retryable: boolean,
    message: string,
    response: { status: number; retryAfter: string | null } | null = null,
  ): ClassifiedError {
    return classifiedErrorSchema.parse({
      code,
      retryable,
      message,
      ...(response === null ? {} : { httpStatus: response.status }),
      ...(response?.retryAfter === null || response?.retryAfter === undefined
        ? {}
        : { retryAfter: response.retryAfter }),
    });
  }
}
