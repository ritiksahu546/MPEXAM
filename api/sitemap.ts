import { getLiveSitemapResult } from '../src/services/sitemapFetcher';
import { DEFAULT_BASE_URL } from '../src/utils/sitemapGenerator';

/**
 * Serverless handler for /sitemap.xml (Vercel / Node compatible).
 * Dynamically queries live Firestore (mpexam2-c4af5, (default) DB) for all currently published posts
 * and streams canonical XML with zero sample-data fallback.
 */
export default async function handler(_req: any, res: any) {
  try {
    const result = await getLiveSitemapResult(DEFAULT_BASE_URL);

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('X-Sitemap-Source', result.source);
    res.setHeader('X-Sitemap-Posts-Count', String(result.postsCount));
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
    return res.status(200).send(result.xml);
  } catch (error) {
    console.error('[API /sitemap.xml] Server error: Firestore failed to generate live sitemap:', error);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).send(
      `503 Service Unavailable: Failed to generate live sitemap from Firestore database. ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
}
