import type { Page } from 'playwright';

import type { PageInspection } from './page-inspection.schema.js';

type PageSignals = Pick<
  PageInspection,
  | 'pageTitle'
  | 'bodyTextSample'
  | 'headings'
  | 'metadata'
  | 'jsonLdBlocks'
  | 'embeddedJsonScripts'
  | 'imageCandidates'
  | 'frames'
>;

export class PageSignalReader {
  async read(page: Page): Promise<PageSignals> {
    const pageSignals = await page.evaluate(() => {
      const cleanText = (value: string | null): string =>
        value?.replace(/\s+/g, ' ').trim() ?? '';
      const unique = (values: string[]): string[] => [...new Set(values)];
      const metadata = Object.fromEntries(
        [...document.querySelectorAll<HTMLMetaElement>('meta[property], meta[name]')]
          .map((meta) => [meta.getAttribute('property') ?? meta.name, meta.content] as const)
          .filter(([key, value]) => key.length > 0 && value.length > 0),
      );
      const jsonLdContents = [
        ...document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]'),
      ].map((script) => script.textContent?.trim() ?? '');
      const embeddedJsonScripts = [
        ...document.querySelectorAll<HTMLScriptElement>(
          'script[type="application/json"], script[id*="state" i], script[id*="next" i]',
        ),
      ].map((script) => ({
        id: script.id || null,
        type: script.type,
        size: script.textContent?.length ?? 0,
        sample: script.textContent?.trim().slice(0, 500) ?? '',
      }));

      return {
        pageTitle: document.title,
        bodyTextSample: cleanText(document.body?.innerText ?? '').slice(0, 2_000),
        headings: unique(
          [...document.querySelectorAll<HTMLHeadingElement>('h1, h2, h3')]
            .map((heading) => cleanText(heading.textContent))
            .filter((heading) => heading.length > 0),
        ).slice(0, 30),
        metadata,
        jsonLdContents,
        embeddedJsonScripts,
        imageCandidates: unique(
          [...document.querySelectorAll<HTMLImageElement>('img')]
            .flatMap((image) => [image.currentSrc, image.src])
            .filter((source) => source.length > 0),
        ).slice(0, 20),
      };
    });
    const frames = await Promise.all(
      page.frames().map(async (frame) => ({
        url: frame.url(),
        textSample: (await frame.locator('body').innerText().catch(() => ''))
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 1_000),
      })),
    );

    const { jsonLdContents, ...signals } = pageSignals;

    return {
      ...signals,
      jsonLdBlocks: jsonLdContents.map((content) => this.readJsonLd(content)),
      frames,
    };
  }

  private readJsonLd(content: string): {
    validJson: boolean;
    types: string[];
    sample: string;
  } {
    try {
      const parsed: unknown = JSON.parse(content);
      const values = Array.isArray(parsed) ? parsed : [parsed];
      const types = values.flatMap((value) => {
        if (typeof value !== 'object' || value === null || !('@type' in value)) {
          return [];
        }

        const type = value['@type'];
        return Array.isArray(type)
          ? type.filter((item): item is string => typeof item === 'string')
          : typeof type === 'string'
            ? [type]
            : [];
      });

      return { validJson: true, types, sample: content.slice(0, 500) };
    } catch {
      return { validJson: false, types: [], sample: content.slice(0, 500) };
    }
  }
}
