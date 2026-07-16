import type { UrlNormalizer } from '../../application/interfaces/url-normalizer.interface.js';
import { UrlNormalizationError } from './url-normalization-error.js';

export class HttpUrlNormalizer implements UrlNormalizer {
  normalize(rawValue: string): string {
    const value = rawValue.trim();

    if (value.length === 0) {
      throw new UrlNormalizationError('URL is empty');
    }

    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new UrlNormalizationError('URL is invalid');
    }

    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new UrlNormalizationError('URL protocol must be HTTP or HTTPS');
    }

    url.hash = '';
    return url.toString();
  }
}
