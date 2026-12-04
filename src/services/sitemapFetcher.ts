import { collection, query, where, getDocs } from 'firebase/firestore';
import { getSharedFirestore, firebaseConfig } from '../lib/firebaseConfig';
import { INITIAL_POSTS, INITIAL_CATEGORIES } from '../data/initialData';
import { Post, Category } from '../types';
import { generateSitemapXml, DEFAULT_BASE_URL } from '../utils/sitemapGenerator';

export interface LiveSitemapResult {
  xml: string;
  source: 'firestore-live' | 'migration-fallback';
  postsCount: number;
  categoriesCount: number;
  warning?: string;
}

/**
 * Fetches all currently published posts and categories from the connected Firebase project
 * (`mpexam2-c4af5`) via the single shared Firestore instance and returns the XML sitemap.
 */
export async function getLiveSitemapResult(baseUrl: string = DEFAULT_BASE_URL): Promise<LiveSitemapResult> {
  const db = getSharedFirestore({ forceLongPolling: false });
  if (!db) {
    const fallbackPosts = INITIAL_POSTS.filter(p => p.status === 'published');
    return {
      xml: generateSitemapXml(fallbackPosts, INITIAL_CATEGORIES, baseUrl),
      source: 'migration-fallback',
      postsCount: fallbackPosts.length,
      categoriesCount: INITIAL_CATEGORIES.length,
      warning: 'Firebase is not configured; using fallback dataset to preserve indexed URLs.'
    };
  }

  try {
    // Query strictly where status == 'published' to comply with Firestore security rules
    const postQuery = query(collection(db, 'posts'), where('status', '==', 'published'));
    const postSnap = await getDocs(postQuery);
    const firestorePosts = postSnap.docs.map(d => ({ ...d.data(), id: d.id } as Post));

    firestorePosts.sort((a, b) => {
      const dateA = new Date(a.publishedAt || a.createdAt || 0).getTime();
      const dateB = new Date(b.publishedAt || b.createdAt || 0).getTime();
      return dateB - dateA;
    });

    const catSnap = await getDocs(collection(db, 'categories'));
    const firestoreCats = catSnap.docs.map(d => ({ ...d.data(), id: d.id } as Category));
    firestoreCats.sort((a, b) => (a.order || 0) - (b.order || 0));

    // If the newly connected database has no published posts yet (pre-migration), preserve fallback URLs
    // so indexed pages are not accidentally dropped from sitemap.xml during cutover.
    if (firestorePosts.length === 0) {
      const fallbackPosts = INITIAL_POSTS.filter(p => p.status === 'published');
      const categories = firestoreCats.length > 0 ? firestoreCats : INITIAL_CATEGORIES;
      const warning = `[SitemapFetcher] Connected to ${firebaseConfig.projectId}, but 0 published posts found yet. Preserving existing URLs until posts are migrated or published.`;
      console.warn(warning);
      return {
        xml: generateSitemapXml(fallbackPosts, categories, baseUrl),
        source: 'migration-fallback',
        postsCount: fallbackPosts.length,
        categoriesCount: categories.length,
        warning
      };
    }

    const categories = firestoreCats.length > 0 ? firestoreCats : INITIAL_CATEGORIES;
    console.log(
      `[SitemapFetcher] Queried live Firestore (${firebaseConfig.projectId}) successfully: ${firestorePosts.length} published posts, ${categories.length} categories.`
    );

    return {
      xml: generateSitemapXml(firestorePosts, categories, baseUrl),
      source: 'firestore-live',
      postsCount: firestorePosts.length,
      categoriesCount: categories.length
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const errCode = (err as { code?: string })?.code || '';
    const isPermissionOrEmpty =
      errCode === 'permission-denied' ||
      errMsg.toLowerCase().includes('permission') ||
      errMsg.toLowerCase().includes('insufficient');

    if (isPermissionOrEmpty) {
      const warning = `[SitemapFetcher] Firestore (${firebaseConfig.projectId}) returned permission-denied (deploy firestore.rules to enable live reads). Preserving fallback sitemap URLs.`;
      console.warn(warning);
      const fallbackPosts = INITIAL_POSTS.filter(p => p.status === 'published');
      return {
        xml: generateSitemapXml(fallbackPosts, INITIAL_CATEGORIES, baseUrl),
        source: 'migration-fallback',
        postsCount: fallbackPosts.length,
        categoriesCount: INITIAL_CATEGORIES.length,
        warning
      };
    }

    console.error(`[SitemapFetcher] Firestore query failed for ${firebaseConfig.projectId}:`, err);
    throw new Error(`Firestore live query failed for sitemap: ${errMsg}`);
  }
}

export async function getLiveSitemapXml(baseUrl: string = DEFAULT_BASE_URL): Promise<string> {
  const result = await getLiveSitemapResult(baseUrl);
  return result.xml;
}
