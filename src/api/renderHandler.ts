import fs from 'fs';
import path from 'path';
import { collection, query, where, getDocs, limit as fsLimit } from 'firebase/firestore';
import { getSharedFirestore } from '../lib/firebaseConfig';
import { INITIAL_CATEGORIES } from '../data/initialData';
import type { Post, Category } from '../types';
import { renderSsrRoute } from '../services/ssrRenderer';
import { normalizePostSlug } from '../utils/sitemapGenerator';

const CACHE_TTL_MS = 5 * 60_000; // 5m warm instance cache; missing slugs still trigger a live single-doc lookup

interface CachedDataset {
  posts: Post[];
  categories: Category[];
  fetchedAt: number;
}

export type SinglePostLookupResult =
  | { status: 'found'; post: Post }
  | { status: 'not_found' }
  | { status: 'error'; error: unknown };

export interface RenderHandlerDeps {
  fetchDataset?: (forceRefresh?: boolean) => Promise<{ posts: Post[]; categories: Category[] }>;
  fetchPostBySlug?: (slug: string) => Promise<SinglePostLookupResult>;
  loadTemplate?: () => string;
}

let cachedTemplateHtml: string | null = null;
let cachedDataset: CachedDataset | null = null;
let inflightDatasetPromise: Promise<{ posts: Post[]; categories: Category[] }> | null = null;

export function resetRenderHandlerCache(): void {
  cachedTemplateHtml = null;
  cachedDataset = null;
  inflightDatasetPromise = null;
}

/**
 * Generates a clean temporary-unavailable HTML response with HTTP 503 semantics:
 * - NO homepage canonical link (prevents duplicate-canonical indexing during Firestore quota/outage)
 * - Explicit noindex, nofollow robots directive
 * - Zero fake JobPosting or homepage structured data
 */
export function renderServiceUnavailableHtml(reason: 'dataset' | 'post_lookup' = 'dataset'): string {
  const detailHindi =
    reason === 'post_lookup'
      ? 'डेटाबेस से इस पोस्ट की जानकारी प्राप्त करने में अस्थायी समस्या आई है। कृपया कुछ समय बाद पुनः प्रयास करें।'
      : 'डेटाबेस सेवा अस्थायी रूप से व्यस्त है या कोटा सीमा पर पहुँच गई है। कृपया कुछ ही मिनटों में पुनः प्रयास करें।';

  return `<!doctype html>
<html lang="hi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>सेवा अस्थायी रूप से अनुपलब्ध (503) | MP Exam Update</title>
    <meta name="robots" content="noindex, nofollow" />
    <meta name="description" content="MP Exam Update सेवा अस्थायी रूप से अनुपलब्ध है। कृपया थोड़ी देर बाद पुनः प्रयास करें।" />
  </head>
  <body style="font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px 16px;">
    <main style="max-width: 600px; margin: 48px auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px;">
      <h1 style="margin: 0 0 12px; font-size: 22px; color: #0f2b5b;">सेवा अस्थायी रूप से अनुपलब्ध (503)</h1>
      <p style="margin: 0 0 12px; font-size: 15px; line-height: 1.6; color: #334155;">${detailHindi}</p>
      <p style="margin: 0; font-size: 13px; color: #64748b;">Service is temporarily unavailable due to a database limit or connection error. Please retry shortly.</p>
    </main>
  </body>
</html>`;
}

function loadHtmlTemplate(): string {
  if (cachedTemplateHtml) return cachedTemplateHtml;

  const candidates = [
    path.resolve(process.cwd(), 'dist', '_shell.html'),
    path.resolve(process.cwd(), 'dist', 'index.html'),
    path.resolve(process.cwd(), 'index.html')
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      cachedTemplateHtml = fs.readFileSync(filePath, 'utf-8');
      return cachedTemplateHtml;
    }
  }

  return `<!doctype html><html lang="hi"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>MP Exam Update</title><meta name="description" content="" /><link rel="canonical" href="https://www.mpexamupdates.in/" /><meta name="robots" content="index, follow" /><meta property="og:title" content="" /><meta property="og:description" content="" /><meta property="og:type" content="website" /><meta property="og:url" content="https://www.mpexamupdates.in/" /><meta property="og:image" content="https://www.mpexamupdates.in/og-banner.png" /><meta name="twitter:title" content="" /><meta name="twitter:description" content="" /><meta name="twitter:image" content="https://www.mpexamupdates.in/og-banner.png" /><script id="seo-json-ld" type="application/ld+json">{}</script></head><body><div id="root"><!--PRERENDER_START--><!--PRERENDER_END--></div></body></html>`;
}

