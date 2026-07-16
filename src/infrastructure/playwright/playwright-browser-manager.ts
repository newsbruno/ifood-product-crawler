import {
  chromium,
  firefox,
  type Browser,
  type BrowserContext,
  type BrowserServer,
  type Page,
} from 'playwright';

import type { BrowserName } from './browser-name.schema.js';
import type { PlaywrightBrowserRuntime } from './interfaces/playwright-browser-runtime.interface.js';
import {
  defaultPlaywrightBrowserManagerOptions,
  playwrightBrowserManagerOptionsSchema,
  type PlaywrightBrowserManagerOptions,
  type PlaywrightBrowserManagerOptionsInput,
} from './playwright-browser-manager-options.schema.js';

const browserRuntimes = {
  firefox,
  chromium,
} satisfies Record<BrowserName, PlaywrightBrowserRuntime>;

type Settlement = 'fulfilled' | 'rejected' | 'timeout';

export class PlaywrightBrowserManager {
  private browser: Browser | null = null;
  private browserPromise: Promise<Browser> | null = null;
  private browserServer: BrowserServer | null = null;
  private context: BrowserContext | null = null;
  private contextPromise: Promise<BrowserContext> | null = null;
  private readonly options: PlaywrightBrowserManagerOptions;

  constructor(
    private readonly browserName: BrowserName = 'firefox',
    options: PlaywrightBrowserManagerOptionsInput =
      defaultPlaywrightBrowserManagerOptions,
    private readonly browserRuntime: PlaywrightBrowserRuntime =
      browserRuntimes[browserName],
  ) {
    this.options = playwrightBrowserManagerOptionsSchema.parse(options);
  }

  async getBrowser(): Promise<Browser> {
    if (this.browser !== null) {
      return this.browser;
    }

    this.browserPromise ??= this.launchBrowser();

    try {
      return await this.browserPromise;
    } finally {
      this.browserPromise = null;
    }
  }

  getName(): BrowserName {
    return this.browserName;
  }

  async getContext(): Promise<BrowserContext> {
    if (this.context !== null) {
      return this.context;
    }

    this.contextPromise ??= this.launchContext();

    try {
      return await this.contextPromise;
    } finally {
      this.contextPromise = null;
    }
  }

  getOpenContextCount(): number {
    return this.browser?.contexts().length ?? 0;
  }

  async closeContext(context: BrowserContext): Promise<boolean> {
    const settlement = await this.waitForSettlement(
      context.close({ reason: 'Crawler page completed' }),
      this.options.contextShutdownTimeoutMs,
    );

    return settlement === 'fulfilled';
  }

  async closePage(page: Page): Promise<boolean> {
    const settlement = await this.waitForSettlement(
      page.close({ reason: 'Crawler page completed' }),
      this.options.contextShutdownTimeoutMs,
    );

    return settlement === 'fulfilled';
  }

  async close(): Promise<void> {
    const context = this.context;
    const browser = this.browser;
    const browserServer = this.browserServer;
    this.context = null;
    this.browser = null;
    this.browserServer = null;

    if (browser === null && browserServer === null) {
      return;
    }

    if (context !== null) {
      const contextSettlement = await this.waitForSettlement(
        context.close({ reason: 'Crawler shutdown' }),
        this.options.contextShutdownTimeoutMs,
      );
      if (contextSettlement !== 'fulfilled' && browserServer !== null) {
        this.terminateProcessTree(browserServer);
        return;
      }
    }

    if ((browser?.contexts().length ?? 0) > 0 && browserServer !== null) {
      this.terminateProcessTree(browserServer);
      return;
    }

    const gracefulShutdown = this.closeGracefully(browser, browserServer);
    await this.waitForSettlement(
      gracefulShutdown,
      this.options.gracefulShutdownTimeoutMs,
    );

    if (browserServer === null) {
      return;
    }

    this.terminateProcessTree(browserServer);
  }

  private terminateProcessTree(browserServer: BrowserServer): void {
    const browserProcess = browserServer.process();
    if (
      browserProcess.pid === undefined ||
      !this.isProcessRunning(browserProcess.pid)
    ) {
      return;
    }

    if (process.platform === 'win32') {
      browserProcess.kill('SIGKILL');
      return;
    }

    try {
      process.kill(-browserProcess.pid, 'SIGKILL');
    } catch {
      browserProcess.kill('SIGKILL');
    }
  }

  private isProcessRunning(processId: number): boolean {
    try {
      process.kill(processId, 0);
      return true;
    } catch {
      return false;
    }
  }

  private async closeGracefully(
    browser: Browser | null,
    browserServer: BrowserServer | null,
  ): Promise<void> {
    await browser?.close({ reason: 'Crawler shutdown' });
    await browserServer?.close();
  }

  private async launchBrowser(): Promise<Browser> {
    const browserServer = await this.browserRuntime.launchServer({
      headless: this.options.headless,
    });

    try {
      const browser = await this.browserRuntime.connect(
        browserServer.wsEndpoint(),
      );
      this.browser = browser;
      this.browserServer = browserServer;
      return browser;
    } catch (error: unknown) {
      await browserServer.kill();
      throw error;
    }
  }

  private async launchContext(): Promise<BrowserContext> {
    const context = await (await this.getBrowser()).newContext({
      locale: 'pt-BR',
    });
    this.context = context;
    context.once('close', () => {
      if (this.context === context) {
        this.context = null;
      }
    });
    return context;
  }

  private async waitForSettlement(
    operation: Promise<void>,
    timeoutMs: number,
  ): Promise<Settlement> {
    let timeout: NodeJS.Timeout | undefined;
    const timeoutResult = new Promise<Settlement>((resolve) => {
      timeout = setTimeout(() => resolve('timeout'), timeoutMs);
    });
    const operationResult = operation
      .then<Settlement>(() => 'fulfilled')
      .catch<Settlement>(() => 'rejected');
    const settlement = await Promise.race([operationResult, timeoutResult]);

    if (timeout !== undefined) {
      clearTimeout(timeout);
    }

    return settlement;
  }
}
