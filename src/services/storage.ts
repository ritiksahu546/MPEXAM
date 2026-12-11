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

// In-memory cache to optimize Firebase reads & reduce layout thrashing
let memoryPostsCache: { data: Post[]; timestamp: number } | null = null;
let memoryAdminPostsCache: { data: Post[]; timestamp: number } | null = null;
let memoryCategoriesCache: { data: Category[]; timestamp: number } | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes with stale-while-revalidate protection

let permissionWarningLogged = false;

function isFirestorePermissionError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    code === 'permission-denied' ||
    msg.toLowerCase().includes('missing or insufficient permissions') ||
    msg.toLowerCase().includes('permission-denied')
  );
}

function logPermissionNoticeOnce() {
  if (permissionWarningLogged) return;
  permissionWarningLogged = true;
  console.warn(
    '[Firestore] Read access denied on mpexam2-c4af5. Deploy firestore.rules in Firebase Console -> Firestore Database -> Rules to enable live reads.'
  );
}

export function invalidateCache() {
  memoryPostsCache = null;
  memoryAdminPostsCache = null;
  memoryCategoriesCache = null;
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

/**
 * Public-facing post fetch for regular visitors.
 * Strictly queries where('status', '==', 'published') to comply with Firestore security rules.
 */
export async function getPosts(): Promise<Post[]> {
  if (memoryPostsCache && (Date.now() - memoryPostsCache.timestamp < CACHE_TTL_MS)) {
    return memoryPostsCache.data;
  }

  if (isFirebaseConfigured && db) {
    try {
      const publicQuery = query(
        collection(db, 'posts'),
        where('status', '==', 'published')
      );
      const snap = await getDocs(publicQuery);
      const firestorePosts = snap.docs.map(d => ({ ...d.data(), id: d.id } as Post));
      // Deterministic sort: newest first with stable slug/id tie-breaker
      firestorePosts.sort(comparePostsNewestFirst);
      // Cache ONLY published posts to public localStorage & memory
      memoryPostsCache = { data: firestorePosts, timestamp: Date.now() };
      writePublicPostsCache(firestorePosts);
      return firestorePosts;
    } catch (error) {
      if (isFirestorePermissionError(error)) {
        logPermissionNoticeOnce();
      } else {
        console.error('Firestore published posts fetch error:', error);
        throw error;
      }
    }
  }

  // Fallback to real cached published posts only if offline and Firebase is unconfigured
  if (typeof window !== 'undefined') {
    const stored = window.localStorage.getItem(STORAGE_KEYS.PUBLIC_POSTS);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.filter((p: Post) => p && p.status === 'published');
        }
      } catch {}
    }
  }
  return [];
}

export interface PaginatedPostsResult {
  posts: Post[];
  lastCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

/**
 * Cursor-based Firestore pagination for scalable public post feeds (uses composite indexes on status + publishedAt).
 */
export async function getPublishedPostsPage(options: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  categoryId?: string;
  postType?: Post['postType'];
} = {}): Promise<PaginatedPostsResult> {
  const pageSize = Math.max(1, Math.min(options.pageSize || 20, 100));
  if (!isFirebaseConfigured || !db) {
    const all = await getPosts();
    return { posts: all.slice(0, pageSize), lastCursor: null, hasMore: false };
  }

  const constraints: any[] = [where('status', '==', 'published')];
  if (options.categoryId && options.categoryId !== 'all') {
    constraints.push(where('categoryId', '==', options.categoryId));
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

  return { posts, lastCursor, hasMore };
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

export async function getPostBySlug(slug: string): Promise<Post | null> {
  const cachedList = memoryAdminPostsCache?.data || memoryPostsCache?.data;
  const posts = cachedList || await getPosts();
  const normalizedSlug = slug.toLowerCase().trim();
  const post = posts.find(p => 
    p.slug.toLowerCase().trim() === normalizedSlug || 
    p.id === slug
  );
  return post || null;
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

  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, 'categories'));
      let firestoreCats = snap.docs.map(d => ({ ...d.data(), id: d.id } as Category));

      // If /categories is genuinely empty because the new project has not been initialized yet,
      // only attempt Firestore seeding when an authenticated admin session is present; otherwise
      // serve default category definitions in memory without triggering unauthenticated write errors.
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
      try {
        localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(firestoreCats));
      } catch {}
      return firestoreCats;
    } catch (error) {
      if (isFirestorePermissionError(error)) {
        logPermissionNoticeOnce();
      } else {
        console.error('Categories Firestore read notice:', error);
        throw error;
      }
    }
  }

  // Firebase genuinely unconfigured => preserve existing local/offline fallback behavior
  const stored = localStorage.getItem(STORAGE_KEYS.CATEGORIES);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
  }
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
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, 'tags'));
      const firestoreTags = snap.docs.map(d => ({ ...d.data(), id: d.id } as Tag));
      try {
        localStorage.setItem(STORAGE_KEYS.TAGS, JSON.stringify(firestoreTags));
      } catch {}
      return firestoreTags;
    } catch (error) {
      if (isFirestorePermissionError(error)) {
        logPermissionNoticeOnce();
      } else {
        console.error('Tags Firestore read error:', error);
        throw error;
      }
    }
  }

  const stored = localStorage.getItem(STORAGE_KEYS.TAGS);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return [];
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
  try {
    localStorage.setItem(STORAGE_KEYS.TAGS, JSON.stringify(next));
  } catch {}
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
  try {
    localStorage.setItem(STORAGE_KEYS.TAGS, JSON.stringify(filtered));
  } catch {}
}

