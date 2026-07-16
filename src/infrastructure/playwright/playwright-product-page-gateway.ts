import { errors, type Page, type Response } from 'playwright';

import type { ProductPageGateway } from '../../application/interfaces/product-page-gateway.interface.js';
import type { FailureEvidenceRecorder } from '../../application/observability/interfaces/failure-evidence-recorder.interface.js';
import type { FailureEvidenceSelector } from '../../application/observability/interfaces/failure-evidence-selector.interface.js';
import { NoopFailureEvidenceRecorder } from '../../application/observability/noop-failure-evidence-recorder.js';
import { NoopFailureEvidenceSelector } from '../../application/observability/noop-failure-evidence-selector.js';
import { ProductPageLoadError } from '../../application/product-page-load-error.js';
import {
  productPageSnapshotSchema,
  type ProductPageSnapshot,
} from '../../application/schemas/product-page-snapshot.schema.js';
import { IfoodMetadataSanitizer } from '../ifood/ifood-metadata-sanitizer.js';
import { IfoodItemApiReader } from '../ifood/ifood-item-api-reader.js';
import type { IfoodItemApiResponse } from '../ifood/interfaces/ifood-item-api-response.interface.js';
import { ChallengeDetector } from './challenge-detector.js';
import { DomProductReader } from './dom-product-reader.js';
import { EmbeddedProductReader } from './embedded-product-reader.js';
import { JsonLdReader } from './json-ld-reader.js';
import { PageMetadataReader } from './page-metadata-reader.js';
import { PlaywrightBrowserManager } from './playwright-browser-manager.js';
import type { PlaywrightProductPageGatewayDependencies } from './interfaces/playwright-product-page-gateway-dependencies.interface.js';
import type { PlaywrightProductPageGatewayOptions } from './interfaces/playwright-product-page-gateway-options.interface.js';

type ItemResponseObservation =
  | { state: 'not_expected'; response: null }
  | { state: 'received'; response: Response }
  | { state: 'timed_out'; response: null };

export const defaultPlaywrightProductPageGatewayOptions: PlaywrightProductPageGatewayOptions = {
  navigationTimeoutMs: 30_000,
  responseTimeoutMs: 10_000,
};

export class PlaywrightProductPageGateway implements ProductPageGateway {
  private readonly metadataReader: PageMetadataReader;
  private readonly metadataSanitizer: IfoodMetadataSanitizer;
  private readonly itemApiReader: IfoodItemApiReader;
  private readonly embeddedProductReader: EmbeddedProductReader;
  private readonly jsonLdReader: JsonLdReader;
  private readonly domProductReader: DomProductReader;
  private readonly challengeDetector: ChallengeDetector;
  private readonly options: PlaywrightProductPageGatewayOptions;
  private readonly evidenceSelector: FailureEvidenceSelector;
  private readonly evidenceRecorder: FailureEvidenceRecorder;

  constructor(
    private readonly browserManager: PlaywrightBrowserManager,
    dependencies: PlaywrightProductPageGatewayDependencies = {},
  ) {
    this.metadataReader = dependencies.metadataReader ?? new PageMetadataReader();
    this.metadataSanitizer =
      dependencies.metadataSanitizer ?? new IfoodMetadataSanitizer();
    this.itemApiReader = dependencies.itemApiReader ?? new IfoodItemApiReader();
    this.embeddedProductReader =
      dependencies.embeddedProductReader ?? new EmbeddedProductReader();
    this.jsonLdReader = dependencies.jsonLdReader ?? new JsonLdReader();
    this.domProductReader = dependencies.domProductReader ?? new DomProductReader();
    this.challengeDetector =
      dependencies.challengeDetector ?? new ChallengeDetector();
    this.options = dependencies.options ?? defaultPlaywrightProductPageGatewayOptions;
    this.evidenceSelector =
      dependencies.evidenceSelector ?? new NoopFailureEvidenceSelector();
    this.evidenceRecorder =
      dependencies.evidenceRecorder ?? new NoopFailureEvidenceRecorder();
  }

