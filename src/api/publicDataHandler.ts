import {
  collection,
  getDocs,
  limit as fsLimit,
  query,
  where
} from 'firebase/firestore';
import { getSharedFirestore } from '../lib/firebaseConfig';
import { INITIAL_CATEGORIES } from '../data/initialData';
import type { Category, Post } from '../types';
import { comparePostsNewestFirst } from '../utils/postOrdering';
import { normalizePostSlug } from '../utils/sitemapGenerator';

const CACHE_TTL_MS = 5 * 60_000; // 5m shared warm-instance cache aligned with CDN s-maxage=300
const CDN_CACHE_HEADER = 'public, s-maxage=300, stale-while-revalidate=3600';
const NOT_FOUND_CACHE_HEADER = 'public, s-maxage=60, stale-while-revalidate=300';
const SAFE_SLUG_RE = /^[a-zA-Z0-9_-]{1,300}$/;
const SAFE_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export interface PublicDataset {
  posts: Post[];
  categories: Category[];
  fetchedAt: number;
}

export type PublicPostLookupResult =
  | { status: 'found'; post: Post }
  | { status: 'not_found' }
  | { status: 'error'; error?: unknown };

export interface PublicDataHandlerDeps {
  fetchDataset?: (forceRefresh?: boolean) => Promise<PublicDataset>;
  fetchPostBySlug?: (rawSlug: string) => Promise<PublicPostLookupResult>;
}

let cachedDataset: PublicDataset | null = null;
let inflightDatasetPromise: Promise<PublicDataset> | null = null;

export function resetPublicDataCache(): void {
  cachedDataset = null;
  inflightDatasetPromise = null;
}

function sanitizePublicPost(raw: Record<string, any>, id: string): Post | null {
  if (!raw || raw.status !== 'published') return null;
  const slug = typeof raw.slug === 'string' ? raw.slug.trim() : '';
  if (!slug) return null;
  return { ...raw, id } as Post;
}

/**
 * Fetches ALL published posts and categories with no 200-post cap.
 * Uses only the single-field status=='published' index so posts missing publishedAt
 * are never dropped and no composite index failure can block public reads.
 */
async function fetchLivePublicDataset(forceRefresh = false): Promise<PublicDataset> {
  if (!forceRefresh && cachedDataset && Date.now() - cachedDataset.fetchedAt < CACHE_TTL_MS) {
    return cachedDataset;
  }

  if (inflightDatasetPromise) {
    return inflightDatasetPromise;
  }

  const db = getSharedFirestore({ forceLongPolling: false });
  if (!db) {
    if (cachedDataset) {
      return cachedDataset;
    }
    throw new Error('Firebase Firestore is unavailable for public data fetch.');
  }

  inflightDatasetPromise = (async () => {
    try {
      const [postSnap, catSnap] = await Promise.all([
        getDocs(query(collection(db, 'posts'), where('status', '==', 'published'))),
        getDocs(collection(db, 'categories'))
      ]);

      const deduped = new Map<string, Post>();
      for (const d of postSnap.docs) {
        const post = sanitizePublicPost(d.data() as Record<string, any>, d.id);
        if (post) {
          deduped.set(post.id, post);
        }
      }

      const posts = Array.from(deduped.values()).sort(comparePostsNewestFirst);
      const firestoreCats = catSnap.docs.map(d => ({ ...d.data(), id: d.id } as Category));
      firestoreCats.sort((a, b) => (a.order || 0) - (b.order || 0));
      const categories = firestoreCats.length > 0 ? firestoreCats : INITIAL_CATEGORIES;

      const dataset: PublicDataset = { posts, categories, fetchedAt: Date.now() };
      cachedDataset = dataset;
      return dataset;
    } catch (err) {
      if (cachedDataset) {
        console.warn('[API /public-data] Firestore fetch failed; serving stale cached dataset:', err);
        return cachedDataset;
      }
      throw err;
    } finally {
      inflightDatasetPromise = null;
    }
  })();

  return inflightDatasetPromise;
}

/**
 * Single-post targeted lookup by slug (with published-only doc ID fallback).
 * Strictly distinguishes temporary database errors from genuinely missing posts.
 */