// ==========================================
// 4. ADVERTISEMENTS API
// ==========================================

export async function getAdSlots(): Promise<AdSlotConfig[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, 'ads'));
      const firestoreAds = snap.docs.map(d => ({ ...d.data(), id: d.id } as AdSlotConfig));
      try {
        localStorage.setItem(STORAGE_KEYS.ADS, JSON.stringify(firestoreAds));
      } catch {}
      return firestoreAds;
    } catch (error) {
      if (isFirestorePermissionError(error)) {
        logPermissionNoticeOnce();
      } else {
        console.error('Ad slots Firestore read error:', error);
        throw error;
      }
    }
  }
  const stored = localStorage.getItem(STORAGE_KEYS.ADS);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return [];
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
  try {
    localStorage.setItem(STORAGE_KEYS.ADS, JSON.stringify(next));
  } catch {}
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
  try {
    localStorage.setItem(STORAGE_KEYS.ADS, JSON.stringify(filtered));
  } catch {}
}

// ==========================================
// 5. IMPORTANT LINKS API
// ==========================================

export async function getImportantLinks(): Promise<ImportantLink[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, 'links'));
      const firestoreLinks = snap.docs.map(d => ({ ...d.data(), id: d.id } as ImportantLink));
      try {
        localStorage.setItem(STORAGE_KEYS.LINKS, JSON.stringify(firestoreLinks));
      } catch {}
      return firestoreLinks;
    } catch (error) {
      if (isFirestorePermissionError(error)) {
        logPermissionNoticeOnce();
      } else {
        console.error('Important links Firestore read error:', error);
        throw error;
      }
    }
  }
  const stored = localStorage.getItem(STORAGE_KEYS.LINKS);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
  }
  return INITIAL_IMPORTANT_LINKS;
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
  try {
    localStorage.setItem(STORAGE_KEYS.LINKS, JSON.stringify(next));
  } catch {}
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
  try {
    localStorage.setItem(STORAGE_KEYS.LINKS, JSON.stringify(filtered));
  } catch {}
}

// ==========================================
// 6. HOMEPAGE SECTIONS API
// ==========================================

export async function getHomepageSections(): Promise<HomepageSectionsConfig> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, 'homepageSections', 'config'));
      if (snap.exists()) {
        const data = snap.data() as HomepageSectionsConfig;
        localStorage.setItem(STORAGE_KEYS.HOMEPAGE, JSON.stringify(data));
        return data;
      }
      // Document does not exist yet in Firestore (initial setup) -> return default
      const stored = localStorage.getItem(STORAGE_KEYS.HOMEPAGE);
      return stored ? JSON.parse(stored) : INITIAL_HOMEPAGE_SECTIONS;
    } catch (error) {
      if (isFirestorePermissionError(error)) {
        logPermissionNoticeOnce();
      } else {
        console.error('Homepage sections Firestore read error:', error);
        throw error;
      }
    }
  }

  const stored = localStorage.getItem(STORAGE_KEYS.HOMEPAGE);
  return stored ? JSON.parse(stored) : INITIAL_HOMEPAGE_SECTIONS;
}

export async function updateHomepageSections(config: HomepageSectionsConfig): Promise<HomepageSectionsConfig> {
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'homepageSections', 'config'), sanitizeForFirestore(config));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'homepageSections/config');
    }
  }
  try {
    localStorage.setItem(STORAGE_KEYS.HOMEPAGE, JSON.stringify(config));
  } catch {}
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
  if (isFirebaseConfigured && db) {
    try {
      // Check siteSettings/general then settings/general
      let snap = await getDoc(doc(db, 'siteSettings', 'general'));
      if (!snap.exists()) {
        snap = await getDoc(doc(db, 'settings', 'general'));
      }
      if (snap.exists()) {
        const data = normalizeSiteSettings(snap.data() as SiteSettings);
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(data));
        return data;
      }
      // Document does not exist yet in Firestore (initial setup) -> return default
      const stored = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      return stored ? normalizeSiteSettings(JSON.parse(stored)) : INITIAL_SITE_SETTINGS;
    } catch (error) {
      if (isFirestorePermissionError(error)) {
        logPermissionNoticeOnce();
      } else {
        console.error('Settings Firestore read error:', error);
        throw error;
      }
    }
  }
  const stored = localStorage.getItem(STORAGE_KEYS.SETTINGS);
  return stored ? normalizeSiteSettings(JSON.parse(stored)) : INITIAL_SITE_SETTINGS;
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
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch {}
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
