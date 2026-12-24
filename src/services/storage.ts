import { 
  Post, 
  Category, 
  Tag,
  AdSlotConfig, 
  ImportantLink, 
  SiteSettings, 
  StaffRole,
  HomepageSectionsConfig 
} from '../types';
import { 
  INITIAL_POSTS, 
  INITIAL_CATEGORIES, 
  INITIAL_AD_SLOTS, 
  INITIAL_IMPORTANT_LINKS, 
  INITIAL_SITE_SETTINGS 
} from '../data/initialData';
import { 
  auth,
  db, 
  isFirebaseConfigured, 
  handleFirestoreError, 
  OperationType 
} from './firebase';
import { comparePostsNewestFirst } from '../utils/postOrdering';
import { 
  collection, 
  getDocs, 
  doc, 
  setDoc, 
  deleteDoc,
  getDoc,
  query,
  where,
  orderBy,
  limit as fsLimit,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData
} from 'firebase/firestore';

const LEGACY_POSTS_KEY = 'mp_exam_posts_v3';
const STORAGE_KEYS = {
  PUBLIC_POSTS: 'mp_exam_public_posts_v4',
  CATEGORIES: 'mp_exam_categories_v3',
  TAGS: 'mp_exam_tags_v3',
  ADS: 'mp_exam_ads_v3',
  LINKS: 'mp_exam_links_v3',
  SETTINGS: 'mp_exam_settings_v3',
  HOMEPAGE: 'mp_exam_homepage_v3',
  MEDIA_LIBRARY: 'mp_exam_media_library_v2'
};

export const INITIAL_HOMEPAGE_SECTIONS: HomepageSectionsConfig = {
  featuredPosts: true,
  latestPosts: true,
  trendingPosts: true,
  importantLinks: true,
  announcementBar: true,
  quickCategoryGrid: true,
  mppscUpdates: true,
  mpesbUpdates: true,
  policeUpdates: true,
  teacherUpdates: true,
  examCalendar: true
};

const CACHE_META_KEY = 'mp_exam_cache_meta_v1';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes shared public TTL to cut Firestore Spark-plan reads
const PUBLIC_PAGE_SIZE = 100;
const MAX_PUBLIC_PAGES = 100; // Loop-safety guard only (supports up to 10,000 published posts, no 200-post cap)
const PUBLIC_DATA_TIMEOUT_MS = 4500;
const SAFE_LOOKUP_SLUG_RE = /^[a-zA-Z0-9_-]{1,300}$/;
const SAFE_LOOKUP_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const CACHE_CHANNEL_NAME = 'mp_exam_public_cache_v1';

// In-memory cache & in-flight deduplication to optimize Firebase reads & reduce quota usage
let memoryPostsCache: { data: Post[]; timestamp: number } | null = null;
let memoryAdminPostsCache: { data: Post[]; timestamp: number } | null = null;
let memoryCategoriesCache: { data: Category[]; timestamp: number } | null = null;
let memoryTagsCache: { data: Tag[]; timestamp: number } | null = null;
let memoryAdsCache: { data: AdSlotConfig[]; timestamp: number } | null = null;
let memoryLinksCache: { data: ImportantLink[]; timestamp: number } | null = null;
let memoryHomepageCache: { data: HomepageSectionsConfig; timestamp: number } | null = null;
let memorySettingsCache: { data: SiteSettings; timestamp: number } | null = null;
const memoryPageCache = new Map<string, { data: PaginatedPostsResult; timestamp: number }>();

let inflightPostsPromise: Promise<Post[]> | null = null;
let inflightCategoriesPromise: Promise<Category[]> | null = null;
let inflightTagsPromise: Promise<Tag[]> | null = null;
let inflightAdsPromise: Promise<AdSlotConfig[]> | null = null;
let inflightLinksPromise: Promise<ImportantLink[]> | null = null;
let inflightHomepagePromise: Promise<HomepageSectionsConfig> | null = null;
let inflightSettingsPromise: Promise<SiteSettings> | null = null;
const inflightPagePromises = new Map<string, Promise<PaginatedPostsResult>>();

let permissionWarningLogged = false;
let quotaWarningLogged = false;
let cacheChannel: BroadcastChannel | null = null;

function getCacheChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!cacheChannel) {
    try {
      cacheChannel = new BroadcastChannel(CACHE_CHANNEL_NAME);
      cacheChannel.onmessage = (event) => {
        if (event?.data?.type === 'invalidate') {
          memoryPostsCache = null;
          memoryAdminPostsCache = null;
          memoryCategoriesCache = null;
          memoryTagsCache = null;
          memoryAdsCache = null;
          memoryLinksCache = null;
          memoryHomepageCache = null;
          memorySettingsCache = null;
          memoryPageCache.clear();
        }
      };
    } catch {
      return null;
    }
  }
  return cacheChannel;
}

function readCacheMeta(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CACHE_META_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function markCacheFresh(key: string) {
  if (typeof window === 'undefined') return;
  try {
    const meta = readCacheMeta();
    meta[key] = Date.now();
    window.localStorage.setItem(CACHE_META_KEY, JSON.stringify(meta));
  } catch {}
}

function isLocalCacheFresh(key: string, ttlMs = CACHE_TTL_MS): boolean {
  const ts = readCacheMeta()[key];
  return typeof ts === 'number' && Date.now() - ts < ttlMs;
}

function readLocalJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    markCacheFresh(key);
  } catch {}
}

function isFirestorePermissionError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    code === 'permission-denied' ||
    msg.toLowerCase().includes('missing or insufficient permissions') ||
    msg.toLowerCase().includes('permission-denied')
  );
}

function isFirestoreQuotaError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return code === 'resource-exhausted' || msg.includes('quota exceeded') || msg.includes('resource-exhausted');
}

function logPermissionNoticeOnce() {
  if (permissionWarningLogged) return;
  permissionWarningLogged = true;
  console.warn(
    '[Firestore] Read access denied on mpexam2-c4af5. Deploy firestore.rules in Firebase Console -> Firestore Database -> Rules to enable live reads.'
  );
}

function logQuotaNoticeOnce() {
  if (quotaWarningLogged) return;
  quotaWarningLogged = true;
  console.warn(
    '[Firestore] Quota limit reached on mpexam2-c4af5. Serving cached public data until quota resets.'
  );
}

export function invalidateCache() {
  memoryPostsCache = null;
  memoryAdminPostsCache = null;
  memoryCategoriesCache = null;
  memoryTagsCache = null;
  memoryAdsCache = null;
  memoryLinksCache = null;
  memoryHomepageCache = null;
  memorySettingsCache = null;
  memoryPageCache.clear();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(CACHE_META_KEY);
    } catch {}
    try {
      getCacheChannel()?.postMessage({ type: 'invalidate' });
    } catch {}
  }
}

/**
 * Clears all private admin/staff caches (in-memory drafts/archived posts, media library cache,
 * and legacy mixed localStorage key) so unpublished data never persists after logout.
 */
export function clearPrivateAdminCache() {
  memoryAdminPostsCache = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LEGACY_POSTS_KEY);
      window.localStorage.removeItem(STORAGE_KEYS.MEDIA_LIBRARY);
    } catch {}
  }
}

/**
 * Safely writes ONLY published posts to the public localStorage cache.
 * Never persists draft or archived posts in browser localStorage.
 */
function writePublicPostsCache(posts: Post[]) {
  if (typeof window === 'undefined') return;
  const publishedOnly = posts.filter(p => p && p.status === 'published');
  try {
    window.localStorage.removeItem(LEGACY_POSTS_KEY);
    window.localStorage.setItem(STORAGE_KEYS.PUBLIC_POSTS, JSON.stringify(publishedOnly));
    markCacheFresh(STORAGE_KEYS.PUBLIC_POSTS);
  } catch (e) {
    console.warn('Public posts cache save error:', e);
  }
}