async function fetchLivePublishedPostBySlug(rawSlug: string): Promise<PublicPostLookupResult> {
  const trimmed = rawSlug.trim();
  const normalizedSlug = normalizePostSlug(trimmed);
  if (!normalizedSlug || !SAFE_SLUG_RE.test(trimmed)) {
    return { status: 'not_found' };
  }

  // Check warm in-memory dataset first (0 Firestore reads)
  if (cachedDataset && Date.now() - cachedDataset.fetchedAt < CACHE_TTL_MS) {
    const hit = cachedDataset.posts.find(
      p => normalizePostSlug(p.slug) === normalizedSlug || p.id === trimmed
    );
    if (hit) {
      return { status: 'found', post: hit };
    }
  }

  const db = getSharedFirestore({ forceLongPolling: false });
  if (!db) {
    return { status: 'error', error: new Error('Firestore unavailable for single-post lookup.') };
  }

  try {
    const q = query(
      collection(db, 'posts'),
      where('status', '==', 'published'),
      where('slug', '==', normalizedSlug),
      fsLimit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const docSnap = snap.docs[0];
      const post = sanitizePublicPost(docSnap.data() as Record<string, any>, docSnap.id);
      if (post) {
        return { status: 'found', post };
      }
    }

    // Fallback: published-only document ID field query (avoids permission-denied from
    // both direct getDoc and where(documentId(), ...) on missing or non-published docs)
    const idCandidates = trimmed === normalizedSlug ? [trimmed] : [trimmed, normalizedSlug];
    for (const candidateId of idCandidates) {
      if (!SAFE_DOC_ID_RE.test(candidateId)) continue;
      const idQuery = query(
        collection(db, 'posts'),
        where('status', '==', 'published'),
        where('id', '==', candidateId),
        fsLimit(1)
      );
      const idSnap = await getDocs(idQuery);
      if (!idSnap.empty) {
        const docSnap = idSnap.docs[0];
        const post = sanitizePublicPost(docSnap.data() as Record<string, any>, docSnap.id);
        if (post) {
          return { status: 'found', post };
        }
      }
    }

    return { status: 'not_found' };
  } catch (error) {
    console.error('[API /public-data] Single-post lookup failed:', error);
    return { status: 'error', error };
  }
}

function readSlugQueryParam(req: any): string | null {
  const direct = req?.query?.slug;
  if (typeof direct === 'string') {
    return direct.trim();
  }
  if (Array.isArray(direct) && typeof direct[0] === 'string') {
    return direct[0].trim();
  }
  const rawUrl = String(req?.url || '');
  const qIdx = rawUrl.indexOf('?');
  if (qIdx !== -1) {
    const params = new URLSearchParams(rawUrl.slice(qIdx + 1));
    const parsed = params.get('slug');
    if (parsed !== null) {
      return parsed.trim();
    }
  }
  return null;
}

function sendJson(res: any, statusCode: number, body: Record<string, unknown>, cacheControl: string) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(statusCode).send(JSON.stringify(body));
}

export async function handlePublicDataRequest(req: any, res: any, deps?: PublicDataHandlerDeps) {
  const method = String(req?.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return sendJson(res, 405, { status: 'error', error: 'method_not_allowed' }, 'no-store');
  }

  const slugParam = readSlugQueryParam(req);

  // Single-post CDN-cached lookup: GET /api/public-data?slug=<slug>
  if (slugParam !== null) {
    if (!slugParam || !SAFE_SLUG_RE.test(slugParam)) {
      return sendJson(res, 404, { status: 'not_found' }, NOT_FOUND_CACHE_HEADER);
    }

    const fetchPostBySlug = deps?.fetchPostBySlug || fetchLivePublishedPostBySlug;
    try {
      const result = await fetchPostBySlug(slugParam);
      if (result.status === 'found') {
        // Guarantee only published posts are ever returned over this public endpoint
        if (result.post.status !== 'published') {
          return sendJson(res, 404, { status: 'not_found' }, NOT_FOUND_CACHE_HEADER);
        }
        return sendJson(
          res,
          200,
          { status: 'found', post: result.post },
          CDN_CACHE_HEADER
        );
      }
      if (result.status === 'not_found') {
        return sendJson(res, 404, { status: 'not_found' }, NOT_FOUND_CACHE_HEADER);
      }
      res.setHeader('Retry-After', '60');
      return sendJson(res, 503, { status: 'error', error: 'temporarily_unavailable' }, 'no-store');
    } catch (err) {
      console.error('[API /public-data] Unexpected single-post error:', err);
      res.setHeader('Retry-After', '60');
      return sendJson(res, 503, { status: 'error', error: 'temporarily_unavailable' }, 'no-store');
    }
  }

  // Bulk CDN-cached dataset: GET /api/public-data
  const fetchDataset = deps?.fetchDataset || fetchLivePublicDataset;
  try {
    const dataset = await fetchDataset(false);
    const publishedOnly = dataset.posts.filter(p => p && p.status === 'published' && p.id && p.slug);
    return sendJson(
      res,
      200,
      {
        status: 'ok',
        posts: publishedOnly,
        categories: dataset.categories,
        count: publishedOnly.length,
        fetchedAt: dataset.fetchedAt
      },
      CDN_CACHE_HEADER
    );
  } catch (err) {
    console.error('[API /public-data] Dataset fetch failed:', err);
    res.setHeader('Retry-After', '120');
    return sendJson(res, 503, { status: 'error', error: 'temporarily_unavailable' }, 'no-store');
  }
}

/**
 * Vercel Serverless Shared CDN Endpoint for public MP Exam Update data.
 * Bundled to api/public-data.js via scripts/build-api.ts.
 */
export default async function handler(req: any, res: any) {
  return handlePublicDataRequest(req, res);
}
