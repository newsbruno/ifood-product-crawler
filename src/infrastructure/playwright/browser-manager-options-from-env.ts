import {
  defaultPlaywrightBrowserManagerOptions,
  type PlaywrightBrowserManagerOptions,
} from './playwright-browser-manager-options.schema.js';

const disabledValues = new Set(['false', '0', 'no', 'off']);

export function resolveHeadlessFromEnv(
  value: string | undefined = process.env.CRAWLER_HEADLESS,
): boolean {
  if (value === undefined) {
    return true;
  }
  return !disabledValues.has(value.trim().toLowerCase());
}

export function browserManagerOptionsFromEnv(): PlaywrightBrowserManagerOptions {
  return {
    ...defaultPlaywrightBrowserManagerOptions,
    headless: resolveHeadlessFromEnv(),
  };
}
