import { Post } from '../types';

export const GA_MEASUREMENT_ID = 'G-FE9JTF1RKL';
export const GA_STREAM_ID = '15745372600';
export const COOKIE_CONSENT_STORAGE_KEY = 'mp_cookie_consent_v1';
export const COOKIE_CONSENT_EVENT = 'mp_cookie_consent_changed';
export const OPEN_COOKIE_PREFERENCES_EVENT = 'mp_open_cookie_preferences';

export type CookieConsentStatus = 'accepted' | 'declined' | null;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __mpGaConfigured?: boolean;
    [key: string]: unknown;
  }
}

const EXCLUDED_ROUTE_PREFIXES = ['/admin', '/reset-password', '/login', '/auth'];

// Safe attribution query parameters preserved on page_location for organic search & AI Assistant attribution
const SAFE_ATTRIBUTION_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'ref',
  'gclid',
  'msclkid'
];

// Deduplication state to avoid duplicate hits in React StrictMode, data reloads, or rapid clicks
let lastTrackedPageKey = '';
let lastTrackedPageTs = 0;
let lastTrackedSearchKey = '';
let lastTrackedSearchTs = 0;
let lastTrackedSearchSubmitKey = '';
let lastTrackedSearchSubmitTs = 0;
const recentEventTimestamps = new Map<string, number>();

/**
 * Resets page-view deduplication state (used when entering/leaving excluded admin/auth routes
 * or when analytics consent changes so revisiting a public page logs a legitimate page_view).
 */
export function resetPageViewDedupe(): void {
  lastTrackedPageKey = '';
  lastTrackedPageTs = 0;
}

function shouldSkipDuplicateEvent(dedupKey: string, windowMs = 500): boolean {
  const now = Date.now();
  const prev = recentEventTimestamps.get(dedupKey);
  if (prev !== undefined && now - prev < windowMs) {
    return true;
  }
  recentEventTimestamps.set(dedupKey, now);
  if (recentEventTimestamps.size > 120) {
    for (const [k, ts] of recentEventTimestamps.entries()) {
      if (now - ts > 5000) recentEventTimestamps.delete(k);
    }
  }
  return false;
}

/**
 * Checks whether a pathname or route belongs to admin/authentication areas
 * that must be excluded from Google Analytics tracking.
 */