/**
 * Recursively removes `undefined` properties from an object so Firestore setDoc / updateDoc does not throw.
 * Firestore accepts null, boolean, string, number, array, and nested objects, but strictly rejects `undefined`.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === undefined) {
    return null as unknown as T;
  }
  if (data === null || typeof data !== 'object') {
    return data;
  }
  if (Array.isArray(data)) {
    return data
      .filter(item => item !== undefined)
      .map(item => sanitizeForFirestore(item)) as unknown as T;
  }
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      clean[k] = sanitizeForFirestore(v);
    }
  }
  return clean as T;
}

export const INITIAL_TAGS: Tag[] = [
  { id: 'tag_1', name: 'MP Police 2026', slug: 'mp-police-2026', postCount: 5 },
  { id: 'tag_2', name: 'MPPSC Pre', slug: 'mppsc-pre', postCount: 4 },
  { id: 'tag_3', name: 'MPESB Vyapam', slug: 'mpesb-vyapam', postCount: 6 },
  { id: 'tag_4', name: 'Sarkari Result', slug: 'sarkari-result', postCount: 8 },
  { id: 'tag_5', name: 'Admit Card', slug: 'admit-card', postCount: 6 },
  { id: 'tag_6', name: 'Patwari', slug: 'patwari', postCount: 3 },
  { id: 'tag_7', name: 'Samvida Shikshak', slug: 'samvida-shikshak', postCount: 4 }
];

// ==========================================
// 1. POSTS API
// ==========================================

function isMissingIndexError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return code === 'failed-precondition' || msg.includes('requires an index');
}

/**
 * Fetches the shared Vercel Edge CDN-cached public dataset (/api/public-data).
 * Cuts Firestore reads dramatically across visitors because the CDN caches the
 * response for 5 minutes (s-maxage=300, stale-while-revalidate=3600).
 */
async function fetchPublicDataFromCdn(): Promise<{ posts: Post[]; categories: Category[] } | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return null;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), PUBLIC_DATA_TIMEOUT_MS) : null;

  try {
    const res = await fetch('/api/public-data', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller?.signal
    });
    if (!res.ok) {
      return null;
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return null;
    }
    const payload = await res.json();
    if (!payload || !Array.isArray(payload.posts)) {
      return null;
    }
    const posts = (payload.posts as Post[])
      .filter(p => p && p.status === 'published' && typeof p.id === 'string' && p.id.trim().length > 0 && typeof p.slug === 'string' && p.slug.trim().length > 0)
      .sort(comparePostsNewestFirst);
    const categories = Array.isArray(payload.categories) ? (payload.categories as Category[]) : [];
    return { posts, categories };
  } catch {
    return null;
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
  }
}

/**
 * Public-facing post fetch for regular visitors.
 * Checks in-memory + localStorage TTL caches (15m), then the shared CDN endpoint
 * (/api/public-data, s-maxage=300), and falls back to full paginated Firestore
 * cursor queries (no 200-post cap).
 */
export async function getPosts(): Promise<Post[]> {
  getCacheChannel(); // Ensure cross-tab invalidation listener is active

  if (memoryPostsCache && (Date.now() - memoryPostsCache.timestamp < CACHE_TTL_MS)) {
    return memoryPostsCache.data;
  }

  if (isLocalCacheFresh(STORAGE_KEYS.PUBLIC_POSTS)) {
    const stored = readLocalJson<Post[]>(STORAGE_KEYS.PUBLIC_POSTS);
    if (Array.isArray(stored) && stored.length > 0) {
      const published = stored.filter(p => p && p.status === 'published').sort(comparePostsNewestFirst);
      memoryPostsCache = { data: published, timestamp: readCacheMeta()[STORAGE_KEYS.PUBLIC_POSTS] || Date.now() };
      return published;
    }
  }

  if (inflightPostsPromise) return inflightPostsPromise;

  inflightPostsPromise = (async () => {
    try {
      // 1. Shared CDN-cached public endpoint (1 Firestore read cycle per 5m across all visitors)
      const cdnData = await fetchPublicDataFromCdn();
      if (cdnData) {
        memoryPostsCache = { data: cdnData.posts, timestamp: Date.now() };
        writePublicPostsCache(cdnData.posts);
        if (cdnData.categories.length > 0) {
          const sortedCats = [...cdnData.categories].sort((a, b) => (a.order || 0) - (b.order || 0));
          memoryCategoriesCache = { data: sortedCats, timestamp: Date.now() };
          writeLocalJson(STORAGE_KEYS.CATEGORIES, sortedCats);
        }
        return cdnData.posts;
      }

      // 2. Direct Firestore fallback (paginates ALL published posts — no 200-post cap)
      if (isFirebaseConfigured && db) {
        const collected: Post[] = [];
        let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
        let hasMore = true;
        let pagesFetched = 0;

        try {
          while (hasMore && pagesFetched < MAX_PUBLIC_PAGES) {
            const page = await getPublishedPostsPage({ pageSize: PUBLIC_PAGE_SIZE, cursor });
            collected.push(...page.posts);
            cursor = page.lastCursor;
            hasMore = page.hasMore && Boolean(cursor);
            pagesFetched += 1;
          }
        } catch (pageError) {
          if (isMissingIndexError(pageError)) {
            // Single-field status index fallback without artificial 200-post truncation
            const fullPublishedQuery = query(
              collection(db, 'posts'),
              where('status', '==', 'published')
            );
            const snap = await getDocs(fullPublishedQuery);
            collected.push(...snap.docs.map(d => ({ ...d.data(), id: d.id } as Post)));
          } else {
            throw pageError;
          }
        }

        const dedupedMap = new Map<string, Post>();
        for (const p of collected) {
          if (p && p.status === 'published' && p.id) {
            dedupedMap.set(p.id, p);
          }
        }
        const firestorePosts = Array.from(dedupedMap.values()).sort(comparePostsNewestFirst);
        memoryPostsCache = { data: firestorePosts, timestamp: Date.now() };
        writePublicPostsCache(firestorePosts);
        return firestorePosts;
      }

      const stored = readLocalJson<Post[]>(STORAGE_KEYS.PUBLIC_POSTS);
      if (Array.isArray(stored)) {
        return stored.filter((p: Post) => p && p.status === 'published').sort(comparePostsNewestFirst);
      }
      return [];
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        logQuotaNoticeOnce();
      } else if (isFirestorePermissionError(error)) {
        logPermissionNoticeOnce();
      } else {
        console.error('Firestore published posts fetch error:', error);
      }
      const stale = readLocalJson<Post[]>(STORAGE_KEYS.PUBLIC_POSTS);
      if (Array.isArray(stale) && stale.length > 0) {
        return stale.filter(p => p && p.status === 'published').sort(comparePostsNewestFirst);
      }
      if (isFirestoreQuotaError(error) || isFirestorePermissionError(error)) {
        return [];
      }
      throw error;
    } finally {
      inflightPostsPromise = null;
    }
  })();

  return inflightPostsPromise;
}

export interface PaginatedPostsResult {
  posts: Post[];
  lastCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

/**
 * Cursor-based Firestore pagination for scalable public post feeds (uses composite indexes on status + publishedAt).
 * Includes shared in-memory TTL caching (15m), in-flight request deduplication, and stale-cache fallback.
 */
export async function getPublishedPostsPage(options: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  categoryId?: string;
  postType?: Post['postType'];
} = {}): Promise<PaginatedPostsResult> {
  const pageSize = Math.max(1, Math.min(options.pageSize || 20, 100));
  const categoryKey = options.categoryId && options.categoryId !== 'all' ? options.categoryId : 'all';
  const typeKey = options.postType || 'all';
  const cursorKey = options.cursor?.id || 'start';
  const cacheKey = `${categoryKey}|${typeKey}|${pageSize}|${cursorKey}`;

  const cached = memoryPageCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const inflight = inflightPagePromises.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  if (!isFirebaseConfigured || !db) {
    const all = await getPosts();
    const filtered = all.filter(p => {
      if (categoryKey !== 'all' && p.categoryId !== categoryKey && p.category !== categoryKey) return false;
      if (typeKey !== 'all' && p.postType !== typeKey) return false;
      return true;
    });
    return { posts: filtered.slice(0, pageSize), lastCursor: null, hasMore: filtered.length > pageSize };
  }

  const promise = (async (): Promise<PaginatedPostsResult> => {
    try {
      const constraints: any[] = [where('status', '==', 'published')];
      if (categoryKey !== 'all') {
        constraints.push(where('categoryId', '==', categoryKey));
      }
      if (options.postType) {
        constraints.push(where('postType', '==', options.postType));
      }
      constraints.push(orderBy('publishedAt', 'desc'));
      if (options.cursor) {
        constraints.push(startAfter(options.cursor));
      }
      constraints.push(fsLimit(pageSize + 1));

      const snap = await getDocs(query(collection(db, 'posts'), ...constraints));
      const hasMore = snap.docs.length > pageSize;
      const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      const posts = pageDocs.map(d => ({ ...d.data(), id: d.id } as Post));
      const lastCursor = pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null;
      const result: PaginatedPostsResult = { posts, lastCursor, hasMore };

      memoryPageCache.set(cacheKey, { data: result, timestamp: Date.now() });
      return result;
    } catch (error) {
      if (cached) {
        return cached.data;
      }
      if (isFirestoreQuotaError(error) || isFirestorePermissionError(error)) {
        const stale = readLocalJson<Post[]>(STORAGE_KEYS.PUBLIC_POSTS);
        if (Array.isArray(stale) && stale.length > 0 && !options.cursor) {
          const filtered = stale.filter(p => {
            if (!p || p.status !== 'published') return false;
            if (categoryKey !== 'all' && p.categoryId !== categoryKey && p.category !== categoryKey) return false;
            if (typeKey !== 'all' && p.postType !== typeKey) return false;
            return true;
          }).sort(comparePostsNewestFirst);
          return { posts: filtered.slice(0, pageSize), lastCursor: null, hasMore: filtered.length > pageSize };
        }
      }
      throw error;
    } finally {
      inflightPagePromises.delete(cacheKey);
    }
  })();

  inflightPagePromises.set(cacheKey, promise);
  return promise;
}

