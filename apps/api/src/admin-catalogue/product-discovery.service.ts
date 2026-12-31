import * as cheerio from 'cheerio';
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';

import { PermissionsService } from '../permissions/permissions.service.js';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

type SearchMode = 'products' | 'images' | 'both';

type Market = {
  code: string;
  name: string;
};

const MARKETS: Market[] = [
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'BH', name: 'Bahrain' },
  { code: 'KW', name: 'Kuwait' },
  { code: 'OM', name: 'Oman' },
  { code: 'QA', name: 'Qatar' },
];

type SearxResult = {
  title?: unknown;
  url?: unknown;
  content?: unknown;
  engine?: unknown;
  category?: unknown;
  img_src?: unknown;
  thumbnail?: unknown;
  source?: unknown;
};

@Injectable()
export class ProductDiscoveryService {
  constructor(
    private readonly permissionsService: PermissionsService,
  ) {}

  async search(
    adminUserId: string,
    input: {
      query?: unknown;
      market?: unknown;
      mode?: unknown;
    },
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.view',
    );

    const query =
      typeof input.query === 'string' ? input.query.trim() : '';

    if (query.length < 2 || query.length > 120) {
      throw new BadRequestException(
        'Search must contain between 2 and 120 characters.',
      );
    }

    const marketCode =
      typeof input.market === 'string'
        ? input.market.trim().toUpperCase()
        : '';

    const market = MARKETS.find(
      (item) => item.code === marketCode,
    );

    if (!market) {
      throw new BadRequestException(
        'Select one of the supported MercaLoop markets.',
      );
    }

    const mode = (input.mode || 'both') as SearchMode;

    if (!['products', 'images', 'both'].includes(mode)) {
      throw new BadRequestException(
        'Search mode must be products, images or both.',
      );
    }

    const baseUrl =
      process.env.SEARXNG_BASE_URL || 'http://127.0.0.1:8080';

    let searchUrl: URL;

    try {
      searchUrl = new URL(baseUrl);
    } catch {
      throw new BadGatewayException(
        'The SearXNG search address is invalid.',
      );
    }

    if (
      !['http:', 'https:'].includes(searchUrl.protocol) ||
      searchUrl.username ||
      searchUrl.password
    ) {
      throw new BadGatewayException(
        'The SearXNG address must use HTTP or HTTPS without credentials.',
      );
    }

    if (
      searchUrl.protocol === 'http:' &&
      !['127.0.0.1', 'localhost', '[::1]'].includes(
        searchUrl.hostname,
      )
    ) {
      throw new BadGatewayException(
        'Use HTTPS for a remote SearXNG server.',
      );
    }

    const marketQuery = `${query} ${market.name}`;

    const [productResult, imageResult] = await Promise.all([
      mode === 'products' || mode === 'both'
        ? this.searchSearx(searchUrl, marketQuery, 'general')
        : Promise.resolve(null),
      mode === 'images' || mode === 'both'
        ? this.searchSearx(searchUrl, marketQuery, 'images')
        : Promise.resolve(null),
    ]);

