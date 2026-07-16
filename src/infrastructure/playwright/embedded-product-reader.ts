import type { Page } from 'playwright';

export class EmbeddedProductReader {
  async read(page: Page): Promise<unknown | null> {
    return page.evaluate(() => {
      const script = document.querySelector<HTMLScriptElement>('script#__NEXT_DATA__');

      if (script?.textContent === null || script?.textContent === undefined) {
        return null;
      }

      try {
        const data: unknown = JSON.parse(script.textContent);

        if (typeof data !== 'object' || data === null || !('props' in data)) {
          return null;
        }

        const props = data.props;
        if (typeof props !== 'object' || props === null || !('initialProps' in props)) {
          return null;
        }

        const initialProps = props.initialProps;
        if (
          typeof initialProps !== 'object' ||
          initialProps === null ||
          !('pageProps' in initialProps)
        ) {
          return null;
        }

        const pageProps = initialProps.pageProps;
        if (typeof pageProps !== 'object' || pageProps === null || !('productData' in pageProps)) {
          return null;
        }

        return pageProps.productData;
      } catch {
        return null;
      }
    });
  }
}