/**
 * Staff-only post fetch used inside the authenticated admin/editor dashboard.
 * Retrieves all posts unfiltered (draft, published, archived) and caches ONLY in memory
 * (never leaks drafts/archived posts into public localStorage).
 */
export async function getAllPostsForAdmin(): Promise<Post[]> {
  if (memoryAdminPostsCache && (Date.now() - memoryAdminPostsCache.timestamp < CACHE_TTL_MS)) {
    return memoryAdminPostsCache.data;
  }

  if (isFirebaseConfigured && db) {
    if (!auth?.currentUser) {
      return await getPosts();
    }

    const fetchAllFromFirestore = async (): Promise<Post[]> => {
      const snap = await getDocs(collection(db!, 'posts'));
      const firestorePosts = snap.docs.map(d => ({ ...d.data(), id: d.id } as Post));
      firestorePosts.sort(comparePostsNewestFirst);
      memoryAdminPostsCache = { data: firestorePosts, timestamp: Date.now() };
      // Refresh public cache strictly with published posts ONLY
      writePublicPostsCache(firestorePosts);
      return firestorePosts;
    };

    try {
      return await fetchAllFromFirestore();
    } catch (error) {
      if (isFirestorePermissionError(error)) {
        // Retry once after forcing a fresh Auth ID token in case Firestore attached the token late
        try {
          await auth.currentUser.getIdToken(true);
          return await fetchAllFromFirestore();
        } catch (retryError) {
          if (isFirestorePermissionError(retryError)) {
            console.warn(
              'Firestore staff posts list denied by security rules. Falling back to published posts.'
            );
            return await getPosts();
          }
          throw retryError;
        }
      }
      console.error('Firestore admin posts fetch error:', error);
      throw error;
    }
  }

  return await getPosts();
}

export async function getPublishedPosts(): Promise<Post[]> {
  return await getPosts();
}

export type PostLookupResult =
  | { status: 'found'; post: Post }
  | { status: 'not_found' }
  | { status: 'error'; error?: unknown };

