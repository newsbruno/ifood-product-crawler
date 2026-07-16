import type { PageMetadata } from '../playwright/page-metadata-reader.js';

export class IfoodMetadataSanitizer {
  sanitize(metadata: PageMetadata): PageMetadata {
    return {
      title: this.sanitizeTitle(metadata.title),
      imageUrl: this.sanitizeImageUrl(metadata.imageUrl),
    };
  }

  private sanitizeTitle(title: string | null): string | null {
    if (
      title === null ||
      title === 'iFood' ||
      title.startsWith('Delivery de Comida') ||
      title.toLocaleLowerCase('en-US').includes('undefined')
    ) {
      return null;
    }

    return title;
  }

  private sanitizeImageUrl(imageUrl: string | null): string | null {
    if (
      imageUrl === null ||
      imageUrl.includes('/webapp/assets/logo-ifood') ||
      imageUrl.includes('/webapp/images/logo-smile')
    ) {
      return null;
    }

    return imageUrl;
  }
}
