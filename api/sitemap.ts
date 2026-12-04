import { getLiveSitemapResult } from '../src/services/sitemapFetcher';
import { DEFAULT_BASE_URL } from '../src/utils/sitemapGenerator';

/**
 * Serverless handler for /sitemap.xml (Vercel / Cloud Run compatible).
 * Dynamically queries Firestore (mpexam2-c4af5) for all currently published posts and streams the XML response.
 */
export default async function handler(_req: any, res: any) {
  try {
    const result = await getLiveSitemapResult(DEFAULT_BASE_URL);

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('X-Sitemap-Source', result.source);
    // Shorter cache when serving migration fallback so live Firestore posts appear immediately after cutover
    const cacheHeader =
      result.source === 'firestore-live'
        ? 'public, s-maxage=1800, stale-while-revalidate=86400'
        : 'public, s-maxage=300, stale-while-revalidate=3600';
    res.setHeader('Cache-Control', cacheHeader);
    return res.status(200).send(result.xml);
  } catch (error) {
    console.error('[API /sitemap.xml] Server error: Firestore failed to generate live sitemap:', error);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(500).send(
      `500 Internal Server Error: Failed to generate live sitemap from Firestore database. ${error instanceof Error ? error.message : String(error)}`
    );
  }
}