async function lookupPostFromCdn(rawSlug: string): Promise<PostLookupResult | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return null;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), PUBLIC_DATA_TIMEOUT_MS) : null;

  try {
    const res = await fetch(`/api/public-data?slug=${encodeURIComponent(rawSlug)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller?.signal
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return null;
    }
    const payload = await res.json();
    if (res.ok && payload?.status === 'found' && payload.post?.status === 'published') {
      return { status: 'found', post: payload.post as Post };
    }
    if (res.status === 404 && payload?.status === 'not_found') {
      return { status: 'not_found' };
    }
    if (res.status >= 500 || payload?.status === 'error') {
      return { status: 'error', error: new Error(payload?.error || `HTTP ${res.status}`) };
    }
    return null;
  } catch {
    return null;
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
  }
}

/**
 * Targeted single-post lookup that strictly distinguishes:
 * - 'found': published post located (from cache, CDN, or Firestore)
 * - 'not_found': post genuinely does not exist (or is not published)
 * - 'error': temporary CDN/Firestore failure (must NOT render a false 404)
 */
export async function lookupPublishedPostBySlug(slug: string): Promise<PostLookupResult> {
  const trimmed = String(slug || '').trim();
  const normalizedSlug = trimmed.toLowerCase();
  if (!normalizedSlug || !SAFE_LOOKUP_SLUG_RE.test(trimmed)) {
    return { status: 'not_found' };
  }

  // 1. Check in-memory cache first (0 reads)
  const cachedList = memoryAdminPostsCache?.data || memoryPostsCache?.data;
  if (cachedList) {
    const hit = cachedList.find(
      p => p && (p.slug.toLowerCase().trim() === normalizedSlug || p.id === trimmed)
    );
    if (hit) return { status: 'found', post: hit };
  }

  // 2. Check shared localStorage public cache (0 reads)
  const stored = readLocalJson<Post[]>(STORAGE_KEYS.PUBLIC_POSTS);
  if (Array.isArray(stored) && stored.length > 0) {
    const hit = stored.find(
      p => p && p.status === 'published' && (p.slug.toLowerCase().trim() === normalizedSlug || p.id === trimmed)
    );
    if (hit) return { status: 'found', post: hit };
  }

  // 3. Check shared CDN-cached endpoint (/api/public-data?slug=...)
  let cdnLookupFailed = false;
  const cdnResult = await lookupPostFromCdn(trimmed);
  if (cdnResult?.status === 'found' || cdnResult?.status === 'not_found') {
    return cdnResult;
  }
  if (cdnResult?.status === 'error') {
    cdnLookupFailed = true;
  }

  // 4. Targeted single-document Firestore fallback (slug query + doc ID fallback)
  if (isFirebaseConfigured && db) {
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
        const post = { ...docSnap.data(), id: docSnap.id } as Post;
        if (post.status === 'published') {
          return { status: 'found', post };
        }
      }

      const idCandidates = trimmed === normalizedSlug ? [trimmed] : [trimmed, normalizedSlug];
      for (const candidateId of idCandidates) {
        if (!SAFE_LOOKUP_ID_RE.test(candidateId)) continue;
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
      if (isFirestoreQuotaError(error)) logQuotaNoticeOnce();
      else if (isFirestorePermissionError(error)) logPermissionNoticeOnce();
      return { status: 'error', error };
    }
  }

  if (cdnLookupFailed) {
    return { status: 'error', error: cdnResult?.status === 'error' ? cdnResult.error : undefined };
  }

  return { status: 'not_found' };
}

export async function getPostBySlug(slug: string): Promise<Post | null> {
  const result = await lookupPublishedPostBySlug(slug);
  return result.status === 'found' ? result.post : null;
}

const ALLOWED_POST_TYPES = new Set([
  'job',
  'admit_card',
  'result',
  'answer_key',
  'syllabus',
  'scheme',
  'previous_paper',
  'admission'
]);

const ALLOWED_POST_STATUSES = new Set(['published', 'draft', 'archived']);

function clampStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.length > maxLen ? value.slice(0, maxLen) : value;
}

function clampOptStr(value: unknown, maxLen: number): string | undefined {
  if (value === undefined || value === null) return undefined;
  const str = String(value);
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

/**
 * Guarantees outgoing `posts/{postId}` writes strictly adhere to the allowed keys,
 * types, enum values, document ID regex, and maxLength bounds enforced by `firestore.rules`.
 */
export function normalizePostPayloadForFirestore(post: Post): Post {
  const now = new Date().toISOString();

  // Guarantee valid Firestore document ID matching `^[a-zA-Z0-9_\-]+$` (1..128 chars)
  const rawId = String(post.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const safeId = rawId && !rawId.startsWith('temp_') ? rawId : `post_${Date.now()}`;

  const safeTitle = clampStr(String(post.title || '').trim(), 500) || 'Untitled Vacancy';

  // Generate clean non-empty URL slug
  let cleanSlug = String(post.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 250);
  if (!cleanSlug) {
    const fromTitle = safeTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 180);
    cleanSlug = `${fromTitle || 'post'}-${Date.now().toString().slice(-4)}`.slice(0, 250);
  }

  const safeCategoryId = clampStr(String(post.categoryId || '').trim(), 128) || 'mppsc';
  const safePostType = (ALLOWED_POST_TYPES.has(post.postType) ? post.postType : 'job') as Post['postType'];
  const safeStatus = (ALLOWED_POST_STATUSES.has(post.status) ? post.status : 'draft') as Post['status'];

  const safeTags = Array.isArray(post.tags)
    ? post.tags
        .map(t => (typeof t === 'string' ? t.trim() : ''))
        .filter(Boolean)
        .slice(0, 50)
    : [];

  const safeFaqs = Array.isArray(post.faqs)
    ? post.faqs
        .filter((f): f is { question: string; answer: string } => Boolean(f && typeof f === 'object'))
        .map(f => ({
          question: clampStr(String(f.question || ''), 500),
          answer: clampStr(String(f.answer || ''), 2000)
        }))
        .slice(0, 50)
    : [];

  let publishedAtVal: string | undefined;
  if (safeStatus === 'published') {
    publishedAtVal = clampOptStr(post.publishedAt || now, 64);
  } else if (post.publishedAt) {
    publishedAtVal = clampOptStr(post.publishedAt, 64);
  }

  const normalized: Post = {
    id: safeId,
    title: safeTitle,
    titleHindi: clampOptStr(post.titleHindi, 500),
    slug: cleanSlug,
    excerpt: clampStr(post.excerpt || '', 3000),
    content: clampStr(post.content || '', 250000),
    category: clampOptStr(post.category || post.categoryName || 'General', 150),
    categoryId: safeCategoryId,
    categoryName: clampOptStr(post.categoryName, 150),
    tags: safeTags,
    featuredImage: clampOptStr(post.featuredImage, 2048),
    notificationPdf: clampOptStr(post.notificationPdf, 2048),
    notificationLink: clampOptStr(post.notificationLink, 2048),
    organization: clampStr(post.organization || '', 400),
    postType: safePostType,
    applicationStartDate: clampStr(post.applicationStartDate || '', 300),
    applicationLastDate: clampStr(post.applicationLastDate || '', 300),
    examDate: clampStr(post.examDate || '', 300),
    vacancy: clampStr(post.vacancy || '', 1000),
    qualification: clampStr(post.qualification || '', 3000),
    ageLimit: clampStr(post.ageLimit || '', 1000),
    ageRelaxation: clampOptStr(post.ageRelaxation, 3000),
    applicationFee: clampStr(post.applicationFee || '', 3000),
    salary: clampStr(post.salary || '', 1000),
    employmentType: clampOptStr(post.employmentType, 200),
    location: clampOptStr(post.location, 300),
    selectionProcess: clampStr(post.selectionProcess || '', 5000),
    examPattern: clampStr(post.examPattern || '', 10000),
    syllabus: clampStr(post.syllabus || '', 10000),
    documentsRequired: clampStr(post.documentsRequired || '', 5000),
    howToApply: clampStr(post.howToApply || '', 10000),
    applyLink: clampStr(post.applyLink || '', 2048),
    officialWebsite: clampStr(post.officialWebsite || '', 2048),
    officialSourceUrl: clampOptStr(post.officialSourceUrl, 2048),
    verifiedAt: clampOptStr(post.verifiedAt, 64),
    verifiedBy: clampOptStr(post.verifiedBy, 150),
    admitCardLink: clampOptStr(post.admitCardLink, 2048),
    resultLink: clampOptStr(post.resultLink, 2048),
    answerKeyLink: clampOptStr(post.answerKeyLink, 2048),
    seoTitle: clampOptStr(post.seoTitle, 400),
    seoDescription: clampOptStr(post.seoDescription, 1000),
    metaDescription: clampOptStr(post.metaDescription, 1000),
    focusKeyword: clampOptStr(post.focusKeyword, 300),
    secondaryKeywords: clampOptStr(post.secondaryKeywords, 1500),
    canonicalUrl: clampOptStr(post.canonicalUrl, 1000),
    status: safeStatus,
    featured: Boolean(post.featured),
    viewCount: Number.isFinite(Number(post.viewCount)) ? Number(post.viewCount) : 0,
    createdAt: clampStr(post.createdAt || now, 64),
    updatedAt: clampStr(now, 64),
    faqs: safeFaqs
  };

  if (publishedAtVal) {
    normalized.publishedAt = publishedAtVal;
  }

  return sanitizeForFirestore(normalized);
}

export interface PostValidationResult {
  valid: boolean;
  fieldErrors: Record<string, string>;
  summary: string;
}

const SAFE_HTTP_URL_RE = /^https?:\/\/.+/i;
const SAFE_ASSET_URL_RE = /^(\/|https?:\/\/).+/i;
const SAFE_SLUG_RE = /^[a-zA-Z0-9_-]+$/;

/**
 * Exact field-level validation matching `firestore.rules` (isValidPost + editor lifecycle constraints)
 * plus duplicate slug prevention so the Admin UI shows precise, actionable errors before writing.
 */
export function validatePostForFirestore(
  post: Partial<Post>,
  existingPosts: Post[] = [],
  options: { actorRole?: StaffRole | 'user'; previousPost?: Post | null } = {}
): PostValidationResult {
  const fieldErrors: Record<string, string> = {};

  const title = (post.title || '').trim();
  if (!title) {
    fieldErrors.title = 'शीर्षक (Title) आवश्यक है।';
  } else if (title.length > 1000) {
    fieldErrors.title = 'शीर्षक 1000 अक्षरों से कम होना चाहिए।';
  }

  const slug = (post.slug || '').trim().toLowerCase();
  if (!slug) {
    fieldErrors.slug = 'URL स्लग (Slug) आवश्यक है।';
  } else if (slug.length > 300) {
    fieldErrors.slug = 'URL स्लग 300 अक्षरों से कम होना चाहिए।';
  } else if (!SAFE_SLUG_RE.test(slug)) {
    fieldErrors.slug = 'स्लग में केवल अंग्रेज़ी अक्षर (a-z), अंक (0-9), हाइफ़न (-) या अंडरस्कोर (_) अनुमत हैं।';
  } else {
    const duplicate = existingPosts.find(
      p => p.slug?.toLowerCase().trim() === slug && p.id !== post.id
    );
    if (duplicate) {
      fieldErrors.slug = `यह स्लग ("${slug}") पहले से किसी अन्य पोस्ट में उपयोग हो चुका है। कृपया अलग स्लग चुनें।`;
    }
  }

  const categoryId = (post.categoryId || '').trim();
  if (!categoryId) {
    fieldErrors.categoryId = 'श्रेणी (Category) चुनना आवश्यक है।';
  }

  if (!post.postType || !ALLOWED_POST_TYPES.has(post.postType)) {
    fieldErrors.postType = 'अमान्य पोस्ट प्रकार (Post Type)।';
  }

  if (!post.status || !ALLOWED_POST_STATUSES.has(post.status)) {
    fieldErrors.status = 'अमान्य स्थिति (Status)। केवल published, draft या archived अनुमत हैं।';
  }

  // Enforce Editor (Muse AI) lifecycle rules before hitting Firestore
  if (options.actorRole === 'editor') {
    if (post.status === 'archived') {
      fieldErrors.status = 'Content Editor रोल को पोस्ट आर्काइव (Archive) करने की अनुमति नहीं है।';
    } else if (options.previousPost?.status === 'published' && post.status !== 'published') {
      fieldErrors.status = 'Content Editor रोल को पहले से प्रकाशित (Published) पोस्ट को अनपब्लिश (Draft) करने की अनुमति नहीं है।';
    } else if (options.previousPost?.status === 'archived') {
      fieldErrors.status = 'Content Editor रोल को आर्काइव की गई पोस्ट संपादित करने की अनुमति नहीं है।';
    }
  }

  const httpUrlFields: Array<[keyof Post, string]> = [
    ['applyLink', 'Apply Online लिंक'],
    ['officialWebsite', 'आधिकारिक वेबसाइट URL'],
    ['officialSourceUrl', 'सत्यापित आधिकारिक स्रोत URL'],
    ['notificationPdf', 'नोटिफिकेशन PDF URL'],
    ['notificationLink', 'नोटिफिकेशन लिंक URL'],
    ['admitCardLink', 'एडमिट कार्ड लिंक URL'],
    ['resultLink', 'रिजल्ट लिंक URL'],
    ['answerKeyLink', 'उत्तर कुंजी लिंक URL'],
    ['canonicalUrl', 'Canonical URL']
  ];

  for (const [key, label] of httpUrlFields) {
    const rawVal = post[key];
    if (typeof rawVal === 'string' && rawVal.trim() !== '') {
      const trimmed = rawVal.trim();
      if (!SAFE_HTTP_URL_RE.test(trimmed)) {
        fieldErrors[key] = `${label} मान्य https:// या http:// URL होना चाहिए (javascript:/data: अवरुद्ध हैं)।`;
      } else if (trimmed.length > 4096) {
        fieldErrors[key] = `${label} की लंबाई अधिकतम सीमा से अधिक है।`;
      }
    }
  }

  if (typeof post.featuredImage === 'string' && post.featuredImage.trim() !== '') {
    const imgVal = post.featuredImage.trim();
    if (!SAFE_ASSET_URL_RE.test(imgVal)) {
      fieldErrors.featuredImage = 'Featured Image मान्य https:// या / पथ होना चाहिए।';
    }
  }

  if (typeof post.content === 'string' && post.content.length > 500000) {
    fieldErrors.content = 'विस्तृत सामग्री 500,000 अक्षरों से कम होनी चाहिए।';
  }

  const errorList = Object.values(fieldErrors);
  return {
    valid: errorList.length === 0,
    fieldErrors,
    summary: errorList.join(' ')
  };
}