async function fetchLiveDataset(forceRefresh = false): Promise<{ posts: Post[]; categories: Category[] }> {
  if (!forceRefresh && cachedDataset && Date.now() - cachedDataset.fetchedAt < CACHE_TTL_MS) {
    return { posts: cachedDataset.posts, categories: cachedDataset.categories };
  }

  if (inflightDatasetPromise) {
    return inflightDatasetPromise;
  }

  const db = getSharedFirestore({ forceLongPolling: false });
  if (!db) {
    if (cachedDataset) {
      return { posts: cachedDataset.posts, categories: cachedDataset.categories };
    }
    throw new Error('Firebase Firestore is not configured for SSR rendering.');
  }

  inflightDatasetPromise = (async () => {
    try {
      const [postSnap, catSnap] = await Promise.all([
        getDocs(query(collection(db, 'posts'), where('status', '==', 'published'))),
        getDocs(collection(db, 'categories'))
      ]);

      const posts = postSnap.docs
        .map(d => ({ ...d.data(), id: d.id } as Post))
        .filter(p => p.status === 'published' && typeof p.slug === 'string' && p.slug.trim().length > 0);

      posts.sort((a, b) => {
        const dateA = new Date(a.publishedAt || a.createdAt || 0).getTime();
        const dateB = new Date(b.publishedAt || b.createdAt || 0).getTime();
        return dateB - dateA;
      });

      const firestoreCats = catSnap.docs.map(d => ({ ...d.data(), id: d.id } as Category));
      firestoreCats.sort((a, b) => (a.order || 0) - (b.order || 0));
      const categories = firestoreCats.length > 0 ? firestoreCats : INITIAL_CATEGORIES;

      cachedDataset = { posts, categories, fetchedAt: Date.now() };
      return { posts, categories };
    } catch (err) {
      if (cachedDataset) {
        console.warn('[API /render] Firestore fetch failed; serving stale cached dataset:', err);
        return { posts: cachedDataset.posts, categories: cachedDataset.categories };
      }
      throw err;
    } finally {
      inflightDatasetPromise = null;
    }
  })();

  return inflightDatasetPromise;
}

const SAFE_FIRESTORE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

/**
 * Direct single-slug lookup returning a discriminated result so temporary Firestore
 * errors NEVER get misclassified as HTTP 404 (not_found).
 *
 * Uses published-only field list queries (`where('status', '==', 'published')` +
 * `where('slug', ...)` / `where('id', ...)`) because live Firestore security rules
 * deny both direct `getDoc` and `where(documentId(), ...)` when a document is missing
 * or non-published, returning permission-denied instead of an empty result.
 */
async function fetchSinglePublishedPostBySlug(rawSlug: string): Promise<SinglePostLookupResult> {
  const trimmed = String(rawSlug || '').trim();
  const normalizedSlug = normalizePostSlug(trimmed);
  const db = getSharedFirestore({ forceLongPolling: false });
  if (!db || !normalizedSlug) {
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
      const data = docSnap.data() as Record<string, any>;
      if (data?.status === 'published' && typeof data.slug === 'string' && data.slug.trim()) {
        return { status: 'found', post: { ...data, id: docSnap.id } as Post };
      }
    }

    const idCandidates = trimmed === normalizedSlug ? [trimmed] : [trimmed, normalizedSlug];
    for (const candidateId of idCandidates) {
      if (!SAFE_FIRESTORE_ID_RE.test(candidateId)) continue;
      const idQuery = query(
        collection(db, 'posts'),
        where('status', '==', 'published'),
        where('id', '==', candidateId),
        fsLimit(1)
      );
      const idSnap = await getDocs(idQuery);
      if (!idSnap.empty) {
        const docSnap = idSnap.docs[0];
        const data = docSnap.data() as Record<string, any>;
        if (data?.status === 'published' && typeof data.slug === 'string' && data.slug.trim()) {
          return { status: 'found', post: { ...data, id: docSnap.id } as Post };
        }
      }
    }

    return { status: 'not_found' };
  } catch (error) {
    console.error('[API /render] Single-post lookup failed:', error);
    return { status: 'error', error };
  }
}

