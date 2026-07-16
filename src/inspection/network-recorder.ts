import type { Page } from 'playwright';

import type { PageInspection } from './page-inspection.schema.js';

export class NetworkRecorder {
  private readonly responses: PageInspection['relevantResponses'] = [];
  private readonly failures: PageInspection['requestFailures'] = [];

  attach(page: Page): void {
    page.on('response', (response) => {
      const contentType = response.headers()['content-type'] ?? null;
      const resourceType = response.request().resourceType();

      if (this.isRelevant(resourceType, contentType)) {
        this.responses.push({
          status: response.status(),
          contentType,
          retryAfter: response.headers()['retry-after'] ?? null,
          resourceType,
          url: response.url(),
        });
      }
    });

    page.on('requestfailed', (request) => {
      this.failures.push({
        errorText: request.failure()?.errorText ?? null,
        resourceType: request.resourceType(),
        url: request.url(),
      });
    });
  }

  getResponses(): PageInspection['relevantResponses'] {
    return this.responses.slice(0, 100);
  }

  getFailures(): PageInspection['requestFailures'] {
    return this.failures.slice(0, 50);
  }

  private isRelevant(resourceType: string, contentType: string | null): boolean {
    return (
      ['document', 'xhr', 'fetch'].includes(resourceType) ||
      contentType?.includes('json') === true
    );
  }
}