export async function savePost(
  post: Post,
  options: { actorRole?: StaffRole | 'user' } = {}
): Promise<Post> {
  const posts = await getAllPostsForAdmin();
  const previousPost = posts.find(p => p.id === post.id) || null;
  const updatedPost = normalizePostPayloadForFirestore(post);

  const validation = validatePostForFirestore(updatedPost, posts, {
    actorRole: options.actorRole,
    previousPost
  });
  if (!validation.valid) {
    throw new Error(validation.summary || 'पोस्ट डेटा सत्यापन विफल रहा।');
  }

  // Always write to Firestore FIRST; never mutate local cache or report success if Firestore fails
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'posts', updatedPost.id), updatedPost);
    } catch (error) {
      if (isFirestorePermissionError(error) && auth?.currentUser) {
        try {
          await auth.currentUser.getIdToken(true);
          await setDoc(doc(db, 'posts', updatedPost.id), updatedPost);
        } catch (retryError) {
          handleFirestoreError(retryError, OperationType.WRITE, `posts/${updatedPost.id}`);
        }
      } else {
        handleFirestoreError(error, OperationType.WRITE, `posts/${updatedPost.id}`);
      }
    }
  }

  const index = posts.findIndex(p => p.id === updatedPost.id);
  const nextPosts = [...posts];
  if (index >= 0) {
    nextPosts[index] = updatedPost;
  } else {
    nextPosts.unshift(updatedPost);
  }

  // Update in-memory admin cache & strictly published-only public localStorage cache
  memoryAdminPostsCache = { data: nextPosts, timestamp: Date.now() };
  const publishedOnly = nextPosts.filter(p => p.status === 'published');
  memoryPostsCache = { data: publishedOnly, timestamp: Date.now() };
  writePublicPostsCache(publishedOnly);

  return updatedPost;
}

export async function deletePost(postId: string): Promise<void> {
  // Always delete from Firestore FIRST; never silently remove locally on DB failure
  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (error) {
      if (isFirestorePermissionError(error) && auth?.currentUser) {
        try {
          await auth.currentUser.getIdToken(true);
          await deleteDoc(doc(db, 'posts', postId));
        } catch (retryError) {
          handleFirestoreError(retryError, OperationType.DELETE, `posts/${postId}`);
        }
      } else {
        handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
      }
    }
  }

  const posts = await getAllPostsForAdmin();
  const filtered = posts.filter(p => p.id !== postId);
  memoryAdminPostsCache = { data: filtered, timestamp: Date.now() };
  const publishedOnly = filtered.filter(p => p.status === 'published');
  memoryPostsCache = { data: publishedOnly, timestamp: Date.now() };
  writePublicPostsCache(publishedOnly);
}

export async function togglePublishPost(
  postId: string,
  publish: boolean,
  options: { actorRole?: StaffRole | 'user' } = {}
): Promise<Post | null> {
  const posts = await getAllPostsForAdmin();
  const post = posts.find(p => p.id === postId);
  if (!post) return null;

  const now = new Date().toISOString();
  const nextPost: Post = {
    ...post,
    status: publish ? 'published' : 'draft',
    updatedAt: now,
    publishedAt: publish && !post.publishedAt ? now : post.publishedAt
  };

  return await savePost(nextPost, options);
}

// Scalable session-throttled local view counter (GA4 G-FE9JTF1RKL tracks real page views;
// Firestore posts remain strictly staff-writable with zero public writes)
export async function incrementPostViews(postId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const sessionKey = `viewed_${postId}`;
  if (sessionStorage.getItem(sessionKey)) {
    return; // Already counted this session
  }
  sessionStorage.setItem(sessionKey, '1');

  // Update public local session cache only
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.PUBLIC_POSTS);
    if (stored) {
      const posts: Post[] = JSON.parse(stored);
      const post = posts.find(p => p.id === postId || p.slug === postId);
      if (post) {
        post.viewCount = (post.viewCount || 0) + 1;
        writePublicPostsCache(posts);
      }
    }
  } catch (e) {
    console.warn('Local view counter error:', e);
  }
}

// ==========================================
// 2. CATEGORIES API
// ==========================================

let categoryInitPromise: Promise<Category[]> | null = null;

export async function getCategories(): Promise<Category[]> {
  if (memoryCategoriesCache && (Date.now() - memoryCategoriesCache.timestamp < CACHE_TTL_MS)) {
    return memoryCategoriesCache.data;
  }

  if (isLocalCacheFresh(STORAGE_KEYS.CATEGORIES)) {
    const stored = readLocalJson<Category[]>(STORAGE_KEYS.CATEGORIES);
    if (Array.isArray(stored) && stored.length > 0) {
      memoryCategoriesCache = { data: stored, timestamp: readCacheMeta()[STORAGE_KEYS.CATEGORIES] || Date.now() };
      return stored;
    }
  }

  if (inflightCategoriesPromise) return inflightCategoriesPromise;

  if (isFirebaseConfigured && db) {
    inflightCategoriesPromise = (async () => {
      try {
        const snap = await getDocs(collection(db, 'categories'));
        let firestoreCats = snap.docs.map(d => ({ ...d.data(), id: d.id } as Category));

        if (firestoreCats.length === 0) {
          if (auth?.currentUser) {
            if (!categoryInitPromise) {
              categoryInitPromise = (async () => {
                const initialized: Category[] = [];
                const existingIds = new Set(firestoreCats.map(c => c.id));
                for (const cat of INITIAL_CATEGORIES) {
                  if (existingIds.has(cat.id)) continue;
                  const catRef = doc(db, 'categories', cat.id);
                  try {
                    await setDoc(catRef, cat);
                    initialized.push(cat);
                  } catch (writeErr) {
                    console.warn(`Could not persist default category ${cat.id} to Firestore:`, writeErr);
                  }
                }
                return initialized.length > 0 ? initialized : [...INITIAL_CATEGORIES];
              })();
            }

            const created = await categoryInitPromise;
            categoryInitPromise = null;
            firestoreCats = created;
          } else {
            firestoreCats = [...INITIAL_CATEGORIES];
          }
        }

        firestoreCats.sort((a, b) => (a.order || 0) - (b.order || 0));
        memoryCategoriesCache = { data: firestoreCats, timestamp: Date.now() };
        writeLocalJson(STORAGE_KEYS.CATEGORIES, firestoreCats);
        return firestoreCats;
      } catch (error) {
        if (isFirestoreQuotaError(error)) {
          logQuotaNoticeOnce();
        } else if (isFirestorePermissionError(error)) {
          logPermissionNoticeOnce();
        } else {
          console.error('Categories Firestore read notice:', error);
        }
        const stale = readLocalJson<Category[]>(STORAGE_KEYS.CATEGORIES);
        if (Array.isArray(stale) && stale.length > 0) return stale;
        if (isFirestoreQuotaError(error) || isFirestorePermissionError(error)) {
          return INITIAL_CATEGORIES;
        }
        throw error;
      } finally {
        inflightCategoriesPromise = null;
      }
    })();
    return inflightCategoriesPromise;
  }

  const stored = readLocalJson<Category[]>(STORAGE_KEYS.CATEGORIES);
  if (Array.isArray(stored) && stored.length > 0) return stored;
  return INITIAL_CATEGORIES;
}

