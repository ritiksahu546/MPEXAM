import fs from 'fs';
import path from 'path';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { getSharedFirestore, closeSharedFirestore, firebaseConfig } from '../src/lib/firebaseConfig';
import { INITIAL_CATEGORIES } from '../src/data/initialData';
import { Post, Category } from '../src/types';
import { renderSsrRoute } from '../src/services/ssrRenderer';
import { generateAndWriteSitemap } from './build-sitemap';

async function fetchLivePublishedData(): Promise<{ posts: Post[]; categories: Category[] }> {
  const db = getSharedFirestore({ forceLongPolling: false });
  if (!db) {
    throw new Error(
      `[Prerender] Firebase is not configured for ${firebaseConfig.projectId || '(unknown)'}. Refusing to prerender sample INITIAL_POSTS.`
    );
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

  console.log(
    `[Prerender] Loaded ${posts.length} live published posts and ${categories.length} categories from ${firebaseConfig.projectId}.`
  );
  return { posts, categories };
}

/**
 * V21 Build-time Prerender & Dynamic SSR Shell Prep:
 * 1. Saves pristine Vite shell to dist/_shell.html for /api/render.ts (dynamic SSR with zero manual redeployment).
 * 2. Prerenders live homepage HTML into dist/index.html for instant CDN TTFB on /.
 * 3. Removes dist/sitemap.xml so Vercel always serves live /sitemap.xml via /api/sitemap instead of a stale static copy.
 * 4. Deliberately avoids writing nested dist/<route>/index.html directories that conflict with trailingSlash: false on Vercel.
 */
export async function runPrerender(): Promise<void> {
  const distDir = path.resolve(process.cwd(), 'dist');
  const indexPath = path.resolve(distDir, 'index.html');
  const shellPath = path.resolve(distDir, '_shell.html');

  if (!fs.existsSync(indexPath)) {
    console.warn('[Prerender] dist/index.html not found. Run vite build first.');
    return;
  }

  const baseShellHtml = fs.readFileSync(indexPath, 'utf-8');
  fs.writeFileSync(shellPath, baseShellHtml, 'utf-8');
  console.log(`[Prerender] Preserved pristine Vite SSR shell at ${shellPath}`);

  const { posts, categories } = await fetchLivePublishedData();

  // Prerender fresh homepage into dist/index.html
  const homeRendered = renderSsrRoute('/', baseShellHtml, posts, categories);
  fs.writeFileSync(indexPath, homeRendered.html, 'utf-8');
  console.log(`[Prerender] Updated ${indexPath} with live homepage SSR HTML (${posts.length} published posts).`);

  // Write genuine 404.html fallback
  const notFoundRendered = renderSsrRoute('/404', baseShellHtml, posts, categories);
  fs.writeFileSync(path.resolve(distDir, '404.html'), notFoundRendered.html, 'utf-8');

  // Remove static dist/sitemap.xml so Vercel rewrites /sitemap.xml -> /api/sitemap dynamically
  const distSitemapPath = path.resolve(distDir, 'sitemap.xml');
  if (fs.existsSync(distSitemapPath)) {
    fs.unlinkSync(distSitemapPath);
    console.log('[Prerender] Removed static dist/sitemap.xml so Vercel serves live /api/sitemap dynamically.');
  }

  // Keep public/sitemap.xml fresh from live Firestore for local dev & audit reference
  await generateAndWriteSitemap();
}

// Auto-run if executed via tsx
if (process.argv[1] && process.argv[1].endsWith('prerender.ts')) {
  runPrerender()
    .then(async () => {
      await closeSharedFirestore();
      process.exit(0);
    })
    .catch(async err => {
      await closeSharedFirestore();
      console.error('[Prerender] FATAL:', err);
      process.exit(1);
    });
}
