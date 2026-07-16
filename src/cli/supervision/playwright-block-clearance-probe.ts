import type { BlockClearanceProbe } from '../../application/supervision/interfaces/block-clearance-probe.interface.js';
import type { BrowserName } from '../../infrastructure/playwright/browser-name.schema.js';
import { IfoodProductPageErrorClassifier } from '../../infrastructure/ifood/ifood-product-page-error-classifier.js';
import { PlaywrightBrowserManager } from '../../infrastructure/playwright/playwright-browser-manager.js';
import { browserManagerOptionsFromEnv } from '../../infrastructure/playwright/browser-manager-options-from-env.js';
import { gatewayOptionsFromEnv } from '../../infrastructure/playwright/gateway-options-from-env.js';
import { PlaywrightProductPageGateway } from '../../infrastructure/playwright/playwright-product-page-gateway.js';

const flaggedErrorCodes = ['BLOCKED', 'RATE_LIMITED'];

export class PlaywrightBlockClearanceProbe implements BlockClearanceProbe {
  constructor(
    private readonly url: string,
    private readonly browserName: BrowserName,
  ) {}

  async isClear(): Promise<boolean> {
    const browserManager = new PlaywrightBrowserManager(
      this.browserName,
      browserManagerOptionsFromEnv(),
    );
    const gateway = new PlaywrightProductPageGateway(browserManager, {
      options: gatewayOptionsFromEnv(),
    });
    const classifier = new IfoodProductPageErrorClassifier();

    try {
      const snapshot = await gateway.load(this.url);
      const error = classifier.classify(snapshot);
      if (error === null) {
        return true;
      }
      if (flaggedErrorCodes.includes(error.code)) {
        return false;
      }
      return new URL(snapshot.finalUrl).pathname !== '/';
    } catch {
      return false;
    } finally {
      await browserManager.close();
    }
  }
}
