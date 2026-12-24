import { collection, query, where, getDocs } from 'firebase/firestore';
import { getSharedFirestore, firebaseConfig } from '../lib/firebaseConfig';
import { INITIAL_CATEGORIES } from '../data/initialData';
import { Post, Category } from '../types';
import { generateSitemapXml, DEFAULT_BASE_URL } from '../utils/sitemapGenerator';

export interface LiveSitemapResult {
  xml: string;
  source: 'firestore-live';
  postsCount: number;
  categoriesCount: number;
}

const SITEMAP_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
let cachedSitemap: { result: LiveSitemapResult; fetchedAt: number; baseUrl: string } | null = null;
let inflightSitemap: Promise<LiveSitemapResult> | null = null;

/**
 * Fetches all currently published posts and categories strictly from live Firestore
 * (`mpexam2-c4af5`, `(default)` database) and returns the canonical XML sitemap.
 * Production builds and serverless requests NEVER fall back to sample INITIAL_POSTS.
 */
export async function getLiveSitemapResult(baseUrl: string = DEFAULT_BASE_URL): Promise<LiveSitemapResult> {
  if (
    cachedSitemap &&
    cachedSitemap.baseUrl === baseUrl &&
    Date.now() - cachedSitemap.fetchedAt < SITEMAP_CACHE_TTL_MS
  ) {
    return cachedSitemap.result;
  }

  if (inflightSitemap && (!cachedSitemap || cachedSitemap.baseUrl === baseUrl)) {
    return inflightSitemap;
  }

  const db = getSharedFirestore({ forceLongPolling: false });
  if (!db) {
    if (cachedSitemap && cachedSitemap.baseUrl === baseUrl) {
      return cachedSitemap.result;
    }
    throw new Error(
      `[SitemapFetcher] Firebase is not configured for project ${firebaseConfig.projectId || '(unknown)'}. Refusing to emit sample fallback URLs.`
    );
  }

  inflightSitemap = (async () => {
    try {
      // Query strictly where status == 'published' to comply with Firestore security rules
      const [postSnap, catSnap] = await Promise.all([
        getDocs(query(collection(db, 'posts'), where('status', '==', 'published'))),
        getDocs(collection(db, 'categories'))
      ]);
      const firestorePosts = postSnap.docs
        .map(d => ({ ...d.data(), id: d.id } as Post))
        .filter(p => p.status === 'published' && typeof p.slug === 'string' && p.slug.trim().length > 0);

      firestorePosts.sort((a, b) => {
        const dateA = new Date(a.publishedAt || a.createdAt || 0).getTime();
        const dateB = new Date(b.publishedAt || b.createdAt || 0).getTime();
        return dateB - dateA;
      });

      const firestoreCats = catSnap.docs.map(d => ({ ...d.data(), id: d.id } as Category));
      firestoreCats.sort((a, b) => (a.order || 0) - (b.order || 0));

      const categories = firestoreCats.length > 0 ? firestoreCats : INITIAL_CATEGORIES;
      console.log(
        `[SitemapFetcher] Queried live Firestore (${firebaseConfig.projectId}) successfully: ${firestorePosts.length} published posts, ${categories.length} categories.`
      );

      const result: LiveSitemapResult = {
        xml: generateSitemapXml(firestorePosts, categories, baseUrl),
        source: 'firestore-live',
        postsCount: firestorePosts.length,
        categoriesCount: categories.length
      };
      cachedSitemap = { result, fetchedAt: Date.now(), baseUrl };
      return result;
    } catch (err) {
      if (cachedSitemap && cachedSitemap.baseUrl === baseUrl) {
        console.warn('[SitemapFetcher] Live Firestore query failed; returning stale cached sitemap:', err);
        return cachedSitemap.result;
      }
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(`[SitemapFetcher] Live Firestore query failed for ${firebaseConfig.projectId}:`, err);
      throw new Error(`Firestore live query failed for sitemap: ${errMsg}`);
    } finally {
      inflightSitemap = null;
    }
  })();

  return inflightSitemap;
}

export async function getLiveSitemapXml(baseUrl: string = DEFAULT_BASE_URL): Promise<string> {
  const result = await getLiveSitemapResult(baseUrl);
  return result.xml;
}