  async load(url: string): Promise<ProductPageSnapshot> {
    const context = await this.browserManager.getContext();
    const page = await context.newPage();
    const itemId = new URL(url).searchParams.get('item');

    try {
      const itemResponsePromise = this.observeItemResponse(page, itemId);
      let documentResponse: Response | null;

      try {
        documentResponse = await page.goto(url, {
          waitUntil: 'domcontentloaded',
          timeout: this.options.navigationTimeoutMs,
        });
      } catch (error) {
        if (error instanceof errors.TimeoutError) {
          await this.captureEvidence(page, url, 'TIMEOUT');
          throw new ProductPageLoadError(
            {
              code: 'TIMEOUT',
              retryable: true,
              message: 'Page navigation timed out',
            },
            this.createLoadFailureDiagnostics(url),
          );
        }

        await this.captureEvidence(page, url, 'NETWORK');
        throw new ProductPageLoadError(
          {
            code: 'NETWORK',
            retryable: true,
            message: 'Page navigation failed',
          },
          this.createLoadFailureDiagnostics(url),
        );
      }

      // A 403 document is a PerimeterX denial: the item API never fires on
      // that page, so waiting for it (or probing it directly) only adds the
      // full response timeout to every blocked attempt.
      const blockedDocument = documentResponse?.status() === 403;
      const observedItemResponse: ItemResponseObservation = blockedDocument
        ? { state: itemId === null ? 'not_expected' : 'timed_out', response: null }
        : await itemResponsePromise;
      const observedItemResponseData = await this.readItemResponse(
        observedItemResponse.response,
      );
      const fallbackItemResponse =
        observedItemResponse.state === 'timed_out' && !blockedDocument
          ? await this.itemApiReader.read(
              page,
              url,
              this.options.responseTimeoutMs,
            )
          : null;
      const itemResponse = observedItemResponseData ?? fallbackItemResponse;
      const itemResponseState =
        itemResponse === null ? observedItemResponse.state : 'received';

      const snapshot = productPageSnapshotSchema.parse({
        requestedUrl: url,
        finalUrl: page.url(),
        documentStatus: documentResponse?.status() ?? null,
        documentRetryAfter: documentResponse?.headers()['retry-after'] ?? null,
        metadata: this.metadataSanitizer.sanitize(await this.metadataReader.read(page)),
        jsonLdPayloads: await this.jsonLdReader.read(page),
        embeddedProduct: await this.embeddedProductReader.read(page),
        domProduct: await this.domProductReader.read(page),
        challengeDetected: await this.challengeDetector.isDetected(page),
        itemResponseState,
        itemResponse,
      });
      const evidenceErrorCode = this.evidenceSelector.select(snapshot);
      if (evidenceErrorCode !== null) {
        await this.captureEvidence(page, url, evidenceErrorCode);
      }
      return snapshot;
    } finally {
      await this.browserManager.closePage(page);
    }
  }

  private async observeItemResponse(
    page: Page,
    itemId: string | null,
  ): Promise<ItemResponseObservation> {
    if (itemId === null) {
      return { state: 'not_expected', response: null };
    }

    try {
      const response = await page.waitForResponse(
        (response) => response.url().includes(`/items/${itemId}`),
        { timeout: this.options.responseTimeoutMs },
      );
      return { state: 'received', response };
    } catch {
      return { state: 'timed_out', response: null };
    }
  }

  private async readItemResponse(
    response: Response | null,
  ): Promise<IfoodItemApiResponse | null> {
    if (response === null) {
      return null;
    }

    const contentType = response.headers()['content-type'] ?? null;
    const payload = contentType?.includes('json') === true
      ? await response.json().catch(() => null)
      : null;

    return {
      status: response.status(),
      contentType,
      retryAfter: response.headers()['retry-after'] ?? null,
      payload,
    };
  }

  private createLoadFailureDiagnostics(url: string): {
    requestedUrl: string;
    finalUrl: null;
    documentStatus: null;
    itemResponseStatus: null;
    itemResponseState: 'not_started';
    retryAfter: null;
  } {
    return {
      requestedUrl: url,
      finalUrl: null,
      documentStatus: null,
      itemResponseStatus: null,
      itemResponseState: 'not_started',
      retryAfter: null,
    };
  }

  private captureEvidence(
    page: Page,
    requestedUrl: string,
    errorCode: Parameters<FailureEvidenceRecorder['capture']>[0]['errorCode'],
  ): Promise<void> {
    return this.evidenceRecorder.capture({
      requestedUrl,
      finalUrl: page.url() === 'about:blank' ? null : page.url(),
      errorCode,
      observedAt: new Date().toISOString(),
      source: {
        readHtml: () => page.content(),
        takeScreenshot: () => page.screenshot({ fullPage: true }),
      },
    });
  }
}
