const productImageBaseUrl = 'https://static.ifood-static.com.br/image/upload/t_high/pratos/';

export class IfoodImageUrlResolver {
  resolve(path: string | null | undefined): string | null {
    return path === null || path === undefined
      ? null
      : new URL(path, productImageBaseUrl).toString();
  }
}
