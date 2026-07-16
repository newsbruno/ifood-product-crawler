import {
  productCrawlExecutionSchema,
  type ProductCrawlExecution,
} from '../domain/product-crawl-execution.schema.js';
import {
  productCrawlAttemptSchema,
  type ProductCrawlAttempt,
} from '../domain/product-crawl-attempt.schema.js';
import {
  productCrawlObservationSchema,
  type ProductCrawlObservation,
} from '../domain/product-crawl-observation.schema.js';
import { productCrawlOutcomeSchema } from '../domain/product-crawl-outcome.schema.js';
import type { MonotonicClock } from './interfaces/monotonic-clock.interface.js';
import type { ProductCrawler } from './interfaces/product-crawler.interface.js';
import type { ProductCrawlRunnerOptions } from './interfaces/product-crawl-runner-options.interface.js';
import type { Sleeper } from './interfaces/sleeper.interface.js';
import type {
  ProductCrawlRunner as ProductCrawlRunnerContract,
} from './interfaces/product-crawl-runner.interface.js';
import type { RetryPolicy } from './resilience/interfaces/retry-policy.interface.js';
import type { RetryDelayPolicy } from './resilience/interfaces/retry-delay-policy.interface.js';
import type { RunTrafficController } from './resilience/interfaces/run-traffic-controller.interface.js';
import { initialAttemptNumberSchema } from './schemas/initial-attempt-number.schema.js';

export class ProductCrawlRunner implements ProductCrawlRunnerContract {
  constructor(
    private readonly productCrawler: ProductCrawler,
    private readonly clock: MonotonicClock,
    private readonly retryPolicy: RetryPolicy,
    private readonly trafficController: RunTrafficController,
    private readonly retryDelayPolicy: RetryDelayPolicy,
    private readonly sleeper: Sleeper,
  ) {}

  async execute(
    url: string,
    options: ProductCrawlRunnerOptions = {},
  ): Promise<ProductCrawlExecution> {
    const attempts: ProductCrawlAttempt[] = [];
    let attemptNumber = initialAttemptNumberSchema.parse(
      options.initialAttemptNumber ?? 1,
    );

    while (true) {
      await this.trafficController.acquire();
      const startedAt = this.clock.now();
      const observation = await this.executeAttempt(url);
      this.trafficController.observe(observation);
      const durationMs = Math.max(0, Math.round(this.clock.now() - startedAt));
      const retryDecision = this.retryPolicy.evaluate(
        attemptNumber,
        observation.outcome,
      );
      const retryDelay = retryDecision.retry
        ? this.retryDelayPolicy.calculate(
            attemptNumber,
            observation.diagnostics.retryAfter,
          )
        : null;

      const attempt = productCrawlAttemptSchema.parse({
        attemptNumber,
        durationMs,
        diagnostics: observation.diagnostics,
        retryDecision,
        retryDelay,
        outcome: observation.outcome,
      });
      attempts.push(attempt);
      await options.attemptObserver?.observe(attempt);

      if (!retryDecision.retry) {
        return productCrawlExecutionSchema.parse({
          totalDurationMs: attempts.reduce(
            (total, attempt) =>
              total + attempt.durationMs + (attempt.retryDelay?.durationMs ?? 0),
            0,
          ),
          attempts,
          outcome: observation.outcome,
        });
      }

      if (retryDelay === null) {
        throw new Error('Retry delay was not calculated');
      }

      await this.sleeper.sleep(retryDelay.durationMs);
      attemptNumber += 1;
    }
  }

  private async executeAttempt(url: string): Promise<ProductCrawlObservation> {
    try {
      return await this.productCrawler.execute(url);
    } catch {
      return productCrawlObservationSchema.parse({
        diagnostics: {
          requestedUrl: url,
          finalUrl: null,
          documentStatus: null,
          itemResponseStatus: null,
          itemResponseState: 'not_started',
          retryAfter: null,
        },
        outcome: productCrawlOutcomeSchema.parse({
          kind: 'failure',
          result: {
            title: null,
            normal_price: null,
            discount_price: null,
            product_url: url,
            image_url: null,
            status: 'error',
            error_message: 'Unexpected crawl failure',
          },
          error: {
            code: 'NETWORK',
            retryable: true,
            message: 'Unexpected crawl failure',
          },
        }),
      });
    }
  }
}
