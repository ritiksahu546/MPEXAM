import React, { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { 
  Post, 
  Category, 
  Tag,
  AdSlotConfig, 
  ImportantLink, 
  SiteSettings, 
  UserProfile,
  HomepageSectionsConfig 
} from './types';
import { 
  getPosts, 
  getAllPostsForAdmin,
  lookupPublishedPostBySlug,
  getCategories, 
  getTags,
  getAdSlots, 
  getImportantLinks, 
  getSettings,
  getHomepageSections,
  savePost,
  deletePost,
  incrementPostViews,
  saveCategory,
  deleteCategory,
  saveTag,
  deleteTag,
  updateAdSlot,
  saveImportantLink,
  deleteImportantLink,
  updateSettings,
  saveHomepageSections,
  resetToSampleData,
  seedInitialDataToFirestore,
  replaceOldPostsWithLatestInFirestore,
  INITIAL_HOMEPAGE_SECTIONS,
  getCachedInitialSnapshot,
  clearPrivateAdminCache
} from './services/storage';
import { onAuthStateChanged, auth, logOut, testFirebaseConnection, getStaffAuthorization } from './services/firebase';

import { Header } from './components/common/Header';
import { MobileBottomNav } from './components/common/MobileBottomNav';
import { AnnouncementBar } from './components/common/AnnouncementBar';
import { Footer } from './components/common/Footer';
import { LoadingSkeleton } from './components/common/LoadingSkeleton';
import { DataErrorState } from './components/common/DataErrorState';
import { INITIAL_SITE_SETTINGS } from './data/initialData';
import { normalizeCategorySlug } from './utils/sitemapGenerator';
import { getRelevantRelatedPosts } from './utils/relatedPosts';
import {
  trackPageView,
  isExcludedAnalyticsRoute,
  isPlaceholderPageTitle,
  resetPageViewDedupe,
  COOKIE_CONSENT_EVENT
} from './utils/analytics';
import { CookieConsentBanner } from './components/common/CookieConsentBanner';
import { useLocation, useNavigate } from 'react-router-dom';

const HomeView = React.lazy(() => import('./components/views/HomeView').then(m => ({ default: m.HomeView })));
const JobDetailView = React.lazy(() => import('./components/views/JobDetailView').then(m => ({ default: m.JobDetailView })));
const JobsListView = React.lazy(() => import('./components/views/JobsListView').then(m => ({ default: m.JobsListView })));
const SavedJobsView = React.lazy(() => import('./components/views/SavedJobsView').then(m => ({ default: m.SavedJobsView })));
const StaticPageView = React.lazy(() => import('./components/views/StaticPageView').then(m => ({ default: m.StaticPageView })));
const SitemapView = React.lazy(() => import('./components/views/SitemapView').then(m => ({ default: m.SitemapView })));
const NotFoundView = React.lazy(() => import('./components/views/NotFoundView').then(m => ({ default: m.NotFoundView })));
const SearchModal = React.lazy(() => import('./components/modals/SearchModal').then(m => ({ default: m.SearchModal })));

const AdminDashboard = React.lazy(() => import('./components/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AdminLoginView = React.lazy(() => import('./components/admin/AdminLoginView').then(m => ({ default: m.AdminLoginView })));
const ResetPasswordView = React.lazy(() => import('./components/admin/ResetPasswordView').then(m => ({ default: m.ResetPasswordView })));

/**
 * Extracts Firebase password reset action code (oobCode) from either URL search parameters or hash.
 */
function extractPasswordResetCode(): string | null {
  if (typeof window === 'undefined') return null;

  // 1. Search params (?mode=resetPassword&oobCode=XYZ or ?oobCode=XYZ)
  if (window.location.search) {
    const searchParams = new URLSearchParams(window.location.search);
    const mode = searchParams.get('mode');
    const oobCode = searchParams.get('oobCode');
    if (oobCode && (mode === 'resetPassword' || !mode)) {
      return oobCode;
    }
  }

  // 2. Hash search params (#reset-password?oobCode=XYZ or #...?mode=resetPassword&oobCode=XYZ)
  if (window.location.hash) {
    const qIndex = window.location.hash.indexOf('?');
    if (qIndex !== -1) {
      const hashParams = new URLSearchParams(window.location.hash.substring(qIndex));
      const mode = hashParams.get('mode');
      const oobCode = hashParams.get('oobCode');
      if (oobCode && (mode === 'resetPassword' || !mode)) {
        return oobCode;
      }
    }
  }

  return null;
}

export default function App() {
  const initialSnapshot = useMemo(() => getCachedInitialSnapshot(), []);
  const [posts, setPosts] = useState<Post[]>(initialSnapshot.posts);
  const [categories, setCategories] = useState<Category[]>(initialSnapshot.categories);
  const [tags, setTags] = useState<Tag[]>(initialSnapshot.tags);
  const [adSlots, setAdSlots] = useState<AdSlotConfig[]>(initialSnapshot.adSlots);
  const [importantLinks, setImportantLinks] = useState<ImportantLink[]>(initialSnapshot.importantLinks);
  const [settings, setSettings] = useState<SiteSettings>(initialSnapshot.settings);
  const [homepageSections, setHomepageSections] = useState<HomepageSectionsConfig>(initialSnapshot.homepageSections);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const location = useLocation();
  const routerNavigate = useNavigate();

  const [resetCode, setResetCode] = useState<string>('');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(initialSnapshot.posts.length === 0);
  const [hasFetchedLiveData, setHasFetchedLiveData] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [slugLookup, setSlugLookup] = useState<{
    slug: string;
    status: 'idle' | 'loading' | 'found' | 'not_found' | 'error';
    error?: string;
  }>({ slug: '', status: 'idle' });
  const [slugRetryNonce, setSlugRetryNonce] = useState<number>(0);
  const hasRenderedDataRef = React.useRef<boolean>(initialSnapshot.posts.length > 0);

  // Load CMS data: unblock render immediately when critical posts + categories arrive,
  // while hydrating secondary settings/ads/links in parallel without flashing skeletons.
  const refreshData = useCallback(async (asAdmin = false) => {
    if (!hasRenderedDataRef.current) {
      setIsLoading(true);
    }
    setDataError(null);

    const secondaryPromise = Promise.allSettled([
      getTags(),
      getAdSlots(),
      getImportantLinks(),
      getSettings(),
      getHomepageSections()
    ]);

    try {
      const [fetchedPosts, fetchedCats] = await Promise.all([
        asAdmin ? getAllPostsForAdmin() : getPosts(),
        getCategories()
      ]);
      setPosts(fetchedPosts);
      setCategories(fetchedCats);
      hasRenderedDataRef.current = true;
      setHasFetchedLiveData(true);
      setIsLoading(false);

      const [tagsRes, adsRes, linksRes, settingsRes, sectionsRes] = await secondaryPromise;
      if (tagsRes.status === 'fulfilled') setTags(tagsRes.value);
      if (adsRes.status === 'fulfilled') setAdSlots(adsRes.value);
      if (linksRes.status === 'fulfilled') setImportantLinks(linksRes.value);
      if (settingsRes.status === 'fulfilled') setSettings(settingsRes.value);
      if (sectionsRes.status === 'fulfilled') setHomepageSections(sectionsRes.value);
    } catch (err) {
      console.error('Error loading data:', err);
      if (!hasRenderedDataRef.current) {
        setDataError('डेटा लोड करने में समस्या आई। कृपया पृष्ठ को रीफ्रेश करें।');
      }
      setHasFetchedLiveData(true);
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    testFirebaseConnection();
    refreshData();

    // Listen to Firebase Auth state if available
    if (auth) {
      const unsubscribe = onAuthStateChanged(auth, async (user) => {
        if (user) {
          let staffAuth;
          try {
            // Ensure fresh Auth ID token is ready before Firestore checks
            await user.getIdToken().catch(() => {});
            staffAuth = await getStaffAuthorization(user);
          } catch (authErr) {
            console.warn('Staff authorization verification notice:', authErr);
            clearPrivateAdminCache();
            await logOut();
            setCurrentUser(null);
            return;
          }

          if (staffAuth.authorized) {
            const staffUser: UserProfile = {
              uid: user.uid,
              email: user.email || '',
              displayName: staffAuth.displayName || user.displayName || 'Authorized Staff',
              role: staffAuth.role,
              isAdmin: staffAuth.role === 'owner' || staffAuth.role === 'admin'
            };
            setCurrentUser(staffUser);

            // Fetch all posts (including drafts) in-memory only for authorized staff
            try {
              const adminPosts = await getAllPostsForAdmin();
              setPosts(adminPosts);
            } catch (postErr) {
              console.warn('Staff posts load notice (falling back to published posts):', postErr);
              const fallbackPosts = await getPosts().catch(() => []);
              setPosts(fallbackPosts);
            }
          } else {
            console.warn(`User ${user.email} is not authorized in admins collection. Signing out.`);
            clearPrivateAdminCache();
            await logOut();
            setCurrentUser(null);
            const publicPosts = await getPosts().catch(() => []);
            setPosts(publicPosts);
          }
        } else {
          clearPrivateAdminCache();
          setCurrentUser(null);
        }
      });
      return () => unsubscribe();
    }
  }, [refreshData]);

  // Compute canonical path-based route from browser location
  const currentRoute = useMemo(() => {
    const rawPath = location.pathname.replace(/^\/+/, '');
    let cleanPath = rawPath.split('?')[0].replace(/\/+$/, '');
    if (cleanPath.toLowerCase().startsWith('category/')) {
      const slug = cleanPath.replace(/^category\//i, '');
      cleanPath = `category/${normalizeCategorySlug(slug)}`;
    }
    return cleanPath || 'home';
  }, [location.pathname]);

  const lowerRoute = currentRoute.toLowerCase();
  const isAdminRoute = lowerRoute === 'admin' || lowerRoute.startsWith('admin/');
  const isResetPasswordRoute = lowerRoute === 'reset-password' || lowerRoute.startsWith('reset-password/');
  const adminSubPath = useMemo(() => {
    if (!isAdminRoute) return '';
    const slashIdx = currentRoute.indexOf('/');
    return slashIdx === -1 ? '' : currentRoute.slice(slashIdx + 1);
  }, [isAdminRoute, currentRoute]);

  const activePostSlug = useMemo(() => {
    if (currentRoute.startsWith('job/') || currentRoute.startsWith('post/')) {
      return currentRoute.replace(/^(job|post)\//, '').trim();
    }
    return '';
  }, [currentRoute]);

  // Targeted single-post lookup for /job/:slug and /post/:slug when post is absent from cached list
  useEffect(() => {
    if (!activePostSlug || !hasFetchedLiveData) {
      return;
    }

    const lowerSlug = activePostSlug.toLowerCase();
    const alreadyPresent = posts.some(
      p => p.slug === activePostSlug || p.id === activePostSlug || p.slug.toLowerCase().trim() === lowerSlug
    );
    if (alreadyPresent) {
      setSlugLookup({ slug: activePostSlug, status: 'found' });
      return;
    }

    let cancelled = false;
    setSlugLookup({ slug: activePostSlug, status: 'loading' });

    lookupPublishedPostBySlug(activePostSlug)
      .then((result) => {
        if (cancelled) return;
        if (result.status === 'found') {
          setPosts(prev => (prev.some(p => p.id === result.post.id) ? prev : [result.post, ...prev]));
          setSlugLookup({ slug: activePostSlug, status: 'found' });
        } else if (result.status === 'error') {
          setSlugLookup({
            slug: activePostSlug,
            status: 'error',
            error: 'पोस्ट लोड करने में अस्थायी समस्या आई। कृपया कुछ समय बाद पुनः प्रयास करें।'
          });
        } else {
          setSlugLookup({ slug: activePostSlug, status: 'not_found' });
        }
      })
      .catch(() => {
        if (cancelled) return;
        setSlugLookup({
          slug: activePostSlug,
          status: 'error',
          error: 'पोस्ट लोड करने में अस्थायी समस्या आई। कृपया कुछ समय बाद पुनः प्रयास करें।'
        });
      });

    return () => {
      cancelled = true;
    };
  }, [activePostSlug, hasFetchedLiveData, posts, slugRetryNonce]);

  // Normalize legacy category, singular->plural aliases & hash URLs
  useEffect(() => {
    const rawPath = location.pathname.replace(/^\//, '').split('?')[0].replace(/\/+$/, '');
    const lowerPath = rawPath.toLowerCase();

    // Singular -> plural & legacy 404 canonical route redirects
    const singularToPluralMap: Record<string, string> = {
      'admit-card': '/admit-cards',
      'job': '/jobs',
      'result': '/results',
      'answer-key': '/answer-keys',
      'admission': '/admissions',
      'category': '/categories',
      'mp-job': '/mp-jobs',
      'central-job': '/central-jobs',
      'saved-job': '/saved-jobs',
      'syllabus': '/category/syllabus'
    };

    if (singularToPluralMap[lowerPath]) {
      routerNavigate(`${singularToPluralMap[lowerPath]}${location.search || ''}`, { replace: true });
      return;
    }

    // Redirect legacy & hub-alias category paths to their canonical routes
    if (rawPath.startsWith('category/')) {
      const slug = rawPath.replace(/^category\//, '');
      const normalized = normalizeCategorySlug(slug);
      if (normalized === 'admit-card') {
        routerNavigate('/admit-cards', { replace: true });
        return;
      }
      if (normalized === 'results') {
        routerNavigate('/results', { replace: true });
        return;
      }
      if (normalized === 'answer-key') {
        routerNavigate('/answer-keys', { replace: true });
        return;
      }
      if (normalized && normalized !== slug.toLowerCase()) {
        routerNavigate(`/category/${normalized}`, { replace: true });
      }
    }

    const handleHashMigration = () => {
      const hash = window.location.hash;
      if (!hash) return;

      const clean = hash.replace(/^#\/?/, '');
      if (!clean) return;

      // Avoid redirect loops if hash is empty or already matches path
      if (clean.startsWith('job/')) {
        const slug = clean.replace(/^job\//, '');
        routerNavigate(`/job/${slug}`, { replace: true });
      } else if (clean.startsWith('post/')) {
        const slug = clean.replace(/^post\//, '');
        routerNavigate(`/job/${slug}`, { replace: true });
      } else if (clean.startsWith('category/')) {
        const slug = clean.replace(/^category\//, '');
        const normalizedSlug = normalizeCategorySlug(slug);
        routerNavigate(`/category/${normalizedSlug}`, { replace: true });
      } else if (clean.toLowerCase() === 'admin' || clean.toLowerCase().startsWith('admin/')) {
        const sub = clean.length > 5 ? clean.slice(5) : '';
        routerNavigate(`/admin${sub}`, { replace: true });
      } else if (['jobs', 'admit-cards', 'results', 'answer-keys', 'categories', 'about', 'contact', 'privacy-policy', 'terms', 'terms-and-conditions', 'disclaimer', 'advertisement', 'sitemap', 'search'].includes(clean.split('?')[0].toLowerCase())) {
        routerNavigate(`/${clean}`, { replace: true });
      } else if (clean === 'home' || clean === '') {
        routerNavigate('/', { replace: true });
      }
    };

    handleHashMigration();
    window.addEventListener('hashchange', handleHashMigration);
    return () => window.removeEventListener('hashchange', handleHashMigration);
  }, [location.pathname, location.search, routerNavigate]);

  // Sync Firebase Auth Password Reset action code from URL (search params or hash)
  useEffect(() => {
    const oobCode = extractPasswordResetCode();
    if (oobCode) {
      setResetCode(oobCode);
      if (location.pathname !== '/reset-password') {
        routerNavigate('/reset-password', { replace: true });
      }
    }
  }, [location.pathname, routerNavigate]);

  // Keyboard shortcut Ctrl+K / Cmd+K or '/' for search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(prev => !prev);
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Sync Dynamic Site Settings to Document Head (Favicon, Google Analytics, AdSense, Search Console)
  useEffect(() => {
    // 1. Favicon sync
    const faviconUrl = settings.faviconUrl || settings.favicon;
    if (faviconUrl) {
      let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = faviconUrl;
    }

    const isValidAdSenseId = (id?: string): boolean => {
      if (!id) return false;
      const clean = id.trim();
      if (!clean || clean === 'ca-pub-0000000000000000' || clean.includes('0000000000000000') || clean.includes('XXXXXXXX')) return false;
      const digits = clean.replace(/[^0-9]/g, '');
      return digits.length === 16 && !/^0+$/.test(digits);
    };

    const isValidSearchConsoleCode = (code?: string): boolean => {
      if (!code) return false;
      const clean = code.trim();
      if (!clean || clean === 'google-site-verification-mp-exam-update' || clean.includes('XXXXXXXX')) return false;
      return clean.length >= 8;
    };

    // 2. Google Search Console Verification (only if real verification code configured)
    const gscCode = settings.googleSearchConsoleVerification || settings.searchConsoleCode;
    if (isValidSearchConsoleCode(gscCode)) {
      let meta = document.querySelector("meta[name='google-site-verification']") as HTMLMetaElement | null;
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'google-site-verification';
        document.head.appendChild(meta);
      }
      meta.content = gscCode!.trim();
    }

    // Note: Google Analytics 4 (G-FE9JTF1RKL) is installed natively in index.html <head>
    // with Consent Mode v2 and SPA page_view tracking to prevent duplicate gtag.js script loading.

    // 4. Google AdSense auto-ads script - only if real 16-digit publisher ID configured
    const adsenseClient = settings.googleAdsenseClientId || settings.adSensePublisherId;
    if (isValidAdSenseId(adsenseClient)) {
      const scriptId = 'google-adsense-script';
      if (!document.getElementById(scriptId)) {
        const adsenseScript = document.createElement('script');
        adsenseScript.id = scriptId;
        adsenseScript.async = true;
        adsenseScript.crossOrigin = 'anonymous';
        const formattedClient = adsenseClient!.trim().startsWith('ca-pub-') 
          ? adsenseClient!.trim() 
          : `ca-pub-${adsenseClient!.trim().replace(/^pub-/, '')}`;
        adsenseScript.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${formattedClient}`;
        document.head.appendChild(adsenseScript);
      }
    }
  }, [settings]);

  // Prevent stale "404" browser tab titles on admin routes and during public job page loading
  useEffect(() => {
    const setRobotsMeta = (content: string) => {
      let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'robots';
        document.head.appendChild(meta);
      }
      meta.content = content;
    };

    if (isAdminRoute) {
      document.title = currentUser ? 'Admin | MP Exam Update' : 'Admin Login | MP Exam Update';
      delete document.documentElement.dataset.seoPath;
      resetPageViewDedupe();
      setRobotsMeta('noindex, nofollow');
      return;
    }

    if (isResetPasswordRoute) {
      document.title = 'Reset Password | MP Exam Update';
      delete document.documentElement.dataset.seoPath;
      resetPageViewDedupe();
      setRobotsMeta('noindex, nofollow');
      return;
    }

    // On public routes, always clear any stale admin noindex or 404 title while data loads
    if (isLoading) {
      setRobotsMeta('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
      if (currentRoute.startsWith('job/') || currentRoute.startsWith('post/')) {
        const slug = currentRoute.replace(/^(job|post)\//, '');
        const matched = posts.find(p => p.slug === slug || p.id === slug);
        if (matched) {
          const matchedTitle = (matched.seoTitle || matched.titleHindi || matched.title || '').trim();
          document.title = matchedTitle.includes('MP Exam Update')
            ? matchedTitle
            : `${matchedTitle} | MP Exam Update`;
        } else {
          document.title = 'MP Exam Update';
        }
      } else if (document.title.includes('404')) {
        document.title = 'MP Exam Update';
      }
    }
  }, [isAdminRoute, isResetPasswordRoute, currentUser, isLoading, currentRoute, posts]);

  // Accurate GA4 SPA page_view tracking on public routes (excludes /admin & /reset-password, prevents duplicates)
  useEffect(() => {
    const pathname = location.pathname || '/';

    // Explicitly disable, clear seoPath & reset dedupe on admin and authentication routes
    if (isExcludedAnalyticsRoute(pathname)) {
      delete document.documentElement.dataset.seoPath;
      resetPageViewDedupe();
      trackPageView(pathname);
      return;
    }

    // Skip transient alias paths that immediately redirect via routerNavigate(..., { replace: true })
    const rawPath = pathname.replace(/^\//, '').split('?')[0].replace(/\/+$/, '');
    if (
      [
        'admit-card',
        'job',
        'result',
        'answer-key',
        'admission',
        'category',
        'mp-job',
        'central-job',
        'saved-job',
        'syllabus'
      ].includes(rawPath.toLowerCase())
    ) {
      return;
    }
    if (rawPath.startsWith('category/')) {
      const slug = rawPath.replace(/^category\//, '');
      const normalized = normalizeCategorySlug(slug);
      if (
        normalized === 'admit-card' ||
        normalized === 'results' ||
        normalized === 'answer-key' ||
        (normalized && normalized !== slug.toLowerCase())
      ) {
        return;
      }
    }

    // Wait for Firestore data load on dynamic views so SEOHead updates document.title accurately
    const isStaticRoute = ['about', 'contact', 'privacy-policy', 'terms', 'terms-and-conditions', 'disclaimer', 'advertisement'].includes(currentRoute);
    if (isLoading && !isStaticRoute) {
      return;
    }

    const normalizedPathname = `/${pathname.replace(/^\/+/, '').replace(/\/+$/, '')}`.replace(/\/+/g, '/').toLowerCase() || '/';
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;
    const maxAttempts = 40;

    const tryTrackPageView = () => {
      if (cancelled) return;
      const currentTitle = (document.title || '').trim();
      const committedPath = document.documentElement.dataset.seoPath;
      // Wait until the lazy-loaded view's SEOHead commits the title for THIS route
      // (prevents sending the previous route's stale title during lazy chunk transitions)
      if (committedPath !== normalizedPathname || isPlaceholderPageTitle(currentTitle, pathname)) {
        attempts += 1;
        if (attempts < maxAttempts) {
          timer = window.setTimeout(tryTrackPageView, 100);
        }
        return;
      }
      trackPageView(pathname, location.search, currentTitle || 'MP Exam Update');
    };

    // Wait briefly so lazy view SEOHead commits the real title before sending page_view
    timer = window.setTimeout(tryTrackPageView, 100);

    const handleConsentChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail === 'accepted') {
        tryTrackPageView();
      }
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, handleConsentChange);

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener(COOKIE_CONSENT_EVENT, handleConsentChange);
    };
  }, [location.pathname, location.search, currentRoute, isLoading, posts.length]);

  // Standardized path-based navigation handler for all child views
  const navigate = useCallback((route: string) => {
    let target = route.trim();
    if (target === 'home' || target === '') {
      target = '/';
    } else if (!target.startsWith('/')) {
      target = '/' + target;
    }
    routerNavigate(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [routerNavigate]);

  const handleSelectPost = useCallback((slug: string) => {
    incrementPostViews(slug);
    navigate(`/job/${slug}`);
  }, [navigate]);

  // Only published posts for public view (Requirement #7)
  const publishedPosts = useMemo(() => {
    return posts.filter(p => p.status === 'published');
  }, [posts]);

  // Staff Actions (enforces role validation before writing to Firestore)
  const handleSavePost = async (post: Post) => {
    const saved = await savePost(post, { actorRole: currentUser?.role });
    setPosts(prev => {
      const idx = prev.findIndex(p => p.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
  };

  const handleDeletePost = async (postId: string) => {
    await deletePost(postId);
    setPosts(prev => prev.filter(p => p.id !== postId));
  };

  const handleSaveCategory = async (cat: Category) => {
    const saved = await saveCategory(cat);
    setCategories(prev => {
      const idx = prev.findIndex(c => c.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [...prev, saved];
    });
  };

  const handleDeleteCategory = async (catId: string) => {
    await deleteCategory(catId);
    setCategories(prev => prev.filter(c => c.id !== catId));
  };

  const handleSaveTag = async (tag: Tag) => {
    const saved = await saveTag(tag);
    setTags(prev => {
      const idx = prev.findIndex(t => t.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [...prev, saved];
    });
  };

  const handleDeleteTag = async (tagId: string) => {
    await deleteTag(tagId);
    setTags(prev => prev.filter(t => t.id !== tagId));
  };

  const handleUpdateAdSlot = async (slot: AdSlotConfig) => {
    await updateAdSlot(slot);
    setAdSlots(prev => {
      const idx = prev.findIndex(s => (s.slotKey && s.slotKey === slot.slotKey) || (s.id && s.id === slot.id));
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = slot;
        return next;
      }
      return [...prev, slot];
    });
  };

  const handleSaveImportantLink = async (link: ImportantLink) => {
    const saved = await saveImportantLink(link);
    setImportantLinks(prev => {
      const idx = prev.findIndex(l => l.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [...prev, saved];
    });
  };

  const handleDeleteImportantLink = async (linkId: string) => {
    await deleteImportantLink(linkId);
    setImportantLinks(prev => prev.filter(l => l.id !== linkId));
  };

  const handleSaveSettings = async (newSettings: SiteSettings) => {
    const saved = await updateSettings(newSettings);
    setSettings(saved);
  };

  const handleSaveHomepageSections = async (sections: HomepageSectionsConfig) => {
    const saved = await saveHomepageSections(sections);
    setHomepageSections(saved);
  };

  const handleResetData = () => {
    resetToSampleData();
    refreshData(currentUser?.isAdmin);
  };

  const handleSeedData = async () => {
    await seedInitialDataToFirestore();
    await refreshData(currentUser?.isAdmin);
  };

  const handleReplaceLatestPosts = async () => {
    const result = await replaceOldPostsWithLatestInFirestore();
    await refreshData(currentUser?.isAdmin);
    return result;
  };

  const handleLogin = async (user: UserProfile) => {
    setCurrentUser(user);
    try {
      const adminPosts = await getAllPostsForAdmin();
      setPosts(adminPosts);
    } catch (err) {
      console.error('Error fetching admin posts on login:', err);
    }
  };

  const handleLogout = async () => {
    clearPrivateAdminCache();
    setCurrentUser(null);
    await logOut();
    try {
      const publicPosts = await getPosts();
      setPosts(publicPosts);
    } catch (err) {
      console.error('Error fetching public posts on logout:', err);
    }
  };

  // Route Dispatcher
  const renderCurrentView = () => {
    // 1. Password Reset View (Firebase Auth Action Code)
    if (isResetPasswordRoute) {
      return (
        <Suspense fallback={<div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-300 text-sm">लोड हो रहा है...</div>}>
          <ResetPasswordView
            oobCode={resetCode}
            onSuccess={() => {
              setResetCode('');
              navigate('admin');
            }}
            onCancel={() => {
              setResetCode('');
              navigate('admin');
            }}
            onRequestNewLink={() => {
              setResetCode('');
              navigate('admin');
            }}
          />
        </Suspense>
      );
    }

    // 2. Admin Panel / Admin Login (/admin and all /admin/* sub-routes)
    if (isAdminRoute) {
      if (!currentUser) {
        return (
          <Suspense fallback={<div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-300 text-sm">Admin Portal लोड हो रहा है...</div>}>
            <AdminLoginView
              settings={settings}
              onSuccess={handleLogin}
              onNavigateHome={() => navigate('home')}
            />
          </Suspense>
        );
      }

      return (
        <Suspense fallback={<div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-600 text-sm">Admin Dashboard लोड हो रहा है...</div>}>
          <AdminDashboard
            posts={posts}
            categories={categories}
            tags={tags}
            adSlots={adSlots}
            importantLinks={importantLinks}
            settings={settings}
            homepageSections={homepageSections}
            currentUser={currentUser}
            adminSubPath={adminSubPath}
            onAdminNavigate={(subPath) => {
              const cleanSub = subPath.replace(/^\/+/, '');
              routerNavigate(cleanSub ? `/admin/${cleanSub}` : '/admin');
            }}
            onLogin={handleLogin}
            onLogout={handleLogout}
            onSavePost={handleSavePost}
            onDeletePost={handleDeletePost}
            onSaveCategory={handleSaveCategory}
            onDeleteCategory={handleDeleteCategory}
            onSaveTag={handleSaveTag}
            onDeleteTag={handleDeleteTag}
            onUpdateAdSlot={handleUpdateAdSlot}
            onSaveImportantLink={handleSaveImportantLink}
            onDeleteImportantLink={handleDeleteImportantLink}
            onSaveSettings={handleSaveSettings}
            onSaveHomepageSections={handleSaveHomepageSections}
            onResetData={handleResetData}
            onSeedData={handleSeedData}
            onReplaceLatestPosts={handleReplaceLatestPosts}
            onViewPost={handleSelectPost}
            onNavigateHome={() => navigate('home')}
          />
        </Suspense>
      );
    }

    // 2b. Static / Legal Pages do not require Firestore posts to render immediately (improves LCP/CWV)
    if (['about', 'contact', 'privacy-policy', 'terms', 'terms-and-conditions', 'disclaimer', 'advertisement'].includes(currentRoute)) {
      return (
        <StaticPageView
          pageType={currentRoute as any}
          settings={settings}
          onNavigate={navigate}
        />
      );
    }

    // 3. Loading State: Gate data-driven public views while initial data is being fetched
    if (isLoading) {
      return <LoadingSkeleton />;
    }

    // 4. Error State: If Firestore or data load failed, display DataErrorState with retry option
    if (dataError) {
      return (
        <DataErrorState
          message={dataError}
          onRetry={() => refreshData(Boolean(currentUser))}
        />
      );
    }

    // 5. Home View
    if (currentRoute === 'home' || currentRoute === '') {
      return (
        <HomeView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          importantLinks={importantLinks}
          settings={settings}
          homepageSections={homepageSections}
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 2. Job or Post Single Article View (/job/:slug or /post/:slug - Requirement #9)
    if (currentRoute.startsWith('job/') || currentRoute.startsWith('post/')) {
      const slug = currentRoute.replace(/^(job|post)\//, '').trim();
      const lowerSlug = slug.toLowerCase();
      const post = posts.find(
        p => p.slug === slug || p.id === slug || p.slug.toLowerCase().trim() === lowerSlug
      );
      if (!post) {
        // Prevent flashing NotFoundView (and injecting noindex) while initial sync or targeted slug lookup is in flight
        if (
          !hasFetchedLiveData ||
          slugLookup.slug !== slug ||
          slugLookup.status === 'idle' ||
          slugLookup.status === 'loading'
        ) {
          return <LoadingSkeleton />;
        }
        // Distinguish temporary CDN/Firestore failure from a genuinely missing post (never show false 404)
        if (slugLookup.status === 'error') {
          return (
            <DataErrorState
              message={slugLookup.error || 'पोस्ट लोड करने में अस्थायी समस्या आई। कृपया कुछ समय बाद पुनः प्रयास करें।'}
              onRetry={() => setSlugRetryNonce(n => n + 1)}
            />
          );
        }
        return (
          <NotFoundView
            posts={publishedPosts}
            categories={categories}
            onNavigate={navigate}
            onSelectPost={handleSelectPost}
          />
        );
      }

      const relatedPosts = getRelevantRelatedPosts(post, publishedPosts, 6);

      return (
        <JobDetailView
          post={post}
          relatedPosts={relatedPosts}
          allPosts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 3. Jobs Listing View
    if (currentRoute === 'jobs') {
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="jobs"
          initialPostType="job"
          pageTitle="मध्य प्रदेश नवीनतम सरकारी नौकरियां (MP Latest Jobs 2026)"
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 4. Admit Cards Listing
    if (currentRoute === 'admit-cards') {
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="admit-cards"
          initialPostType="admit_card"
          pageTitle="मध्य प्रदेश प्रवेश पत्र (MP Admit Card 2026)"
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 5. Results Listing
    if (currentRoute === 'results') {
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="results"
          initialPostType="result"
          pageTitle="मध्य प्रदेश परीक्षा परिणाम (MP Sarkari Results 2026)"
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 6. Answer Keys Listing
    if (currentRoute === 'answer-keys') {
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="answer-keys"
          initialPostType="answer_key"
          pageTitle="मध्य प्रदेश उत्तर कुंजी (MP Answer Key)"
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 6b. Admissions Listing
    if (currentRoute === 'admissions') {
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="admissions"
          initialPostType="admission"
          pageTitle="प्रवेश सूचना एवं काउंसलिंग (MP Admissions)"
          pageSubtitle="मध्य प्रदेश विश्वविद्यालय, कॉलेज, बी.एड., डी.एल.एड., पॉलिटेक्निक एवं प्रवेश परीक्षा अपडेट"
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 6c. MP Govt Jobs Listing
    if (currentRoute === 'mp-jobs') {
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="mp-jobs"
          initialPostType="job"
          initialScope="mp"
          pageTitle="मध्य प्रदेश सरकारी नौकरी (MP Government Jobs)"
          pageSubtitle="MPPSC, MPESB (व्यापम), एमपी पुलिस, शिक्षक भर्ती एवं राज्य विभागों की भर्तियां"
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 6d. Central Govt Jobs Listing
    if (currentRoute === 'central-jobs') {
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="central-jobs"
          initialPostType="job"
          initialScope="central"
          pageTitle="केंद्र सरकार की नौकरियां (Central Government Jobs)"
          pageSubtitle="SSC, Railway (RRB), Banking, UPSC, Defence एवं अखिल भारतीय सरकारी भर्तियां"
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 6e. Exam Calendar View
    if (currentRoute === 'exam-calendar') {
      return (
        <JobsListView
          posts={publishedPosts.filter(p =>
            p.postType === 'syllabus'
              ? Boolean((p.examDate || '').trim())
              : Boolean((p.examDate || '').trim() || (p.applicationLastDate || '').trim())
          )}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="exam-calendar"
          pageTitle="मध्य प्रदेश परीक्षा कैलेंडर (MP Exam Calendar)"
          pageSubtitle="आगामी सरकारी परीक्षा तिथियां एवं आवेदन अंतिम तिथियों की अद्यतन सूची"
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 7. Dedicated Category Pages (/category/:slug - Requirement #8)
    if (currentRoute.startsWith('category/')) {
      const catSlug = normalizeCategorySlug(currentRoute.replace('category/', ''));
      const cat = categories.find(
        c => normalizeCategorySlug(c.slug || c.id) === catSlug || c.id === catSlug
      );
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath={currentRoute}
          initialCategorySlug={normalizeCategorySlug(cat?.slug || catSlug)}
          pageTitle={`${cat?.nameHindi || 'श्रेणी'} भर्ती एवं परीक्षा अपडेट 2026`}
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 7b. Dedicated Tag Pages (/tag/:slug or /tag/:name)
    if (currentRoute.startsWith('tag/')) {
      const rawTag = decodeURIComponent(currentRoute.replace('tag/', ''));
      const matchedTag = tags.find(t => t.slug.toLowerCase() === rawTag.toLowerCase() || t.name.toLowerCase() === rawTag.toLowerCase());
      const displayTagName = matchedTag ? matchedTag.name : rawTag;
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath={currentRoute}
          initialTag={displayTagName}
          pageTitle={`#${displayTagName} - संबंधित सरकारी नौकरियां एवं परीक्षा अपडेट`}
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 8. Categories Hub
    if (currentRoute === 'categories') {
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="categories"
          pageTitle="समस्त श्रेणियां एवं विभाग (All MP Recruitment Categories)"
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 8b. Search Page (/search)
    if (currentRoute === 'search') {
      const searchParams = new URLSearchParams(location.search);
      const queryParam = searchParams.get('q') || '';
      return (
        <JobsListView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          canonicalPath="search"
          noindex={true}
          pageTitle={queryParam ? `खोज परिणाम: "${queryParam}"` : "समस्त सरकारी नौकरियां एवं खोज"}
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 8c. Saved / Bookmarked Jobs (/saved-jobs)
    if (currentRoute === 'saved-jobs') {
      return (
        <SavedJobsView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // 9. Static / Legal Pages (Requirement #22)
    if (['about', 'contact', 'privacy-policy', 'terms', 'terms-and-conditions', 'disclaimer', 'advertisement'].includes(currentRoute)) {
      return (
        <StaticPageView
          pageType={currentRoute as any}
          settings={settings}
          onNavigate={navigate}
        />
      );
    }

    // 10. Sitemap (Requirement #15)
    if (currentRoute === 'sitemap' || currentRoute === 'sitemap.xml') {
      return (
        <SitemapView
          posts={publishedPosts}
          categories={categories}
          onNavigate={navigate}
        />
      );
    }

    // 11. Home Page
    if (currentRoute === 'home' || currentRoute === '') {
      return (
        <HomeView
          posts={publishedPosts}
          categories={categories}
          adSlots={adSlots}
          importantLinks={importantLinks}
          settings={settings}
          homepageSections={homepageSections}
          onNavigate={navigate}
          onSelectPost={handleSelectPost}
        />
      );
    }

    // Default Fallback: Dedicated 404 (Requirement #19 - No Soft 404)
    return (
      <NotFoundView
        posts={publishedPosts}
        categories={categories}
        onNavigate={navigate}
        onSelectPost={handleSelectPost}
      />
    );
  };

  // Render full-screen admin experience for both login and authenticated dashboard on /admin and /admin/*
  if (isAdminRoute) {
    return (
      <div className={currentUser ? 'min-h-screen bg-slate-100 font-sans antialiased text-slate-900' : 'min-h-screen bg-slate-950 font-sans antialiased text-slate-100'}>
        {renderCurrentView()}
      </div>
    );
  }

  // If viewing reset password, render full-screen secure experience
  if (isResetPasswordRoute) {
    return (
      <div className="min-h-screen bg-slate-950 font-sans antialiased text-slate-100">
        {renderCurrentView()}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans antialiased selection:bg-[#0f2b5b] selection:text-white max-w-full overflow-x-clip pb-24 md:pb-0">
      {/* Top Alert Bar */}
      <AnnouncementBar
        settings={settings}
        onNavigate={navigate}
      />

      {/* Main Header */}
      <Header
        currentRoute={currentRoute}
        onNavigate={navigate}
        onOpenSearch={() => setIsSearchOpen(true)}
        settings={settings}
        categories={categories}
        isAdminLoggedIn={Boolean(currentUser)}
        mobileMenuOpen={isMobileMenuOpen}
        setMobileMenuOpen={setIsMobileMenuOpen}
      />

      {/* Main Content Area */}
      <div className="flex-1 py-4 sm:py-6">
        <Suspense fallback={<LoadingSkeleton />}>
          {renderCurrentView()}
        </Suspense>
      </div>

      {/* Footer */}
      <Footer
        settings={settings}
        categories={categories}
        importantLinks={importantLinks}
        onNavigate={navigate}
        isAdminLoggedIn={Boolean(currentUser)}
      />

      {/* Mobile Sticky Bottom Navigation */}
      <MobileBottomNav
        currentRoute={currentRoute}
        onNavigate={(route) => {
          setIsMobileMenuOpen(false);
          navigate(route);
        }}
        onOpenSearch={() => setIsSearchOpen(true)}
        onToggleMenu={() => setIsMobileMenuOpen(prev => !prev)}
        isMenuOpen={isMobileMenuOpen}
      />

      {/* Global Interactive Search Modal (Ctrl + K) - loaded lazily on demand */}
      {isSearchOpen && (
        <Suspense fallback={null}>
          <SearchModal
            isOpen={isSearchOpen}
            onClose={() => setIsSearchOpen(false)}
            posts={publishedPosts}
            onSelectPost={handleSelectPost}
          />
        </Suspense>
      )}

      {/* Privacy & Google Consent Mode v2 Cookie Banner (Public Pages Only) */}
      <CookieConsentBanner
        currentRoute={currentRoute}
        onNavigate={navigate}
      />
    </div>
  );
}