function resolveRequestPath(req: any): string {
  const queryPath = req?.query?.__path;
  if (typeof queryPath === 'string' && queryPath.trim()) {
    return queryPath.startsWith('/') ? queryPath : `/${queryPath}`;
  }
  if (Array.isArray(queryPath) && queryPath.length > 0) {
    const joined = queryPath.join('/');
    return joined.startsWith('/') ? joined : `/${joined}`;
  }
  const rawUrl = String(req?.url || '/').split('?')[0];
  if (rawUrl.startsWith('/api/render')) {
    return '/';
  }
  return rawUrl || '/';
}

function sendServiceUnavailable(res: any, reason: 'dataset' | 'post_lookup', retryAfterSec = 300) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Retry-After', String(retryAfterSec));
  res.setHeader('X-MPExam-Route-Type', reason === 'post_lookup' ? 'transient_lookup_error' : 'transient_backend_error');
  return res.status(503).send(renderServiceUnavailableHtml(reason));
}

export async function handleRenderRequest(req: any, res: any, deps?: RenderHandlerDeps) {
  try {
    const requestPath = resolveRequestPath(req);
    const loadTemplate = deps?.loadTemplate || loadHtmlTemplate;
    const fetchDataset = deps?.fetchDataset || fetchLiveDataset;
    const fetchPostBySlug = deps?.fetchPostBySlug || fetchSinglePublishedPostBySlug;

    const baseHtml = loadTemplate();
    const cleanPath = requestPath.replace(/^\/+/, '').replace(/\/+$/, '');
    const lowerPath = cleanPath.toLowerCase();

    // Private / auth utility routes (/admin, /admin/*, /reset-password, /reset-password/*)
    // render their noindex SPA shells independently of public Firestore dataset reads so
    // staff access and password recovery stay available during quota exhaustion or outages.
    if (
      lowerPath === 'admin' ||
      lowerPath.startsWith('admin/') ||
      lowerPath === 'reset-password' ||
      lowerPath.startsWith('reset-password/')
    ) {
      const shellResult = renderSsrRoute(requestPath, baseHtml, [], []);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Robots-Tag', shellResult.robotsTag);
      res.setHeader('Cache-Control', shellResult.cacheControl);
      res.setHeader('X-MPExam-Route-Type', shellResult.routeType);
      return res.status(shellResult.statusCode).send(shellResult.html);
    }

    let { posts, categories } = await fetchDataset(false);

    // If requesting /job/:slug and slug is not in cached list, perform an instant live lookup
    if (lowerPath.startsWith('job/')) {
      const rawTarget = cleanPath.slice(4).trim();
      const targetSlug = normalizePostSlug(rawTarget);
      const inCache = posts.some(
        p => normalizePostSlug(p.slug) === targetSlug || p.id === rawTarget || p.id === targetSlug
      );
      if (!inCache && targetSlug) {
        const lookup = await fetchPostBySlug(rawTarget);
        if (lookup.status === 'error') {
          // Never return a false HTTP 404 when Firestore lookup fails temporarily
          return sendServiceUnavailable(res, 'post_lookup', 120);
        }
        if (lookup.status === 'found') {
          posts = [lookup.post, ...posts];
          if (!deps?.fetchDataset) {
            cachedDataset = { posts, categories, fetchedAt: Date.now() };
          }
        }
      }
    }

    const result = renderSsrRoute(requestPath, baseHtml, posts, categories);

    if (result.redirectLocation && (result.statusCode === 301 || result.statusCode === 308)) {
      res.setHeader('Location', result.redirectLocation);
      res.setHeader('Cache-Control', result.cacheControl);
      return res.status(result.statusCode).end();
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Robots-Tag', result.robotsTag);
    res.setHeader('Cache-Control', result.cacheControl);
    res.setHeader('X-MPExam-Route-Type', result.routeType);
    return res.status(result.statusCode).send(result.html);
  } catch (error) {
    console.error('[API /render] SSR render failed:', error);
    // Return HTTP 503 + noindex, nofollow WITHOUT homepage canonical tag
    return sendServiceUnavailable(res, 'dataset', 300);
  }
}

/**
 * Vercel Serverless Dynamic SSR Renderer for MP Exam Update.
 * Bundled to api/render.js via scripts/build-api.ts so Node ESM has zero relative
 * src/* module resolution issues at runtime.
 */
export default async function handler(req: any, res: any) {
  return handleRenderRequest(req, res);
}