    return {
      success: true,
      query,
      market: {
        code: market.code,
        name: market.name,
      },
      mode,
      notice:
        'Market names are included as search hints. Results depend on the search engines and may not all be from the selected country. Verify product details, prices and image reuse rights before importing.',
      products: productResult
        ? this.mapProductResults(productResult)
        : [],
      images: imageResult
        ? this.mapImageResults(imageResult)
        : [],
    };
  }

  async collect(
    adminUserId: string,
    input: {
      url?: unknown;
      market?: unknown;
      sources?: unknown;
    },
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.view',
    );

    const rawUrl =
      typeof input.url === 'string' ? input.url.trim() : '';

    if (!rawUrl || rawUrl.length > 3000) {
      throw new BadRequestException(
        'A valid primary product URL is required.',
      );
    }

    const marketCode =
      typeof input.market === 'string'
        ? input.market.trim().toUpperCase()
        : '';

    const market = MARKETS.find(
      (item) => item.code === marketCode,
    );

    if (!market) {
      throw new BadRequestException(
        'A valid market must be selected.',
      );
    }

    let primaryPage: { url: string; html: string };

    try {
      primaryPage = await this.fetchPublicPage(rawUrl);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;

      throw new BadGatewayException(
        'Could not safely retrieve the primary product page. The website may block automated access or may be unavailable.',
      );
    }

    const primaryProduct = this.extractProductData(
      primaryPage.html,
    );

    const additionalSources = Array.isArray(input.sources)
      ? input.sources
          .filter(
            (item): item is Record<string, unknown> =>
              Boolean(item) &&
              typeof item === 'object' &&
              !Array.isArray(item),
          )
          .slice(0, 5)
      : [];

    const seenUrls = new Set<string>([primaryPage.url]);

    type CollectedSource = {
      url: string;
      title: string;
      engine: string;
      status: 'collected' | 'unavailable';
      product: ReturnType<ProductDiscoveryService['extractProductData']> | null;
    };

    const sources: CollectedSource[] = [
      {
        url: primaryPage.url,
        title: 'Primary selected product',
        engine: '',
        status: 'collected',
        product: primaryProduct,
      },
    ];

    for (const candidate of additionalSources) {
      const candidateUrl =
        typeof candidate.url === 'string'
          ? candidate.url.trim()
          : '';

      if (!candidateUrl || candidateUrl.length > 3000) {
        continue;
      }

      try {
        const page = await this.fetchPublicPage(candidateUrl);

        if (seenUrls.has(page.url)) continue;
        seenUrls.add(page.url);

        sources.push({
          url: page.url,
          title:
            typeof candidate.title === 'string'
              ? candidate.title.slice(0, 300)
              : '',
          engine:
            typeof candidate.engine === 'string'
              ? candidate.engine.slice(0, 100)
              : '',
          status: 'collected',
          product: this.extractProductData(page.html),
        });
      } catch {
        sources.push({
          url: candidateUrl,
          title:
            typeof candidate.title === 'string'
              ? candidate.title.slice(0, 300)
              : '',
          engine:
            typeof candidate.engine === 'string'
              ? candidate.engine.slice(0, 100)
              : '',
          status: 'unavailable',
          product: null,
        });
      }
    }

    return {
      success: true,
      market: {
        code: market.code,
        name: market.name,
      },
      sourceUrl: primaryPage.url,
      collectedAt: new Date().toISOString(),
      productDetected: Boolean(primaryProduct.productName),
      product: primaryProduct,
      sources,
      importStatus: 'review_required',
      productStatus: 'draft',
      notice:
        'Each source is collected independently. Specifications are not merged between sources. Only the primary source product is used for the existing import data. Verify all details before importing. Image URLs are references and are not downloaded or published.',
    };
  }
  private isPublicAddress(address: string): boolean {
    const family = isIP(address);

    if (family === 4) {
      const parts = address.split('.').map(Number);
      const [a, b, c] = parts;

      if (parts.length !== 4 || parts.some((n) => n < 0 || n > 255)) {
        return false;
      }

      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        a >= 224 ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 192 && b === 0 && (c === 0 || c === 2)) ||
        (a === 192 && b === 88 && c === 99) ||
        (a === 198 && (b === 18 || b === 19)) ||
        (a === 198 && b === 51 && c === 100) ||
        (a === 203 && b === 0 && c === 113)
      ) {
        return false;
      }

      return true;
    }

    if (family === 6) {
      const value = address.toLowerCase();

      if (
        value.startsWith('::') ||
        value.startsWith('::ffff:') ||
        value.startsWith('fc') ||
        value.startsWith('fd') ||
        value.startsWith('fe8') ||
        value.startsWith('fe9') ||
        value.startsWith('fea') ||
        value.startsWith('feb') ||
        value.startsWith('ff') ||
        value.startsWith('2001:db8:')
      ) {
        return false;
      }

      return /^[23]/.test(value);
    }

    return false;
  }

  private async fetchPublicPage(
    input: string,
    redirectCount = 0,
  ): Promise<{ url: string; html: string }> {
    if (redirectCount > 3) {
      throw new BadRequestException(
        'The product page redirected too many times.',
      );
    }

    let url: URL;

    try {
      url = new URL(input);
    } catch {
      throw new BadRequestException('The product page URL is invalid.');
    }

    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      !url.hostname ||
      url.port !== ''
    ) {
      throw new BadRequestException(
        'Only public HTTP or HTTPS product pages on standard ports are allowed.',
      );
    }

    const hostname = url.hostname.replace(/^\[|\]$/g, '');

    let addresses: Array<{ address: string; family: number }>;

    try {
      if (isIP(hostname)) {
        addresses = [{
          address: hostname,
          family: isIP(hostname),
        }];
      } else {
        addresses = await dnsLookup(hostname, {
          all: true,
          verbatim: true,
        });
      }
    } catch {
      throw new BadRequestException(
        'The product website hostname could not be resolved.',
      );
    }

    if (
      addresses.length === 0 ||
      addresses.some((item) => !this.isPublicAddress(item.address))
    ) {
      throw new BadRequestException(
        'The product website resolves to a private or reserved network address and cannot be accessed.',
      );
    }

    const selected = addresses[0];
    const requester =
      url.protocol === 'https:' ? httpsRequest : httpRequest;

    const result = await new Promise<{
      status: number;
      location: string | null;
      html: string;
    }>((resolve, reject) => {
      let settled = false;

      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };

      const request = requester(
        {
          protocol: url.protocol,
          hostname: url.hostname,
          port: url.port || undefined,
          method: 'GET',
          path: `${url.pathname}${url.search}`,
          headers: {
            Accept: 'text/html,application/xhtml+xml;q=0.9',
            'User-Agent': 'MercaLoopProductResearch/1.0',
          },
          // Pin the connection to the IP address already validated.
          lookup: (
            _host: string,
            _options: unknown,
            callback: (
              error: NodeJS.ErrnoException | null,
              address: string,
              family: number,
            ) => void,
          ) => callback(null, selected.address, selected.family),
        },
        (response) => {
          const status = response.statusCode || 0;
          const location = response.headers.location || null;
          const contentType = String(
            response.headers['content-type'] || '',
          );

          if (
            [301, 302, 303, 307, 308].includes(status) &&
            location
          ) {
            response.resume();

            if (settled) return;
            settled = true;

            resolve({
              status,
              location,
              html: '',
            });
            return;
          }

          if (status < 200 || status >= 300) {
            response.resume();
            fail(new Error(`Website returned HTTP ${status}`));
            return;
          }

          if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
            response.resume();
            fail(new Error('Website did not return HTML'));
            return;
          }

          const chunks: Buffer[] = [];
          let total = 0;

          response.on('data', (chunk: Buffer | string) => {
            if (settled) return;

            const buffer = Buffer.isBuffer(chunk)
              ? chunk
              : Buffer.from(chunk);

            total += buffer.length;

            if (total > 2 * 1024 * 1024) {
              request.destroy();
              fail(new Error('Product page is too large'));
              return;
            }

            chunks.push(buffer);
          });

          response.on('end', () => {
            if (settled) return;
            settled = true;

            resolve({
              status,
              location: null,
              html: Buffer.concat(chunks).toString('utf8'),
            });
          });

          response.on('error', fail);
        },
      );

      request.setTimeout(12000, () => {
        request.destroy(new Error('Product page request timed out'));
      });

      request.on('error', fail);
      request.end();
    });

    if (result.location) {
      let next: URL;

      try {
        next = new URL(result.location, url);
      } catch {
        throw new BadRequestException(
          'The product page redirect is invalid.',
        );
      }

      return this.fetchPublicPage(
        next.toString(),
        redirectCount + 1,
      );
    }

    return {
      url: url.toString(),
      html: result.html,
    };
  }

  private extractProductData(html: string) {
    const decode = (value: unknown): string => {
      if (typeof value !== 'string') return '';

      return value
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&#(\d+);/g, (_match, code: string) =>
          String.fromCodePoint(Number(code)),
        )
        .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) =>
          String.fromCodePoint(parseInt(code, 16)),
        )
        .trim()
        .slice(0, 3000);
    };

    const $ = cheerio.load(html);

    const scripts = html.match(
      /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script\s*>/gi,
    ) || [];

    const products: Record<string, unknown>[] = [];

    const walk = (value: unknown, depth = 0) => {
      if (depth > 12 || value === null || value === undefined) return;

      if (Array.isArray(value)) {
        for (const item of value.slice(0, 100)) {
          walk(item, depth + 1);
        }
        return;
      }

      if (typeof value !== 'object') return;

      const item = value as Record<string, unknown>;
      const type = item['@type'];
      const types = Array.isArray(type) ? type : [type];

      if (
        types.some(
          (entry) =>
            typeof entry === 'string' &&
            entry.toLowerCase() === 'product',
        )
      ) {
        products.push(item);
      }

      if (item['@graph']) walk(item['@graph'], depth + 1);
      if (item.mainEntity) walk(item.mainEntity, depth + 1);
      if (item.itemListElement) walk(item.itemListElement, depth + 1);
    };

    for (const script of scripts) {
      const content = script
        .replace(/^<script\b[^>]*>/i, '')
        .replace(/<\/script\s*>$/i, '')
        .trim();

      try {
        walk(JSON.parse(content));
      } catch {
        // Ignore invalid structured data.
      }
    }

    const product = products[0] || {};

    const asText = (value: unknown): string => {
      if (typeof value === 'string' || typeof value === 'number') {
        return decode(String(value));
      }

      if (value && typeof value === 'object' && !Array.isArray(value)) {
        return decode((value as Record<string, unknown>).name);
      }

      return '';
    };

    const brand = asText(product.brand);
    const offersValue = product.offers;
    const offer = Array.isArray(offersValue) ? offersValue[0] : offersValue;

    const offerObject =
      offer && typeof offer === 'object'
        ? offer as Record<string, unknown>
        : {};

    const imageValue = product.image;
    const image = Array.isArray(imageValue) ? imageValue[0] : imageValue;

    const meta = (property: string): string => {
      const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      const pattern = new RegExp(
        `<meta\\b(?=[^>]*(?:property|name)=["']${escaped}["'])[^>]*content=["']([^"']*)["'][^>]*>`,
        'i',
      );

      return decode(html.match(pattern)?.[1] || '');
    };

    // First collect specifications explicitly published in Schema.org.
    const specifications: Record<string, string> = {};

    const addSpecification = (rawName: unknown, rawValue: unknown) => {
      const name = asText(rawName)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100);

      const value = asText(rawValue)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 500);

      if (!name || !value || name.length < 2 || value.length < 1) {
        return;
      }

      const blockedNames = [
        'navigation',
        'breadcrumb',
        'menu',
        'cookie',
        'newsletter',
        'search',
        'quantity',
        'add to cart',
        'related products',
      ];

      if (
        blockedNames.some((blocked) =>
          name.toLowerCase().includes(blocked),
        )
      ) {
        return;
      }

      if (!Object.prototype.hasOwnProperty.call(specifications, name)) {
        if (Object.keys(specifications).length < 80) {
          specifications[name] = value;
        }
      }
    };

    const additionalProperties = Array.isArray(product.additionalProperty)
      ? product.additionalProperty
      : product.additionalProperty
        ? [product.additionalProperty]
        : [];

    for (const entry of additionalProperties.slice(0, 100)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        continue;
      }

      const property = entry as Record<string, unknown>;
      let value = asText(property.value);

      if (
        !value &&
        property.value &&
        typeof property.value === 'object' &&
        !Array.isArray(property.value)
      ) {
        const nested = property.value as Record<string, unknown>;
        value = asText(nested.name || nested['@value']);
      }

      addSpecification(property.name, value);
    }

    // Read specification tables and definition lists from product content.
    // Exclude site navigation and other unrelated page regions.
    const main =
      $('main').first().length
        ? $('main').first()
        : $('[role="main"]').first().length
          ? $('[role="main"]').first()
          : $('body');

    main.find('header, footer, nav, aside, script, style, noscript').remove();

    const specificationSelectors = [
      '[id*="specification" i]',
      '[class*="specification" i]',
      '[id*="technical-spec" i]',
      '[class*="technical-spec" i]',
      '[id*="tech-spec" i]',
      '[class*="tech-spec" i]',
      '[id*="product-detail" i]',
      '[class*="product-detail" i]',
      '[itemprop="additionalProperty"]',
    ];

    const roots: ReturnType<typeof main.add>[] = [];

    for (const selector of specificationSelectors) {
      main.find(selector).each((_index, element) => {
        const node = $(element);

        if (node.parents('table').length > 0) return;

        if (roots.length < 30) {
          roots.push(node);
        }
      });
    }

    // If no dedicated specification section exists, inspect the main content.
    if (roots.length === 0) {
      roots.push(main);
    }

    for (const root of roots) {
      root.find('table').each((_tableIndex, table) => {
        $(table).find('tr').each((_rowIndex, row) => {
          const cells = $(row)
            .children('th, td')
            .toArray()
            .map((cell) =>
              $(cell).text().replace(/\s+/g, ' ').trim(),
            );

          if (cells.length < 2) return;

          const name = cells[0];
          const value = cells.slice(1).join(' | ');

          if (name && value && name !== value) {
            addSpecification(name, value);
          }
        });
      });

      root.find('dl').each((_listIndex, list) => {
        let currentName = '';

        $(list).children('dt, dd').each((_itemIndex, element) => {
          const node = $(element);
          const tag = element.tagName.toLowerCase();
          const value = node.text().replace(/\s+/g, ' ').trim();

          if (tag === 'dt') {
            currentName = value;
          } else if (tag === 'dd' && currentName) {
            addSpecification(currentName, value);
            currentName = '';
          }
        });
      });

      root.find('[itemprop="name"]').each((_index, element) => {
        const node = $(element);
        const parent = node.parent();
        const valueNode = parent.find('[itemprop="value"]').first();

        if (valueNode.length) {
          addSpecification(
            node.text(),
            valueNode.text(),
          );
        }
      });
    }

    const title =
      asText(product.name) ||
      meta('og:title') ||
      decode($('title').first().text());

    const extractionSource =
      products.length && Object.keys(specifications).length
        ? 'Schema.org Product + published HTML specifications'
        : products.length
          ? 'Schema.org Product'
          : Object.keys(specifications).length
            ? 'Published HTML specifications and page metadata'
            : 'Page title and metadata only';

    return {
      productName: title.slice(0, 300),
      brand: brand.slice(0, 150),
      description:
        asText(product.description) ||
        meta('og:description') ||
        meta('description'),
      sku: asText(product.sku).slice(0, 100),
      model: asText(product.model).slice(0, 150),
      mpn: asText(product.mpn).slice(0, 100),
      gtin: asText(
        product.gtin13 || product.gtin12 || product.gtin14 || product.gtin,
      ).slice(0, 100),
      publicRetailPrice: asText(offerObject.price).slice(0, 80),
      currency: asText(offerObject.priceCurrency).slice(0, 10),
      imageUrl: asText(image).slice(0, 2000),
      variantsDetected: false,
      specifications,
      extractionSource,
      note: Object.keys(specifications).length
        ? 'Published product information and specifications were collected where available. Review the source and verify configurations before import.'
        : products.length
          ? 'Structured product information was found, but no specifications were available in the supported structures. Review before import.'
          : 'No structured product data or supported specification tables were found. Only available page metadata was collected. No specifications or variants were invented.',
    };
  }
  private async searchSearx(
    baseUrl: URL,
    query: string,
    category: 'general' | 'images',
  ): Promise<SearxResult[]> {
    const url = new URL('/search', baseUrl);
    url.searchParams.set('q', query);
    url.searchParams.set('format', 'json');
    url.searchParams.set('categories', category);
    url.searchParams.set('language', 'en');

    let response: Response;

    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(15000),
        cache: 'no-store',
      });
    } catch {
      throw new BadGatewayException(
        'Could not connect to SearXNG. Check that the search service is running.',
      );
    }

    if (!response.ok) {
      throw new BadGatewayException(
        `SearXNG returned HTTP ${response.status} for ${category} search.`,
      );
    }

    let data: { results?: unknown };

    try {
      data = (await response.json()) as { results?: unknown };
    } catch {
      throw new BadGatewayException(
        'SearXNG returned an invalid JSON response.',
      );
    }

    if (!Array.isArray(data.results)) {
      throw new BadGatewayException(
        'SearXNG did not return a results list. Check that JSON format is enabled.',
      );
    }

    return data.results.slice(0, 30) as SearxResult[];
  }

  private safeUrl(value: unknown): string | null {
    if (typeof value !== 'string' || value.length > 3000) {
      return null;
    }

    try {
      const url = new URL(value);

      if (!['http:', 'https:'].includes(url.protocol)) {
        return null;
      }

      return url.toString();
    } catch {
      return null;
    }
  }

  private cleanText(value: unknown, maxLength = 1000): string {
    if (typeof value !== 'string') return '';

    return value.trim().slice(0, maxLength);
  }

  private mapProductResults(results: SearxResult[]) {
    const seen = new Set<string>();

    return results
      .map((item) => {
        const url = this.safeUrl(item.url);
        if (!url) return null;

        const key = url.toLowerCase();
        if (seen.has(key)) return null;
        seen.add(key);

        return {
          title: this.cleanText(item.title, 300),
          url,
          description: this.cleanText(item.content),
          engine: this.cleanText(item.engine, 100),
          category: this.cleanText(item.category, 100),
        };
      })
      .filter((item) => item !== null)
      .slice(0, 20);
  }

  private mapImageResults(results: SearxResult[]) {
    const seen = new Set<string>();

    return results
      .map((item) => {
        const imageUrl = this.safeUrl(item.img_src);
        const pageUrl = this.safeUrl(item.url);

        if (!imageUrl || !pageUrl) return null;

        const key = imageUrl.toLowerCase();
        if (seen.has(key)) return null;
        seen.add(key);

        return {
          title: this.cleanText(item.title, 300),
          imageUrl,
          pageUrl,
          description: this.cleanText(item.content),
          source: this.cleanText(item.source, 200),
          thumbnail: this.safeUrl(item.thumbnail),
        };
      })
      .filter((item) => item !== null)
      .slice(0, 30);
  }
}
