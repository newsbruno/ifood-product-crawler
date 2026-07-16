import type { Browser, BrowserContext, BrowserServer } from 'playwright';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PlaywrightBrowserRuntime } from '../interfaces/playwright-browser-runtime.interface.js';
import { PlaywrightBrowserManager } from '../playwright-browser-manager.js';

const createBrowser = (
  close: () => Promise<void>,
  context?: BrowserContext,
): Browser =>
  ({
    close,
    contexts: () => (context === undefined ? [] : [context]),
    newContext: vi.fn(async () => context),
  }) as unknown as Browser;

const createContext = (close: () => Promise<void>): BrowserContext =>
  ({
    close,
    once: vi.fn(),
  }) as unknown as BrowserContext;

const createBrowserServer = (
  close: () => Promise<void>,
  kill: () => Promise<void>,
  processKill = vi.fn(),
  exitCode: number | null = 0,
): BrowserServer =>
  ({
    close,
    kill,
    process: () => ({ exitCode, kill: processKill, pid: 12_345 }),
    wsEndpoint: () => 'ws://browser.test',
  }) as unknown as BrowserServer;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PlaywrightBrowserManager', () => {
  it('reuses one browser and closes its server gracefully', async () => {
    const processKill = vi.spyOn(process, 'kill').mockImplementation(() => {
      throw new Error('Process not found');
    });
    const browserClose = vi.fn(async () => undefined);
    const serverClose = vi.fn(async () => undefined);
    const serverKill = vi.fn(async () => undefined);
    const browser = createBrowser(browserClose);
    const browserServer = createBrowserServer(serverClose, serverKill);
    const runtime = {
      launchServer: vi.fn(async () => browserServer),
      connect: vi.fn(async () => browser),
    } satisfies PlaywrightBrowserRuntime;
    const manager = new PlaywrightBrowserManager(
      'firefox',
      {
        contextShutdownTimeoutMs: 50,
        gracefulShutdownTimeoutMs: 50,
      },
      runtime,
    );

    await expect(
      Promise.all([manager.getBrowser(), manager.getBrowser()]),
    ).resolves.toEqual([browser, browser]);
    await manager.close();

    expect(runtime.launchServer).toHaveBeenCalledOnce();
    expect(runtime.connect).toHaveBeenCalledWith('ws://browser.test');
    expect(browserClose).toHaveBeenCalledOnce();
    expect(serverClose).toHaveBeenCalledOnce();
    expect(serverKill).not.toHaveBeenCalled();
    expect(processKill).toHaveBeenCalledWith(12_345, 0);
  });

  it('kills the browser server when graceful shutdown times out', async () => {
    const processKill = vi
      .spyOn(process, 'kill')
      .mockImplementation(() => true);
    const browserClose = vi.fn(() => new Promise<void>(() => undefined));
    const serverClose = vi.fn(async () => undefined);
    const serverKill = vi.fn(async () => undefined);
    const browser = createBrowser(browserClose);
    const browserServer = createBrowserServer(
      serverClose,
      serverKill,
      undefined,
      null,
    );
    const runtime = {
      launchServer: vi.fn(async () => browserServer),
      connect: vi.fn(async () => browser),
    } satisfies PlaywrightBrowserRuntime;
    const manager = new PlaywrightBrowserManager(
      'firefox',
      {
        contextShutdownTimeoutMs: 50,
        gracefulShutdownTimeoutMs: 5,
      },
      runtime,
    );

    await manager.getBrowser();
    await manager.close();

    expect(serverClose).not.toHaveBeenCalled();
    expect(serverKill).not.toHaveBeenCalled();
    expect(processKill).toHaveBeenNthCalledWith(1, 12_345, 0);
    expect(processKill).toHaveBeenNthCalledWith(2, -12_345, 'SIGKILL');
  });

  it('reuses one browser context across concurrent workers', async () => {
    vi.spyOn(process, 'kill').mockImplementation(() => {
      throw new Error('Process not found');
    });
    const contextClose = vi.fn(async () => undefined);
    const context = createContext(contextClose);
    const browser = createBrowser(vi.fn(async () => undefined), context);
    const browserServer = createBrowserServer(
      vi.fn(async () => undefined),
      vi.fn(async () => undefined),
    );
    const runtime = {
      launchServer: vi.fn(async () => browserServer),
      connect: vi.fn(async () => browser),
    } satisfies PlaywrightBrowserRuntime;
    const manager = new PlaywrightBrowserManager(
      'firefox',
      {
        contextShutdownTimeoutMs: 50,
        gracefulShutdownTimeoutMs: 50,
      },
      runtime,
    );

    await expect(
      Promise.all([manager.getContext(), manager.getContext()]),
    ).resolves.toEqual([context, context]);

    expect(browser.newContext).toHaveBeenCalledOnce();
  });
});
