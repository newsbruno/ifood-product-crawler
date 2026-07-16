import {
  defaultPlaywrightProductPageGatewayOptions,
} from './playwright-product-page-gateway.js';
import type { PlaywrightProductPageGatewayOptions } from './interfaces/playwright-product-page-gateway-options.interface.js';

function resolveTimeoutMs(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }

  const parsed = Number.parseInt(value.trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1_000 || parsed > 120_000) {
    return fallback;
  }

  return parsed;
}

export function gatewayOptionsFromEnv(
  environment: Record<string, string | undefined> = process.env,
): PlaywrightProductPageGatewayOptions {
  return {
    navigationTimeoutMs: resolveTimeoutMs(
      environment.CRAWLER_NAVIGATION_TIMEOUT_MS,
      defaultPlaywrightProductPageGatewayOptions.navigationTimeoutMs,
    ),
    responseTimeoutMs: resolveTimeoutMs(
      environment.CRAWLER_RESPONSE_TIMEOUT_MS,
      defaultPlaywrightProductPageGatewayOptions.responseTimeoutMs,
    ),
  };
}
