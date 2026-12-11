import fs from 'fs';
import path from 'path';
import { collection, query, where, getDocs, limit as fsLimit } from 'firebase/firestore';
import { getSharedFirestore } from '../src/lib/firebaseConfig';
import { INITIAL_CATEGORIES } from '../src/data/initialData';
import { Post, Category } from '../src/types';
import { renderSsrRoute } from '../src/services/ssrRenderer';
import { normalizePostSlug } from '../src/utils/sitemapGenerator';

const CACHE_TTL_MS = 60_000; // 60s warm instance cache; missing slugs trigger an immediate live lookup

interface CachedDataset {
  posts: Post[];
  categories: Category[];
  fetchedAt: number;
}

let cachedTemplateHtml: string | null = null;
let cachedDataset: CachedDataset | null = null;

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

  const db = getSharedFirestore({ forceLongPolling: false });
  if (!db) {
    throw new Error('Firebase Firestore is not configured for SSR rendering.');
  }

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
}

/**
 * Direct single-slug lookup so a post published by Muse AI seconds ago resolves immediately
 * even before the 60-second warm cache expires.
 */
async function fetchSinglePublishedPostBySlug(slug: string): Promise<Post | null> {
  const db = getSharedFirestore({ forceLongPolling: false });
  if (!db || !slug) return null;
  try {
    const q = query(
      collection(db, 'posts'),
      where('status', '==', 'published'),
      where('slug', '==', slug),
      fsLimit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const docSnap = snap.docs[0];
    return { ...docSnap.data(), id: docSnap.id } as Post;
  } catch {
    return null;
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

/**
 * Vercel Serverless Dynamic SSR Renderer for MP Exam Update.
 * Serves live published Firestore posts (including newly published Muse AI posts) immediately
 * with zero manual redeployment, accurate HTTP 200/301/404 status codes, self-referencing
 * www canonical URLs, X-Robots-Tag headers, JSON-LD, and crawlable semantic HTML.
 */
export default async function handler(req: any, res: any) {
  try {
    const requestPath = resolveRequestPath(req);
    const baseHtml = loadHtmlTemplate();

    let { posts, categories } = await fetchLiveDataset(false);

    // If requesting /job/:slug and slug is not in cached list, perform an instant live lookup
    const cleanPath = requestPath.replace(/^\/+/, '').replace(/\/+$/, '');
    if (cleanPath.toLowerCase().startsWith('job/')) {
      const targetSlug = normalizePostSlug(cleanPath.slice(4));
      const inCache = posts.some(p => normalizePostSlug(p.slug) === targetSlug || p.id === targetSlug);
      if (!inCache && targetSlug) {
        const freshPost = await fetchSinglePublishedPostBySlug(targetSlug);
        if (freshPost) {
          posts = [freshPost, ...posts];
          cachedDataset = { posts, categories, fetchedAt: Date.now() };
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
    const fallbackHtml = loadHtmlTemplate();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(fallbackHtml);
  }
}
