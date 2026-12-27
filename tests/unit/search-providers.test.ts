import { describe, expect, it, vi } from 'vitest';
import {
  createGoogleProvider,
  createSerperProvider,
  type FetchFn,
} from '../../src/lib/providers';

const jsonResponse = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

describe('Google Custom Search provider (BYOK)', () => {
  it('maps Google items across pages and sends key/cx/q parameters', async () => {
    const seenUrls: string[] = [];
    const fetchFn: FetchFn = async (url) => {
      seenUrls.push(url);
      if (url.includes('start=11')) {
        return jsonResponse(200, {
          items: [
            { title: 'Extra A', link: 'https://www.facebook.com/groups/extra-a/', snippet: 'A' },
            { title: 'Extra B', link: 'https://www.facebook.com/groups/extra-b/', snippet: 'B' },
          ],
        });
      }
      return jsonResponse(200, {
        items: Array.from({ length: 10 }, (_, i) => ({
          title: `Group ${i}`,
          link: `https://www.facebook.com/groups/g${i}/`,
          snippet: `Snippet ${i}`,
          cacheId: `cache-${i}`,
        })),
      });
    };
    const provider = createGoogleProvider({
      getConfig: () => ({ apiKey: 'TEST_KEY', cx: 'TEST_CX' }),
      fetchFn,
    });
    expect(provider.isConfigured()).toBe(true);

    const result = await provider.search({ query: '"gardening" site:facebook.com/groups', limit: 25 });
    expect(result.candidates).toHaveLength(12);
    expect(result.candidates[0]).toMatchObject({
      name: 'Group 0',
      url: 'https://www.facebook.com/groups/g0/',
      sourceKey: 'google',
      sourceResultId: 'cache-0',
    });
    expect(seenUrls).toHaveLength(2);
    expect(seenUrls[0]).toContain('key=TEST_KEY');
    expect(seenUrls[0]).toContain('cx=TEST_CX');
    expect(seenUrls[0]).toContain('start=1');
    expect(seenUrls[1]).toContain('start=11');
  });

  it('without a key it is not configured, runs no fetch, and invents nothing', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, { items: [] })) as unknown as FetchFn;
    const provider = createGoogleProvider({ getConfig: () => null, fetchFn });
    expect(provider.isConfigured()).toBe(false);
    const result = await provider.search({ query: 'gardening', limit: 10 });
    expect(result.candidates).toHaveLength(0);
    expect(result.warnings[0]).toContain('not configured');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('surfaces quota responses as warnings instead of results', async () => {
    const fetchFn: FetchFn = async () => jsonResponse(429, {});
    const provider = createGoogleProvider({
      getConfig: () => ({ apiKey: 'TEST_KEY', cx: 'TEST_CX' }),
      fetchFn,
    });
    const result = await provider.search({ query: 'gardening', limit: 10 });
    expect(result.candidates).toHaveLength(0);
    expect(result.warnings[0]).toContain('429');
  });
});

describe('Serper Google-results provider (BYOK)', () => {
  it('posts the query with the user key header and maps organic results', async () => {
    let seenUrl = '';
    let seenInit: RequestInit | undefined;
    const fetchFn: FetchFn = async (url, init) => {
      seenUrl = url;
      seenInit = init;
      return jsonResponse(200, {
        organic: [
          { title: 'Gardeners', link: 'https://www.facebook.com/groups/gardeners/', snippet: 'Grow things' },
          { title: 'Bakers', link: 'https://www.facebook.com/groups/bakers/', snippet: 'Bake things' },
        ],
      });
    };
    const provider = createSerperProvider({
      getConfig: () => ({ apiKey: 'TEST_SERPER_KEY' }),
      fetchFn,
    });
    expect(provider.isConfigured()).toBe(true);

    const result = await provider.search({ query: '"gardening" site:facebook.com/groups', limit: 10 });
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0]).toMatchObject({
      name: 'Gardeners',
      url: 'https://www.facebook.com/groups/gardeners/',
      sourceKey: 'serper',
    });
    expect(seenUrl).toBe('https://google.serper.dev/search');
    const headers = seenInit?.headers as Record<string, string>;
    expect(headers['X-API-KEY']).toBe('TEST_SERPER_KEY');
    const body = JSON.parse(String(seenInit?.body)) as { q: string };
    expect(body.q).toContain('gardening');
  });

  it('without a key it is not configured and runs no fetch', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, { organic: [] })) as unknown as FetchFn;
    const provider = createSerperProvider({ getConfig: () => null, fetchFn });
    expect(provider.isConfigured()).toBe(false);
    const result = await provider.search({ query: 'gardening', limit: 10 });
    expect(result.candidates).toHaveLength(0);
    expect(result.warnings[0]).toContain('not configured');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reports a rejected key as a safe warning with no candidates', async () => {
    const fetchFn: FetchFn = async () => jsonResponse(403, {});
    const provider = createSerperProvider({
      getConfig: () => ({ apiKey: 'BAD_KEY' }),
      fetchFn,
    });
    const result = await provider.search({ query: 'gardening', limit: 10 });
    expect(result.candidates).toHaveLength(0);
    expect(result.warnings[0]).toContain('403');
  });
});
