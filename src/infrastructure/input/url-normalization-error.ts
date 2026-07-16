export class UrlNormalizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UrlNormalizationError';
  }
}