export function isExcludedAnalyticsRoute(pathname: string): boolean {
  const normalized = `/${(pathname || '').replace(/^\/+/, '').toLowerCase()}`;
  return EXCLUDED_ROUTE_PREFIXES.some(
    prefix => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

/**
 * Returns true if the document title is still a loading placeholder or empty.
 * When checking dynamic post/category routes, bare "MP Exam Update" is also treated as pending.
 */
export function isPlaceholderPageTitle(title?: string, pathname?: string): boolean {
  const clean = (title || '').trim();
  if (!clean) return true;
  if (/^loading[….:\s]/i.test(clean) || /^loading$/i.test(clean)) return true;

  if (pathname) {
    const normalizedPath = `/${pathname.replace(/^\/+/, '').toLowerCase()}`;
    const isDynamicEntity =
      normalizedPath.startsWith('/job/') ||
      normalizedPath.startsWith('/post/') ||
      normalizedPath.startsWith('/category/') ||
      normalizedPath.startsWith('/tag/');
    if (isDynamicEntity && clean.toLowerCase() === 'mp exam update') {
      return true;
    }
  }
  return false;
}

/**
 * Reads stored user cookie consent preference safely (SSR/prerender compatible).
 */
export function getCookieConsent(): CookieConsentStatus {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (val === 'accepted' || val === 'declined') return val;
  } catch {
    // Ignore storage access errors in restricted browsers
  }
  return null;
}

/**
 * Clears first-party Google Analytics cookies when user declines analytics.
 */
function clearGaCookies(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  try {
    const cookies = document.cookie.split(';');
    const hostname = window.location.hostname;
    const domainParts = hostname.split('.');
    const domains = [hostname, `.${hostname}`];
    if (domainParts.length >= 2) {
      const rootDomain = domainParts.slice(-2).join('.');
      domains.push(rootDomain, `.${rootDomain}`);
    }

    for (const rawCookie of cookies) {
      const name = rawCookie.split('=')[0]?.trim();
      if (!name) continue;
      if (name === '_ga' || name.startsWith('_ga_') || name === '_gid' || name === '_gat') {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
        for (const domain of domains) {
          document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${domain}; SameSite=Lax`;
        }
      }
    }
  } catch {
    // Non-blocking
  }
}

/**
 * Updates Google Consent Mode v2 and persists preference.
 * Keeps advertising personalization disabled until properly configured and consented.
 */
export function setCookieConsent(status: 'accepted' | 'declined'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, status);
  } catch {
    // Ignore storage errors
  }

  const isAccepted = status === 'accepted';
  const currentExcluded = isExcludedAnalyticsRoute(window.location.pathname);

  window[`ga-disable-${GA_MEASUREMENT_ID}`] = !isAccepted || currentExcluded;

  try {
    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        analytics_storage: isAccepted ? 'granted' : 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });

      if (isAccepted && !currentExcluded) {
        ensureGaConfigured();
      }
    }
  } catch {
    // Non-blocking
  }

  // Always reset dedupe on consent transitions so accepting logs the active page_view
  // and declining clears state + cookies cleanly.
  resetPageViewDedupe();

  if (!isAccepted) {
    clearGaCookies();
  }

  try {
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: status }));
  } catch {
    // Non-blocking
  }
}

/**
 * Opens the cookie consent banner/preferences panel from Footer or Privacy Policy.
 */
export function openCookiePreferences(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(OPEN_COOKIE_PREFERENCES_EVENT));
  } catch {
    // Non-blocking
  }
}

/**
 * Ensures GA4 config is initialized once on public routes.
 * Keeps advertising personalization and Google Signals disabled until properly configured.
 */
function ensureGaConfigured(): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  if (window.__mpGaConfigured) return;

  window.__mpGaConfigured = true;
  try {
    window.gtag('config', GA_MEASUREMENT_ID, {
      send_page_view: false,
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
  } catch {
    // Non-blocking
  }
}

/**
 * Sanitizes text parameters so PII (emails, phone numbers, Aadhaar/long ID numbers, credentials)
 * is NEVER transmitted to Google Analytics.
 */
export function sanitizeAnalyticsString(value: unknown, maxLength = 120): string {
  if (value === null || value === undefined) return '';
  let text = String(value).replace(/\s+/g, ' ').trim();
  if (!text) return '';

  // Redact email addresses
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted]');
  // Redact sensitive key=value pairs (password, token, oobCode, phone, email, mobile)
  text = text.replace(/\b(password|passwd|pwd|token|oobcode|apikey|api_key|email|phone|mobile|aadhaar|roll_no|reg_no)=([^\s&]+)/gi, '$1=[redacted]');
  // Redact phone numbers, Aadhaar numbers, or 8+ digit personal IDs
  text = text.replace(/(?:\+?\d[\s-]?){8,16}/g, '[redacted]');

  if (text.length > maxLength) {
    return text.slice(0, maxLength).trim();
  }
  return text;
}

/**
 * Sanitizes an external or internal URL for analytics without leaking tokens/credentials.
 */
export function sanitizeLinkUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(
      trimmed,
      typeof window !== 'undefined' ? window.location.origin : 'https://www.mpexamupdates.in'
    );
    const clean = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '') || parsed.origin;
    return sanitizeAnalyticsString(clean, 200);
  } catch {
    const noQuery = trimmed.split('#')[0].split('?')[0];
    return sanitizeAnalyticsString(noQuery, 200);
  }
}

/**
 * Returns privacy-safe device category derived only from viewport width.
 */
export function getDeviceCategory(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth || 1280;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

/**
 * Extracts a 4-digit exam/paper year (2010–2029) from post metadata or download URL if present.
 */
export function extractPaperYear(post?: Post, url?: string): string | undefined {
  if (!post && !url) return undefined;
  const hay = [
    post?.title,
    post?.titleHindi,
    post?.slug,
    ...(post?.tags || []),
    url
  ]
    .filter(Boolean)
    .join(' ');
  const matches = hay.match(/\b(201\d|202\d)\b/g);
  if (!matches || matches.length === 0) return undefined;
  return matches[matches.length - 1];
}

/**
 * Infers a clean exam subject label strictly from explicit post metadata (never fabricates).
 */
export function extractSubject(post?: Post): string | undefined {
  if (!post) return undefined;
  const hay = [post.title, post.titleHindi, post.slug, ...(post.tags || [])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const rules: Array<[RegExp, string]> = [
    [/\b(general studies|general knowledge|\bgk\b|\bgs\b)\b|सामान्य ज्ञान|सामान्य अध्ययन/, 'General Studies'],
    [/\b(mathematics|\bmath\b|\bmaths\b|quantitative|aptitude)\b|गणित/, 'Mathematics'],
    [/\b(reasoning|mental ability)\b|तर्कशक्ति|रीजनिंग/, 'Reasoning'],
    [/\b(hindi)\b|हिंदी|हिन्दी/, 'Hindi'],
    [/\b(english)\b|अंग्रेजी|अंग्रेज़ी/, 'English'],
    [/\b(science|physics|chemistry|biology)\b|विज्ञान/, 'Science'],
    [/\b(computer|\bcpct\b|typing)\b|कंप्यूटर|टाइपिंग/, 'Computer / Typing'],
    [/\b(pedagogy|child development|\bcdp\b)\b|बाल विकास|शिक्षण/, 'Pedagogy'],
    [/\b(history)\b|इतिहास/, 'History'],
    [/\b(geography)\b|भूगोल/, 'Geography'],
    [/\b(polity|constitution)\b|राजनीति|संविधान/, 'Polity'],
    [/\b(economics|economy)\b|अर्थशास्त्र/, 'Economics']
  ];

  for (const [pattern, label] of rules) {
    if (pattern.test(hay)) return label;
  }
  return undefined;
}

/**
 * Extracts a clean, normalized exam name from post metadata.
 */
export function extractExamName(post?: Post): string | undefined {
  if (!post) return undefined;
  const org = sanitizeAnalyticsString(post.organization || '', 60);
  const title = `${post.title || ''} ${post.titleHindi || ''}`.toLowerCase();

  const knownExams: Array<[RegExp, string]> = [
    [/\bmppsc\b/, 'MPPSC'],
    [/\bmpesb\b|\bvyapam\b|\bpeb\b/, 'MPESB'],
    [/\bmptet\b|varg\s*[123]|वर्ग\s*[123]/, 'MPTET'],
    [/\bmp\s*police\b|पुलिस\s*(आरक्षक|कांस्टेबल|सब\s*इंस्पेक्टर)/, 'MP Police'],
    [/\bpatwari\b|पटवारी/, 'MP Patwari'],
    [/\bcpct\b/, 'CPCT'],
    [/\bmphc\b|mp\s*high\s*court/, 'MP High Court'],
    [/\bssc\s*cgl\b/, 'SSC CGL'],
    [/\bssc\s*chsl\b/, 'SSC CHSL'],
    [/\bssc\s*mts\b/, 'SSC MTS'],
    [/\bssc\s*cpo\b/, 'SSC CPO'],
    [/\bssc\s*gd\b/, 'SSC GD'],
    [/\brrb\s*ntpc\b/, 'RRB NTPC'],
    [/\brrb\s*alp\b/, 'RRB ALP'],
    [/\brrb\s*group\s*d\b/, 'RRB Group D'],
    [/\bupsc\s*cse\b/, 'UPSC CSE'],
    [/\bupsc\s*cds\b|\bcds\b/, 'UPSC CDS'],
    [/\bupsc\s*nda\b|\bnda\b/, 'UPSC NDA'],
    [/\buppsc\b/, 'UPPSC'],
    [/\bbpsc\b/, 'BPSC'],
    [/\bsbi\s*po\b/, 'SBI PO'],
    [/\bsbi\s*clerk\b/, 'SBI Clerk'],
    [/\bibps\s*po\b/, 'IBPS PO'],
    [/\bibps\s*clerk\b/, 'IBPS Clerk'],
    [/\bctet\b/, 'CTET'],
    [/\bugc\s*net\b/, 'UGC NET']
  ];

  for (const [pattern, name] of knownExams) {
    if (pattern.test(title)) return name;
  }
  return org || undefined;
}

/**
 * Returns the current page slug and title context for GA4 click events.
 */
function getCurrentPageContext(): { page_slug: string; page_title: string } {
  if (typeof window === 'undefined') {
    return { page_slug: '/', page_title: 'MP Exam Update' };
  }
  const path = sanitizePagePath(window.location.pathname, '');
  const title = sanitizeAnalyticsString(document.title || 'MP Exam Update', 120);
  return {
    page_slug: path || '/',
    page_title: title || 'MP Exam Update'
  };
}

/**
 * Builds privacy-safe post event parameters while preserving legacy keys for historical GA4 continuity.
 */
function buildPostEventParams(
  post?: Post,
  categoryOverride?: string,
  buttonLocation?: string,
  destinationUrl?: string
): Record<string, string | number | boolean | undefined> {
  const category = categoryOverride || post?.category || post?.categoryId || undefined;
  const host = destinationUrl ? extractSafeHostname(destinationUrl) : undefined;
  const cleanUrl = destinationUrl ? sanitizeLinkUrl(destinationUrl) : undefined;

  return {
    // Requested standardized parameters
    post_id: post?.id,
    exam_name: extractExamName(post),
    post_type: post?.postType || undefined,
    category,
    subject: extractSubject(post),
    paper_year: extractPaperYear(post, destinationUrl),
    device_category: getDeviceCategory(),
    button_location: buttonLocation,
    destination_hostname: host || undefined,

    // Legacy parameter names preserved for historical reports
    job_id: post?.id,
    job_slug: post?.slug,
    job_title: post ? (post.title || post.titleHindi) : undefined,
    job_category: category,
    organization: post?.organization,
    click_location: buttonLocation,
    link_domain: host || undefined,
    link_url: cleanUrl || undefined
  };
}

/**
 * Sanitizes pathname + search query for page_path (keeps safe q= search query, strips all sensitive params).
 */
export function sanitizePagePath(pathname: string, search = ''): string {
  const cleanPath = `/${(pathname || '/').replace(/^\/+/, '').replace(/\/+$/, '')}`.replace(/\/+/g, '/');
  if (!search) return cleanPath || '/';

  try {
    const params = new URLSearchParams(search);
    const safeQuery = params.get('q');
    if (safeQuery && (cleanPath === '/search' || cleanPath === '/jobs')) {
      const sanitizedQ = sanitizeAnalyticsString(safeQuery, 80);
      if (sanitizedQ && sanitizedQ !== '[redacted]') {
        return `${cleanPath}?q=${encodeURIComponent(sanitizedQ)}`;
      }
    }
  } catch {
    // Ignore malformed query strings
  }

  return cleanPath || '/';
}

/**
 * Builds a sanitized full page_location URL that preserves safe UTM/attribution params
 * for accurate organic search and AI Assistant referral attribution while stripping PII/tokens.
 */
export function sanitizePageLocation(origin: string, pathname: string, search = ''): string {
  const cleanPath = `/${(pathname || '/').replace(/^\/+/, '').replace(/\/+$/, '')}`.replace(/\/+/g, '/');
  const outParams = new URLSearchParams();

  if (search) {
    try {
      const inParams = new URLSearchParams(search);
      const q = inParams.get('q');
      if (q && (cleanPath === '/search' || cleanPath === '/jobs')) {
        const sanitizedQ = sanitizeAnalyticsString(q, 80);
        if (sanitizedQ && sanitizedQ !== '[redacted]') {
          outParams.set('q', sanitizedQ);
        }
      }
      for (const key of SAFE_ATTRIBUTION_PARAMS) {
        const val = inParams.get(key);
        if (val) {
          const sanitizedVal = sanitizeAnalyticsString(val, 80);
          if (sanitizedVal && sanitizedVal !== '[redacted]') {
            outParams.set(key, sanitizedVal);
          }
        }
      }
    } catch {
      // Ignore malformed query strings
    }
  }

  const qs = outParams.toString();
  return `${origin}${cleanPath || '/'}${qs ? `?${qs}` : ''}`;
}

/**
 * Extracts safe hostname from an external URL without leaking query strings or tokens.
 */
export function extractSafeHostname(url?: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Detects whether a URL points to a PDF document (including Firebase Storage PDF URLs).
 */
export function isPdfUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const decodedPath = decodeURIComponent(parsed.pathname).toLowerCase();
    if (decodedPath.endsWith('.pdf')) return true;
    const format = parsed.searchParams.get('format')?.toLowerCase();
    if (format === 'pdf') return true;
  } catch {
    if (/\.pdf(?:$|[?#])/i.test(trimmed)) return true;
  }
  return false;
}

/**
 * Verifies whether a URL is a genuine file download link (PDF, archive, doc, or explicit download endpoint)
 * vs. an external HTML paper-library/portal page.
 */
export function isDirectDownloadUrl(url?: string): boolean {
  if (!url) return false;
  if (isPdfUrl(url)) return true;
  const trimmed = url.trim().toLowerCase();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const decodedPath = decodeURIComponent(parsed.pathname).toLowerCase();
    if (/\.(zip|doc|docx|xls|xlsx|ppt|pptx|csv|txt)$/.test(decodedPath)) return true;
    if (parsed.searchParams.get('alt') === 'media' && /\.(pdf|zip|doc|docx)/.test(decodedPath)) return true;
    if (parsed.searchParams.get('download') === '1' || parsed.searchParams.get('download') === 'true') return true;
  } catch {
    if (/\.(zip|doc|docx)(?:$|[?#])/i.test(trimmed)) return true;
  }
  return false;
}

/**
 * Extracts a safe filename from a PDF URL without query parameters.
 */
export function extractSafeFileName(url?: string): string {
  if (!url) return 'document.pdf';
  try {
    const parsed = new URL(url);
    const decodedPath = decodeURIComponent(parsed.pathname);
    const segments = decodedPath.split('/').filter(Boolean);
    const last = segments[segments.length - 1] || 'document.pdf';
    return sanitizeAnalyticsString(last, 80) || 'document.pdf';
  } catch {
    return 'document.pdf';
  }
}

/**
 * Determines whether analytics can fire for the current browser state and route.
 */
function canTrackNow(overridePath?: string): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.gtag !== 'function') return false;

  const currentPath = overridePath ?? window.location.pathname;
  if (isExcludedAnalyticsRoute(currentPath)) {
    window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
    return false;
  }

  const consent = getCookieConsent();
  if (consent !== 'accepted') {
    window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
    return false;
  }

  window[`ga-disable-${GA_MEASUREMENT_ID}`] = false;
  ensureGaConfigured();
  return true;
}

/**
 * Safe wrapper around window.gtag('event', ...).
 */
export function trackEvent(
  eventName: string,
  params: Record<string, string | number | boolean | undefined> = {}
): void {
  if (!canTrackNow()) return;

  const cleanParams: Record<string, string | number | boolean> = {};
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === '') continue;
    if (typeof val === 'string') {
      const maxLen = key === 'link_url' || key === 'page_location' ? 240 : 120;
      const sanitized = sanitizeAnalyticsString(val, maxLen);
      if (sanitized) cleanParams[key] = sanitized;
    } else if (typeof val === 'number' || typeof val === 'boolean') {
      cleanParams[key] = val;
    }
  }

  try {
    window.gtag!('event', eventName, cleanParams);
  } catch {
    // Never break application flow on analytics error
  }
}

/**
 * Infers a clean page category label from the route path for GA4 content grouping.
 */
export function getPageCategory(pathname: string): string {
  const clean = (pathname || '/').replace(/^\/+/, '').replace(/\/+$/, '').toLowerCase();
  if (!clean || clean === 'home') return 'home';
  if (clean.startsWith('job/') || clean.startsWith('post/')) return 'job_detail';
  if (clean.startsWith('category/')) return 'category';
  if (clean.startsWith('tag/')) return 'tag';
  if (clean === 'jobs') return 'jobs_list';
  if (clean === 'admit-cards') return 'admit_cards';
  if (clean === 'results') return 'results';
  if (clean === 'answer-keys') return 'answer_keys';
  if (clean === 'admissions') return 'admissions';
  if (clean === 'mp-jobs') return 'mp_jobs';
  if (clean === 'central-jobs') return 'central_jobs';
  if (clean === 'exam-calendar') return 'exam_calendar';
  if (clean === 'categories') return 'categories_hub';
  if (clean === 'search') return 'search';
  if (clean === 'saved-jobs') return 'saved_jobs';
  if (['about', 'contact', 'privacy-policy', 'terms', 'terms-and-conditions', 'disclaimer', 'advertisement', 'sitemap'].includes(clean)) {
    return 'static_page';
  }
  return 'other';
}

/**
 * Sends a single deduplicated SPA page_view hit for public routes only.
 * Blocks placeholder "Loading…" titles, prevents duplicate hits during React re-renders
 * or data loads, preserves safe UTM/AI Assistant attribution params on page_location,
 * and excludes admin/authentication routes.
 */
export function trackPageView(pathname: string, search = '', pageTitle?: string): void {
  if (typeof window === 'undefined') return;

  if (isExcludedAnalyticsRoute(pathname)) {
    window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
    resetPageViewDedupe();
    return;
  }

  if (!canTrackNow(pathname)) return;

  const rawTitle = (pageTitle || document.title || '').trim();
  if (isPlaceholderPageTitle(rawTitle, pathname)) {
    return;
  }

  const pagePath = sanitizePagePath(pathname, search);

  // Deduplicate identical consecutive page views (React StrictMode, posts reload, SEOHead re-renders)
  if (pagePath === lastTrackedPageKey) {
    return;
  }
  lastTrackedPageKey = pagePath;
  lastTrackedPageTs = Date.now();

  const title = sanitizeAnalyticsString(rawTitle || 'MP Exam Update', 120);
  const origin = window.location.origin;
  const pageLocation = sanitizePageLocation(origin, pathname, search);

  try {
    window.gtag!('set', {
      page_title: title,
      page_path: pagePath,
      page_location: pageLocation
    });
    window.gtag!('event', 'page_view', {
      page_title: title,
      page_path: pagePath,
      page_location: pageLocation,
      content_group: getPageCategory(pathname),
      device_category: getDeviceCategory()
    });
  } catch {
    // Non-blocking
  }
}

export type JobActionLocation =
  | 'job_detail_top_cta'
  | 'job_detail_links_table'
  | 'job_detail_sidebar_cta'
  | 'job_detail_mobile_sticky'
  | 'job_detail_content'
  | 'job_detail_resources'
  | 'home_resources'
  | 'job_card';

/**
 * 1. Job detail view event -> `job_detail_view`
 */
export function trackJobDetailView(
  post: Post,
  categorySlug: string,
  isExpired: boolean
): void {
  const key = post.id || post.slug;
  if (!key) return;
  if (shouldSkipDuplicateEvent(`job_detail_view:${key}`, 3000)) return;

  trackEvent('job_detail_view', {
    ...buildPostEventParams(post, categorySlug, 'job_detail_view'),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    is_expired: isExpired
  });
}

/**
 * 2. Apply Online / official apply link click -> `apply_link_click` (NOT a completed application)
 */
export function trackApplyLinkClick(
  post: Post,
  url: string,
  clickLocation: JobActionLocation,
  linkLabel = 'Apply Online'
): void {
  const targetUrl = url || post.applyLink;
  if (!targetUrl) return;
  if (shouldSkipDuplicateEvent(`apply_link_click:${post.slug}:${targetUrl}`)) return;

  trackEvent('apply_link_click', {
    ...buildPostEventParams(post, undefined, clickLocation, targetUrl),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    link_label: linkLabel
  });
}

/**
 * Backwards-compatible alias that emits `apply_link_click` (single event, no duplicate).
 */
export function trackApplyOnlineClick(
  post: Post,
  clickLocation: JobActionLocation
): void {
  trackApplyLinkClick(post, post.applyLink, clickLocation, 'Apply Online');
}

/**
 * 3. Admit card download/open link click -> `admit_card_click`
 */
export function trackAdmitCardClick(
  post: Post,
  url: string,
  clickLocation: JobActionLocation,
  linkLabel = 'Download Admit Card'
): void {
  if (!url) return;
  if (shouldSkipDuplicateEvent(`admit_card_click:${post.slug}:${url}`)) return;

  trackEvent('admit_card_click', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    link_label: linkLabel
  });
}

/**
 * 4. Result link click -> `result_click`
 */
export function trackResultClick(
  post: Post,
  url: string,
  clickLocation: JobActionLocation,
  linkLabel = 'Check Result'
): void {
  if (!url) return;
  if (shouldSkipDuplicateEvent(`result_click:${post.slug}:${url}`)) return;

  trackEvent('result_click', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    link_label: linkLabel
  });
}

/**
 * 5. Answer key link click -> `answer_key_click`
 */
export function trackAnswerKeyClick(
  post: Post,
  url: string,
  clickLocation: JobActionLocation,
  linkLabel = 'Download Answer Key'
): void {
  if (!url) return;
  if (shouldSkipDuplicateEvent(`answer_key_click:${post.slug}:${url}`)) return;

  trackEvent('answer_key_click', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    link_label: linkLabel
  });
}

/**
 * 6A. Previous Year Paper external paper-library / portal visit -> `pyq_resource_click`
 * Used when the link is NOT a verified direct PDF/file download URL.
 */
export function trackPyqResourceClick(
  post: Post,
  url: string,
  clickLocation: JobActionLocation,
  linkLabel = 'Open PYQ Portal'
): void {
  if (!url) return;
  if (shouldSkipDuplicateEvent(`pyq_resource_click:${post.slug}:${url}`)) return;

  trackEvent('pyq_resource_click', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    link_label: linkLabel,
    resource_type: 'external_paper_portal',
    is_pdf: false
  });
}

/**
 * 6B. Previous Year Paper verified download link click -> `pyq_download`
 * - Only fires for verified PDF / direct download URLs.
 * - Routes plain external paper-library / portal URLs to `pyq_resource_click`.
 * - Explicitly marks `download_status: 'initiated'` (never claims a completed download without confirmation).
 */
export function trackPyqDownload(
  post: Post,
  url: string,
  clickLocation: JobActionLocation,
  linkLabel = 'Download PYQ PDF'
): void {
  if (!url) return;

  if (!isDirectDownloadUrl(url)) {
    trackPyqResourceClick(post, url, clickLocation, linkLabel);
    return;
  }

  if (shouldSkipDuplicateEvent(`pyq_download:${post.slug}:${url}`)) return;

  trackEvent('pyq_download', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    file_name: extractSafeFileName(url),
    link_label: linkLabel,
    document_type: 'previous_year_paper',
    download_status: 'initiated',
    is_pdf: isPdfUrl(url)
  });
}

/**
 * 7. Official notification PDF / document link click.
 * Emits a SINGLE event per click:
 * - For `previous_paper` posts: emits `pyq_download` (verified download link) or `pyq_resource_click` (portal link)
 * - For all other posts: emits `official_notification_click` (eliminates duplicate pdf_download + notification_pdf_click overlap)
 */
export function trackNotificationPdfClick(
  post: Post,
  url: string,
  clickLocation: JobActionLocation,
  linkLabel = 'Official Notification PDF'
): void {
  if (!url) return;

  if (post.postType === 'previous_paper') {
    trackPyqDownload(post, url, clickLocation, linkLabel);
    return;
  }

  if (shouldSkipDuplicateEvent(`official_notification_click:${post.slug}:${url}`)) return;

  const isDownload = isDirectDownloadUrl(url);
  trackEvent('official_notification_click', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    link_type: isPdfUrl(url) ? 'notification_pdf' : 'notification_link',
    file_name: isDownload ? extractSafeFileName(url) : undefined,
    download_status: isDownload ? 'initiated' : undefined,
    is_pdf: isPdfUrl(url),
    link_label: linkLabel
  });
}

/**
 * 8. Official Portal / Website link click (routes specialized types to their dedicated events)
 */
export function trackOfficialNotificationClick(
  post: Post,
  url: string,
  linkType: 'notification' | 'official_website' | 'admit_card' | 'result' | 'answer_key',
  clickLocation: JobActionLocation,
  linkLabel?: string
): void {
  if (!url) return;
  if (linkType === 'admit_card') {
    trackAdmitCardClick(post, url, clickLocation, linkLabel || 'Download Admit Card');
    return;
  }
  if (linkType === 'result') {
    trackResultClick(post, url, clickLocation, linkLabel || 'Check Result');
    return;
  }
  if (linkType === 'answer_key') {
    trackAnswerKeyClick(post, url, clickLocation, linkLabel || 'Download Answer Key');
    return;
  }
  if (linkType === 'notification') {
    trackNotificationPdfClick(post, url, clickLocation, linkLabel || 'Official Notification PDF');
    return;
  }

  if (shouldSkipDuplicateEvent(`official_website:${post.slug}:${url}`)) return;
  trackEvent('official_notification_click', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    link_type: linkType,
    link_label: linkLabel || 'Official Website'
  });
}

/**
 * 9. Inline/content PDF download click -> `pdf_download`
 * - Routes PYQ posts to `pyq_download` (verified download) or `pyq_resource_click` (portal)
 * - Explicitly marks `download_status: 'initiated'` (does not claim completion).
 */
export function trackPdfDownload(
  post: Post,
  url: string,
  documentType: 'official_notification' | 'content_pdf' | 'admit_card_pdf' | 'answer_key_pdf' | 'result_pdf',
  clickLocation: JobActionLocation
): void {
  if (!url) return;

  if (post.postType === 'previous_paper') {
    trackPyqDownload(post, url, clickLocation, 'PYQ Content PDF');
    return;
  }

  if (!isDirectDownloadUrl(url)) return;
  if (shouldSkipDuplicateEvent(`pdf_download:${post.slug}:${url}`)) return;

  trackEvent('pdf_download', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    document_type: documentType,
    download_status: 'initiated',
    file_name: extractSafeFileName(url)
  });
}

/**
 * Helper for notification PDF links.
 */
export function trackNotificationOrPdfClick(
  post: Post,
  url: string,
  clickLocation: JobActionLocation,
  linkLabel = 'Official Notification PDF'
): void {
  if (!url) return;
  trackNotificationPdfClick(post, url, clickLocation, linkLabel);
}

/**
 * 10. OMRWallah referral click -> `omrwallah_referral`
 */
export function trackOmrWallahReferral(
  clickLocation: JobActionLocation,
  url = 'https://omrwallah.in/',
  post?: Post
): void {
  if (shouldSkipDuplicateEvent(`omrwallah_referral:${clickLocation}:${post?.slug || 'global'}`)) return;

  const pageCtx = getCurrentPageContext();
  trackEvent('omrwallah_referral', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post?.slug || pageCtx.page_slug,
    page_title: post ? (post.titleHindi || post.title) : pageCtx.page_title,
    link_label: 'OMRWallah'
  });
}

/**
 * 11. TypingWallah referral click -> `typingwallah_referral`
 */
export function trackTypingWallahReferral(
  clickLocation: JobActionLocation,
  url = 'https://typingwallah.co.in/',
  post?: Post
): void {
  if (shouldSkipDuplicateEvent(`typingwallah_referral:${clickLocation}:${post?.slug || 'global'}`)) return;

  const pageCtx = getCurrentPageContext();
  trackEvent('typingwallah_referral', {
    ...buildPostEventParams(post, undefined, clickLocation, url),
    page_slug: post?.slug || pageCtx.page_slug,
    page_title: post ? (post.titleHindi || post.title) : pageCtx.page_title,
    link_label: 'TypingWallah'
  });
}

/**
 * 12. Job card / job title click that opens a job detail page -> `job_card_click`
 */
export function trackJobCardClick(
  post: Post,
  clickLocation:
    | 'job_card'
    | 'quick_table_card'
    | 'home_featured'
    | 'home_closing_soon'
    | 'home_exam_calendar'
    | 'home_answer_keys'
    | 'home_syllabus'
    | 'job_detail_prev_next'
    | 'search_modal_result'
    | 'not_found_latest'
): void {
  if (!post?.slug && !post?.id) return;
  const slug = post.slug || post.id;
  if (shouldSkipDuplicateEvent(`job_card_click:${slug}:${clickLocation}`)) return;

  const pageCtx = getCurrentPageContext();
  const label = post.titleHindi || post.title || slug;

  trackEvent('job_card_click', {
    ...buildPostEventParams(post, undefined, clickLocation),
    page_slug: pageCtx.page_slug,
    page_title: pageCtx.page_title,
    link_url: `/job/${slug}`,
    link_label: label
  });
}

/**
 * 13. Website search event (GA4 recommended `search` event)
 */
export function trackSiteSearch(
  rawTerm: string,
  searchLocation: 'search_modal' | 'hero_search' | 'hero_trending_chip' | 'jobs_filter' | 'not_found_search',
  resultsCount?: number,
  filterType?: string
): void {
  const cleanTerm = sanitizeAnalyticsString(rawTerm, 80);
  if (!cleanTerm || cleanTerm.length < 2 || cleanTerm === '[redacted]') return;

  const key = `${searchLocation}:${cleanTerm.toLowerCase()}:${filterType || 'all'}`;
  const now = Date.now();
  if (key === lastTrackedSearchKey && now - lastTrackedSearchTs < 2500) {
    return;
  }
  lastTrackedSearchKey = key;
  lastTrackedSearchTs = now;

  const pageCtx = getCurrentPageContext();
  trackEvent('search', {
    page_slug: pageCtx.page_slug,
    page_title: pageCtx.page_title,
    search_term: cleanTerm,
    search_location: searchLocation,
    button_location: searchLocation,
    device_category: getDeviceCategory(),
    results_count: typeof resultsCount === 'number' ? resultsCount : undefined,
    filter_type: filterType && filterType !== 'all' ? filterType : undefined
  });
}

/**
 * 14. Explicit search submission event -> `search_submit`
 */
export function trackSearchSubmit(
  rawTerm: string,
  searchLocation: 'search_modal' | 'hero_search' | 'hero_trending_chip' | 'jobs_filter' | 'not_found_search',
  resultsCount?: number,
  filterType?: string
): void {
  const cleanTerm = sanitizeAnalyticsString(rawTerm, 80);
  if (!cleanTerm || cleanTerm.length < 1 || cleanTerm === '[redacted]') return;

  const key = `${searchLocation}:${cleanTerm.toLowerCase()}:${filterType || 'all'}`;
  const now = Date.now();
  if (key === lastTrackedSearchSubmitKey && now - lastTrackedSearchSubmitTs < 1500) {
    return;
  }
  lastTrackedSearchSubmitKey = key;
  lastTrackedSearchSubmitTs = now;

  const pageCtx = getCurrentPageContext();
  trackEvent('search_submit', {
    page_slug: pageCtx.page_slug,
    page_title: pageCtx.page_title,
    search_term: cleanTerm,
    search_location: searchLocation,
    button_location: searchLocation,
    device_category: getDeviceCategory(),
    link_label: cleanTerm,
    results_count: typeof resultsCount === 'number' ? resultsCount : undefined,
    filter_type: filterType && filterType !== 'all' ? filterType : undefined
  });
}

/**
 * 15. Category/board/attribute filter selection -> `filter_click`
 */
export function trackFilterClick(
  filterType: 'scope' | 'category' | 'post_type' | 'qualification' | 'status' | 'deadline' | 'sort' | 'board_tab' | 'department' | 'reset',
  filterValue: string,
  filterLabel: string,
  clickLocation: 'jobs_filter' | 'search_modal' | 'home_board_tabs' | 'home_departments' | 'home_qualifications',
  linkUrl?: string
): void {
  if (!filterValue) return;
  if (shouldSkipDuplicateEvent(`filter_click:${filterType}:${filterValue}:${clickLocation}`, 300)) return;

  const pageCtx = getCurrentPageContext();
  trackEvent('filter_click', {
    page_slug: pageCtx.page_slug,
    page_title: pageCtx.page_title,
    filter_type: filterType,
    filter_value: filterValue,
    filter_label: filterLabel || filterValue,
    link_label: filterLabel || filterValue,
    link_url: linkUrl ? sanitizeLinkUrl(linkUrl) : undefined,
    click_location: clickLocation,
    button_location: clickLocation,
    device_category: getDeviceCategory()
  });
}

/**
 * 16. Category click event -> `category_click`
 */
export function trackCategoryClick(
  categorySlug: string,
  categoryName: string,
  clickLocation:
    | 'home_quick_grid'
    | 'home_section_link'
    | 'header_nav'
    | 'footer_nav'
    | 'categories_hub'
    | 'sidebar_links'
    | 'sidebar_filter'
    | 'job_detail_badge'
    | 'job_detail_explore'
): void {
  if (!categorySlug) return;
  if (shouldSkipDuplicateEvent(`category_click:${categorySlug}:${clickLocation}`, 300)) return;

  const pageCtx = getCurrentPageContext();
  trackEvent('category_click', {
    page_slug: pageCtx.page_slug,
    page_title: pageCtx.page_title,
    category: categorySlug,
    category_slug: categorySlug,
    category_name: categoryName || categorySlug,
    link_label: categoryName || categorySlug,
    click_location: clickLocation,
    button_location: clickLocation,
    device_category: getDeviceCategory()
  });
}

/**
 * 17. Job share event -> GA4 recommended `share` event
 */
export function trackJobShare(
  method: 'whatsapp' | 'telegram' | 'facebook' | 'copy_link' | 'native_share',
  jobTitle: string,
  jobSlug: string,
  post?: Post
): void {
  if (shouldSkipDuplicateEvent(`share:${method}:${jobSlug}`, 400)) return;

  trackEvent('share', {
    ...buildPostEventParams(post, undefined, 'share_buttons'),
    method,
    content_type: post?.postType || 'job_post',
    item_id: jobSlug,
    job_title: jobTitle
  });
}

/**
 * 18. Bookmark action event -> `job_bookmark`
 */
export function trackJobBookmark(
  action: 'add' | 'remove' | 'clear_all',
  clickLocation: 'job_detail' | 'job_card' | 'saved_jobs_page',
  post?: Post,
  removedCount?: number
): void {
  if (shouldSkipDuplicateEvent(`job_bookmark:${action}:${post?.slug || 'all'}:${clickLocation}`, 300)) return;

  trackEvent('job_bookmark', {
    ...buildPostEventParams(post, undefined, clickLocation),
    bookmark_action: action,
    removed_count: typeof removedCount === 'number' ? removedCount : undefined
  });
}
