import type { Page } from 'playwright';

export type PageMetadata = {
  title: string | null;
  imageUrl: string | null;
};

export class PageMetadataReader {
  async read(page: Page): Promise<PageMetadata> {
    return page.evaluate(() => {
      const readContent = (property: string): string | null =>
        document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`)?.content ?? null;

      return {
        title: readContent('og:title'),
        imageUrl: readContent('og:image'),
      };
    });

  }
}