export async function saveCategory(category: Category): Promise<Category> {
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'categories', category.id), sanitizeForFirestore(category));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `categories/${category.id}`);
    }
  }
  const categories = await getCategories();
  const next = [...categories];
  const idx = next.findIndex(c => c.id === category.id);
  if (idx >= 0) {
    next[idx] = category;
  } else {
    next.push(category);
  }
  try {
    localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(next));
  } catch {}
  invalidateCache();
  return category;
}

export async function deleteCategory(categoryId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, 'categories', categoryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
    }
  }
  const categories = await getCategories();
  const filtered = categories.filter(c => c.id !== categoryId);
  try {
    localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(filtered));
  } catch {}
  invalidateCache();
}

// ==========================================
// 3. TAGS API
// ==========================================

export async function getTags(): Promise<Tag[]> {
  if (memoryTagsCache && (Date.now() - memoryTagsCache.timestamp < CACHE_TTL_MS)) {
    return memoryTagsCache.data;
  }
  if (isLocalCacheFresh(STORAGE_KEYS.TAGS)) {
    const stored = readLocalJson<Tag[]>(STORAGE_KEYS.TAGS);
    if (Array.isArray(stored)) {
      memoryTagsCache = { data: stored, timestamp: readCacheMeta()[STORAGE_KEYS.TAGS] || Date.now() };
      return stored;
    }
  }
  if (inflightTagsPromise) return inflightTagsPromise;

  if (isFirebaseConfigured && db) {
    inflightTagsPromise = (async () => {
      try {
        const snap = await getDocs(collection(db, 'tags'));
        const firestoreTags = snap.docs.map(d => ({ ...d.data(), id: d.id } as Tag));
        memoryTagsCache = { data: firestoreTags, timestamp: Date.now() };
        writeLocalJson(STORAGE_KEYS.TAGS, firestoreTags);
        return firestoreTags;
      } catch (error) {
        if (isFirestoreQuotaError(error)) logQuotaNoticeOnce();
        else if (isFirestorePermissionError(error)) logPermissionNoticeOnce();
        else console.error('Tags Firestore read error:', error);
        const stale = readLocalJson<Tag[]>(STORAGE_KEYS.TAGS);
        if (Array.isArray(stale)) return stale;
        if (isFirestoreQuotaError(error) || isFirestorePermissionError(error)) return [];
        throw error;
      } finally {
        inflightTagsPromise = null;
      }
    })();
    return inflightTagsPromise;
  }

  const stored = readLocalJson<Tag[]>(STORAGE_KEYS.TAGS);
  return Array.isArray(stored) ? stored : [];
}

