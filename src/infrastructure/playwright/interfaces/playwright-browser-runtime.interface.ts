import type { Browser, BrowserServer } from 'playwright';

export interface PlaywrightBrowserRuntime {
  launchServer(options: { headless: boolean }): Promise<BrowserServer>;
  connect(wsEndpoint: string): Promise<Browser>;
}