export async function saveTag(tag: Tag): Promise<Tag> {
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'tags', tag.id), sanitizeForFirestore(tag));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tags/${tag.id}`);
    }
  }
  const tags = await getTags();
  const next = [...tags];
  const idx = next.findIndex(t => t.id === tag.id);
  if (idx >= 0) {
    next[idx] = tag;
  } else {
    next.push(tag);
  }
  writeLocalJson(STORAGE_KEYS.TAGS, next);
  invalidateCache();
  return tag;
}

export async function deleteTag(tagId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, 'tags', tagId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `tags/${tagId}`);
    }
  }
  const tags = await getTags();
  const filtered = tags.filter(t => t.id !== tagId);
  writeLocalJson(STORAGE_KEYS.TAGS, filtered);
  invalidateCache();
}

// ==========================================
// 4. ADVERTISEMENTS API
// ==========================================

export async function getAdSlots(): Promise<AdSlotConfig[]> {
  if (memoryAdsCache && (Date.now() - memoryAdsCache.timestamp < CACHE_TTL_MS)) {
    return memoryAdsCache.data;
  }
  if (isLocalCacheFresh(STORAGE_KEYS.ADS)) {
    const stored = readLocalJson<AdSlotConfig[]>(STORAGE_KEYS.ADS);
    if (Array.isArray(stored)) {
      memoryAdsCache = { data: stored, timestamp: readCacheMeta()[STORAGE_KEYS.ADS] || Date.now() };
      return stored;
    }
  }
  if (inflightAdsPromise) return inflightAdsPromise;

  if (isFirebaseConfigured && db) {
    inflightAdsPromise = (async () => {
      try {
        const snap = await getDocs(collection(db, 'ads'));
        const firestoreAds = snap.docs.map(d => ({ ...d.data(), id: d.id } as AdSlotConfig));
        memoryAdsCache = { data: firestoreAds, timestamp: Date.now() };
        writeLocalJson(STORAGE_KEYS.ADS, firestoreAds);
        return firestoreAds;
      } catch (error) {
        if (isFirestoreQuotaError(error)) logQuotaNoticeOnce();
        else if (isFirestorePermissionError(error)) logPermissionNoticeOnce();
        else console.error('Ad slots Firestore read error:', error);
        const stale = readLocalJson<AdSlotConfig[]>(STORAGE_KEYS.ADS);
        if (Array.isArray(stale)) return stale;
        if (isFirestoreQuotaError(error) || isFirestorePermissionError(error)) return [];
        throw error;
      } finally {
        inflightAdsPromise = null;
      }
    })();
    return inflightAdsPromise;
  }
  const stored = readLocalJson<AdSlotConfig[]>(STORAGE_KEYS.ADS);
  return Array.isArray(stored) ? stored : [];
}

export async function saveAdSlot(slot: AdSlotConfig): Promise<AdSlotConfig> {
  const slotKey = slot.slotKey || slot.slot || slot.id;
  const normalizedSlot = { ...slot, id: slot.id || slotKey, slotKey };

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'ads', normalizedSlot.id), sanitizeForFirestore(normalizedSlot));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `ads/${normalizedSlot.id}`);
    }
  }

  const ads = await getAdSlots();
  const next = [...ads];
  const idx = next.findIndex(a => (a.slotKey === slotKey || a.id === normalizedSlot.id));
  if (idx >= 0) {
    next[idx] = normalizedSlot;
  } else {
    next.push(normalizedSlot);
  }
  writeLocalJson(STORAGE_KEYS.ADS, next);
  invalidateCache();
  return normalizedSlot;
}

export async function updateAdSlot(slot: AdSlotConfig): Promise<void> {
  await saveAdSlot(slot);
}

export async function deleteAdSlot(adId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, 'ads', adId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `ads/${adId}`);
    }
  }
  const ads = await getAdSlots();
  const filtered = ads.filter(a => a.id !== adId && a.slotKey !== adId);
  writeLocalJson(STORAGE_KEYS.ADS, filtered);
  invalidateCache();
}

// ==========================================
// 5. IMPORTANT LINKS API
// ==========================================

export async function getImportantLinks(): Promise<ImportantLink[]> {
  if (memoryLinksCache && (Date.now() - memoryLinksCache.timestamp < CACHE_TTL_MS)) {
    return memoryLinksCache.data;
  }
  if (isLocalCacheFresh(STORAGE_KEYS.LINKS)) {
    const stored = readLocalJson<ImportantLink[]>(STORAGE_KEYS.LINKS);
    if (Array.isArray(stored) && stored.length > 0) {
      memoryLinksCache = { data: stored, timestamp: readCacheMeta()[STORAGE_KEYS.LINKS] || Date.now() };
      return stored;
    }
  }
  if (inflightLinksPromise) return inflightLinksPromise;

  if (isFirebaseConfigured && db) {
    inflightLinksPromise = (async () => {
      try {
        const snap = await getDocs(collection(db, 'links'));
        const firestoreLinks = snap.docs.map(d => ({ ...d.data(), id: d.id } as ImportantLink));
        memoryLinksCache = { data: firestoreLinks, timestamp: Date.now() };
        writeLocalJson(STORAGE_KEYS.LINKS, firestoreLinks);
        return firestoreLinks;
      } catch (error) {
        if (isFirestoreQuotaError(error)) logQuotaNoticeOnce();
        else if (isFirestorePermissionError(error)) logPermissionNoticeOnce();
        else console.error('Important links Firestore read error:', error);
        const stale = readLocalJson<ImportantLink[]>(STORAGE_KEYS.LINKS);
        if (Array.isArray(stale) && stale.length > 0) return stale;
        if (isFirestoreQuotaError(error) || isFirestorePermissionError(error)) return INITIAL_IMPORTANT_LINKS;
        throw error;
      } finally {
        inflightLinksPromise = null;
      }
    })();
    return inflightLinksPromise;
  }
  const stored = readLocalJson<ImportantLink[]>(STORAGE_KEYS.LINKS);
  return Array.isArray(stored) && stored.length > 0 ? stored : INITIAL_IMPORTANT_LINKS;
}

export async function saveImportantLink(link: ImportantLink): Promise<ImportantLink> {
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'links', link.id), sanitizeForFirestore(link));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `links/${link.id}`);
    }
  }
  const links = await getImportantLinks();
  const next = [...links];
  const idx = next.findIndex(l => l.id === link.id);
  if (idx >= 0) {
    next[idx] = link;
  } else {
    next.push(link);
  }
  writeLocalJson(STORAGE_KEYS.LINKS, next);
  invalidateCache();
  return link;
}

export async function deleteImportantLink(linkId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, 'links', linkId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `links/${linkId}`);
    }
  }
  const links = await getImportantLinks();
  const filtered = links.filter(l => l.id !== linkId);
  writeLocalJson(STORAGE_KEYS.LINKS, filtered);
  invalidateCache();
}

// ==========================================
// 6. HOMEPAGE SECTIONS API
// ==========================================

export async function getHomepageSections(): Promise<HomepageSectionsConfig> {
  if (memoryHomepageCache && (Date.now() - memoryHomepageCache.timestamp < CACHE_TTL_MS)) {
    return memoryHomepageCache.data;
  }
  if (isLocalCacheFresh(STORAGE_KEYS.HOMEPAGE)) {
    const stored = readLocalJson<HomepageSectionsConfig>(STORAGE_KEYS.HOMEPAGE);
    if (stored) {
      memoryHomepageCache = { data: stored, timestamp: readCacheMeta()[STORAGE_KEYS.HOMEPAGE] || Date.now() };
      return stored;
    }
  }
  if (inflightHomepagePromise) return inflightHomepagePromise;

  if (isFirebaseConfigured && db) {
    inflightHomepagePromise = (async () => {
      try {
        const snap = await getDoc(doc(db, 'homepageSections', 'config'));
        if (snap.exists()) {
          const data = snap.data() as HomepageSectionsConfig;
          memoryHomepageCache = { data, timestamp: Date.now() };
          writeLocalJson(STORAGE_KEYS.HOMEPAGE, data);
          return data;
        }
        const stored = readLocalJson<HomepageSectionsConfig>(STORAGE_KEYS.HOMEPAGE);
        return stored || INITIAL_HOMEPAGE_SECTIONS;
      } catch (error) {
        if (isFirestoreQuotaError(error)) logQuotaNoticeOnce();
        else if (isFirestorePermissionError(error)) logPermissionNoticeOnce();
        else console.error('Homepage sections Firestore read error:', error);
        const stale = readLocalJson<HomepageSectionsConfig>(STORAGE_KEYS.HOMEPAGE);
        if (stale) return stale;
        if (isFirestoreQuotaError(error) || isFirestorePermissionError(error)) return INITIAL_HOMEPAGE_SECTIONS;
        throw error;
      } finally {
        inflightHomepagePromise = null;
      }
    })();
    return inflightHomepagePromise;
  }

  return readLocalJson<HomepageSectionsConfig>(STORAGE_KEYS.HOMEPAGE) || INITIAL_HOMEPAGE_SECTIONS;
}

export async function updateHomepageSections(config: HomepageSectionsConfig): Promise<HomepageSectionsConfig> {
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'homepageSections', 'config'), sanitizeForFirestore(config));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'homepageSections/config');
    }
  }
  writeLocalJson(STORAGE_KEYS.HOMEPAGE, config);
  invalidateCache();
  return config;
}

export const saveHomepageSections = updateHomepageSections;

// ==========================================
// 7. SITE SETTINGS API
// ==========================================

const LEGACY_WHATSAPP_CHANNEL_RE = /^https?:\/\/(www\.)?whatsapp\.com\/channel\/mpexamupdate\/?$/i;

function normalizeSiteSettings(raw: SiteSettings): SiteSettings {
  let normalized: SiteSettings = raw;

  const annLink = (normalized.announcement?.link || normalized.tickerLink || '').trim().toLowerCase();
  const annText = (normalized.announcement?.text || normalized.tickerText || '').trim();
  const isLegacyBrokenAnnouncement =
    annLink.includes('nhm-mp-staff-nurse-recruitment-2026') ||
    annText.includes('NHM MP स्टाफ नर्स');

  if (isLegacyBrokenAnnouncement) {
    normalized = {
      ...normalized,
      tickerText: INITIAL_SITE_SETTINGS.announcement.text,
      tickerLink: INITIAL_SITE_SETTINGS.announcement.link,
      announcement: INITIAL_SITE_SETTINGS.announcement
    };
  }

  const rawWhatsappLink = (normalized.whatsappLink || '').trim();
  const rawSocialWhatsapp = (normalized.socialLinks?.whatsapp || '').trim();
  const hasLegacyWhatsappLink = LEGACY_WHATSAPP_CHANNEL_RE.test(rawWhatsappLink);
  const hasLegacySocialWhatsapp = LEGACY_WHATSAPP_CHANNEL_RE.test(rawSocialWhatsapp);

  if (hasLegacyWhatsappLink || hasLegacySocialWhatsapp) {
    const updatedChannelUrl = INITIAL_SITE_SETTINGS.whatsappLink;
    normalized = {
      ...normalized,
      whatsappLink: hasLegacyWhatsappLink ? updatedChannelUrl : normalized.whatsappLink,
      socialLinks: {
        ...(normalized.socialLinks || {}),
        whatsapp: hasLegacySocialWhatsapp ? updatedChannelUrl : normalized.socialLinks?.whatsapp
      }
    };
  }

  if ((normalized.googleAnalyticsId || '').trim().toUpperCase() === 'G-P5KNLHEMJS') {
    normalized = {
      ...normalized,
      googleAnalyticsId: INITIAL_SITE_SETTINGS.googleAnalyticsId
    };
  }

  return normalized;
}

export interface CachedInitialSnapshot {
  posts: Post[];
  categories: Category[];
  tags: Tag[];
  adSlots: AdSlotConfig[];
  importantLinks: ImportantLink[];
  settings: SiteSettings;
  homepageSections: HomepageSectionsConfig;
}

/**
 * Synchronously hydrates initial UI state from memory/localStorage cache so returning
 * visitors and page reloads render immediately without a skeleton flash while live
 * Firestore data refreshes seamlessly in the background.
 */
export function getCachedInitialSnapshot(): CachedInitialSnapshot {
  const safeParse = <T,>(key: string): T | null => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  };

  let cachedPosts: Post[] = [];
  if (memoryPostsCache?.data && memoryPostsCache.data.length > 0) {
    cachedPosts = [...memoryPostsCache.data]
      .filter(p => p && p.status === 'published')
      .sort(comparePostsNewestFirst);
  } else {
    const storedPosts = safeParse<Post[]>(STORAGE_KEYS.PUBLIC_POSTS);
    if (Array.isArray(storedPosts) && storedPosts.length > 0) {
      cachedPosts = storedPosts
        .filter(p => p && p.status === 'published')
        .sort(comparePostsNewestFirst);
    }
  }

  let cachedCategories: Category[] = [...INITIAL_CATEGORIES];
  if (memoryCategoriesCache?.data && memoryCategoriesCache.data.length > 0) {
    cachedCategories = [...memoryCategoriesCache.data].sort((a, b) => (a.order || 0) - (b.order || 0));
  } else {
    const storedCats = safeParse<Category[]>(STORAGE_KEYS.CATEGORIES);
    if (Array.isArray(storedCats) && storedCats.length > 0) {
      cachedCategories = [...storedCats].sort((a, b) => (a.order || 0) - (b.order || 0));
    }
  }

  const storedTags = safeParse<Tag[]>(STORAGE_KEYS.TAGS);
  const storedAds = safeParse<AdSlotConfig[]>(STORAGE_KEYS.ADS);
  const storedLinks = safeParse<ImportantLink[]>(STORAGE_KEYS.LINKS);
  const storedSettings = safeParse<SiteSettings>(STORAGE_KEYS.SETTINGS);
  const storedHomepage = safeParse<HomepageSectionsConfig>(STORAGE_KEYS.HOMEPAGE);

  return {
    posts: cachedPosts,
    categories: cachedCategories,
    tags: Array.isArray(storedTags) ? storedTags : [],
    adSlots: Array.isArray(storedAds) ? storedAds : [],
    importantLinks: Array.isArray(storedLinks) && storedLinks.length > 0 ? storedLinks : INITIAL_IMPORTANT_LINKS,
    settings: storedSettings ? normalizeSiteSettings(storedSettings) : INITIAL_SITE_SETTINGS,
    homepageSections: storedHomepage || INITIAL_HOMEPAGE_SECTIONS
  };
}

export async function getSettings(): Promise<SiteSettings> {
  if (memorySettingsCache && (Date.now() - memorySettingsCache.timestamp < CACHE_TTL_MS)) {
    return memorySettingsCache.data;
  }
  if (isLocalCacheFresh(STORAGE_KEYS.SETTINGS)) {
    const stored = readLocalJson<SiteSettings>(STORAGE_KEYS.SETTINGS);
    if (stored) {
      const normalized = normalizeSiteSettings(stored);
      memorySettingsCache = { data: normalized, timestamp: readCacheMeta()[STORAGE_KEYS.SETTINGS] || Date.now() };
      return normalized;
    }
  }
  if (inflightSettingsPromise) return inflightSettingsPromise;

  if (isFirebaseConfigured && db) {
    inflightSettingsPromise = (async () => {
      try {
        let snap = await getDoc(doc(db, 'siteSettings', 'general'));
        if (!snap.exists()) {
          snap = await getDoc(doc(db, 'settings', 'general'));
        }
        if (snap.exists()) {
          const data = normalizeSiteSettings(snap.data() as SiteSettings);
          memorySettingsCache = { data, timestamp: Date.now() };
          writeLocalJson(STORAGE_KEYS.SETTINGS, data);
          return data;
        }
        const stored = readLocalJson<SiteSettings>(STORAGE_KEYS.SETTINGS);
        return stored ? normalizeSiteSettings(stored) : INITIAL_SITE_SETTINGS;
      } catch (error) {
        if (isFirestoreQuotaError(error)) logQuotaNoticeOnce();
        else if (isFirestorePermissionError(error)) logPermissionNoticeOnce();
        else console.error('Settings Firestore read error:', error);
        const stale = readLocalJson<SiteSettings>(STORAGE_KEYS.SETTINGS);
        if (stale) return normalizeSiteSettings(stale);
        if (isFirestoreQuotaError(error) || isFirestorePermissionError(error)) return INITIAL_SITE_SETTINGS;
        throw error;
      } finally {
        inflightSettingsPromise = null;
      }
    })();
    return inflightSettingsPromise;
  }
  const stored = readLocalJson<SiteSettings>(STORAGE_KEYS.SETTINGS);
  return stored ? normalizeSiteSettings(stored) : INITIAL_SITE_SETTINGS;
}

export async function updateSettings(settings: SiteSettings): Promise<SiteSettings> {
  if (isFirebaseConfigured && db) {
    try {
      const cleanSettings = sanitizeForFirestore(settings);
      await setDoc(doc(db, 'siteSettings', 'general'), cleanSettings);
      await setDoc(doc(db, 'settings', 'general'), cleanSettings);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'siteSettings/general');
    }
  }
  writeLocalJson(STORAGE_KEYS.SETTINGS, settings);
  invalidateCache();
  return settings;
}

// ==========================================
// 8. ADMIN SESSION & SEEDING UTILITIES
// ==========================================

/**
 * Replaces all old/expired posts in Firestore with the latest curated posts in INITIAL_POSTS,
 * and updates the announcement banner without overwriting existing analytics/AdSense/social settings.
 */
export async function replaceOldPostsWithLatestInFirestore(): Promise<{ addedCount: number; deletedCount: number }> {
  if (!isFirebaseConfigured || !db) {
    writePublicPostsCache(INITIAL_POSTS);
    invalidateCache();
    return { addedCount: INITIAL_POSTS.length, deletedCount: 0 };
  }

  const latestIds = new Set(INITIAL_POSTS.map(p => p.id));
  let deletedCount = 0;

  try {
    // 1. Delete all existing posts that are not in the new latest dataset
    const existingSnap = await getDocs(collection(db, 'posts'));
    for (const docSnap of existingSnap.docs) {
      if (!latestIds.has(docSnap.id)) {
        await deleteDoc(doc(db, 'posts', docSnap.id));
        deletedCount++;
      }
    }

    // 2. Write all latest posts
    for (const post of INITIAL_POSTS) {
      await setDoc(doc(db, 'posts', post.id), sanitizeForFirestore(post));
    }

    // 3. Update only the announcement banner in settings (preserve GA/AdSense/GSC/Social links)
    const announcementUpdate = sanitizeForFirestore({
      announcement: INITIAL_SITE_SETTINGS.announcement
    });
    await setDoc(doc(db, 'siteSettings', 'general'), announcementUpdate, { merge: true });
    await setDoc(doc(db, 'settings', 'general'), announcementUpdate, { merge: true });

    // 4. Sync public cache (published posts only)
    writePublicPostsCache(INITIAL_POSTS);
    invalidateCache();

    return {
      addedCount: INITIAL_POSTS.length,
      deletedCount
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'posts');
    throw error;
  }
}

/**
 * Migration helper: Seeds the initial sample data into Firestore and clears stale posts.
 * (Requirement #6: Migration-friendly architecture)
 */
export async function seedInitialDataToFirestore(): Promise<{ postsCount: number; categoriesCount: number; deletedCount: number }> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured. Please check environment credentials.');
  }

  // Seed Categories
  for (const cat of INITIAL_CATEGORIES) {
    await setDoc(doc(db, 'categories', cat.id), sanitizeForFirestore(cat));
  }

  // Replace old posts with latest posts & update announcement
  const { addedCount, deletedCount } = await replaceOldPostsWithLatestInFirestore();

  // Seed Ads
  for (const ad of INITIAL_AD_SLOTS) {
    await setDoc(doc(db, 'ads', ad.id || ad.slotKey), sanitizeForFirestore(ad));
  }

  // Seed Links
  for (const link of INITIAL_IMPORTANT_LINKS) {
    await setDoc(doc(db, 'links', link.id), sanitizeForFirestore(link));
  }

  // Merge Settings safely so existing GA/AdSense keys aren't wiped if already configured
  const existingSettingsSnap = await getDoc(doc(db, 'siteSettings', 'general'));
  const mergedSettings = existingSettingsSnap.exists()
    ? { ...INITIAL_SITE_SETTINGS, ...(existingSettingsSnap.data() as Partial<SiteSettings>), announcement: INITIAL_SITE_SETTINGS.announcement }
    : INITIAL_SITE_SETTINGS;
  await setDoc(doc(db, 'siteSettings', 'general'), sanitizeForFirestore(mergedSettings));
  await setDoc(doc(db, 'settings', 'general'), sanitizeForFirestore(mergedSettings));

  // Seed Homepage Sections
  await setDoc(doc(db, 'homepageSections', 'config'), sanitizeForFirestore(INITIAL_HOMEPAGE_SECTIONS));

  invalidateCache();

  return {
    postsCount: addedCount,
    categoriesCount: INITIAL_CATEGORIES.length,
    deletedCount
  };
}

export function resetToSampleData(): void {
  writePublicPostsCache(INITIAL_POSTS);
  localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(INITIAL_CATEGORIES));
  localStorage.setItem(STORAGE_KEYS.TAGS, JSON.stringify(INITIAL_TAGS));
  localStorage.setItem(STORAGE_KEYS.ADS, JSON.stringify(INITIAL_AD_SLOTS));
  localStorage.setItem(STORAGE_KEYS.LINKS, JSON.stringify(INITIAL_IMPORTANT_LINKS));
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(INITIAL_SITE_SETTINGS));
  localStorage.setItem(STORAGE_KEYS.HOMEPAGE, JSON.stringify(INITIAL_HOMEPAGE_SECTIONS));
  invalidateCache();
}

// ==========================================
// 9. MEDIA LIBRARY API (Firestore-backed)
// ==========================================

export interface MediaLibraryItem {
  id: string;
  url: string;
  storagePath?: string;
  name: string;
  type: 'image' | 'pdf';
  uploadedAt: string;
}

export async function getMediaLibrary(): Promise<MediaLibraryItem[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, 'settings', 'media_library'));
      if (snap.exists()) {
        const data = snap.data();
        const items = Array.isArray(data?.items) ? (data.items as MediaLibraryItem[]) : [];
        return items;
      }
    } catch (error) {
      console.error('Media library Firestore read notice:', error);
    }
  }
  return [];
}

export async function saveMediaLibrary(items: MediaLibraryItem[]): Promise<void> {
  if (isFirebaseConfigured && db) {
    try {
      const payload = sanitizeForFirestore({
        items,
        updatedAt: new Date().toISOString()
      });
      await setDoc(doc(db, 'settings', 'media_library'), payload, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/media_library');
    }
  }
}
