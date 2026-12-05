import { Post } from '../types';

export const GA_MEASUREMENT_ID = 'G-P5KNLHEMJS';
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

const EXCLUDED_ROUTE_PREFIXES = ['/admin', '/reset-password'];

// Deduplication state to avoid duplicate hits in React StrictMode or rapid re-renders/clicks
let lastTrackedPageKey = '';
let lastTrackedPageTs = 0;
let lastTrackedSearchKey = '';
let lastTrackedSearchTs = 0;
let lastTrackedSearchSubmitKey = '';
let lastTrackedSearchSubmitTs = 0;
const recentEventTimestamps = new Map<string, number>();

function shouldSkipDuplicateEvent(dedupKey: string, windowMs = 400): boolean {
  const now = Date.now();
  const prev = recentEventTimestamps.get(dedupKey);
  if (prev !== undefined && now - prev < windowMs) {
    return true;
  }
  recentEventTimestamps.set(dedupKey, now);
  if (recentEventTimestamps.size > 100) {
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
 */
export function setCookieConsent(status: 'accepted' | 'declined'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, status);
  } catch {
    // Ignore storage errors
  }

  const isDeclined = status === 'declined';
  const currentExcluded = isExcludedAnalyticsRoute(window.location.pathname);

  window[`ga-disable-${GA_MEASUREMENT_ID}`] = isDeclined || currentExcluded;

  if (typeof window.gtag === 'function') {
    window.gtag('consent', 'update', {
      analytics_storage: isDeclined ? 'denied' : 'granted',
      ad_storage: status === 'accepted' ? 'granted' : 'denied',
      ad_user_data: status === 'accepted' ? 'granted' : 'denied',
      ad_personalization: status === 'accepted' ? 'granted' : 'denied'
    });

    if (!isDeclined && !currentExcluded) {
      ensureGaConfigured(true);
    }
  }

  if (isDeclined) {
    clearGaCookies();
  }

  window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: status }));
}

/**
 * Opens the cookie consent banner/preferences panel from Footer or Privacy Policy.
 */
export function openCookiePreferences(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_PREFERENCES_EVENT));
}

/**
 * Ensures GA4 config is initialized once on public routes (e.g., if user initially
 * loaded an excluded route or toggled consent back to accepted).
 * Leaves GA4 Enhanced Measurement (scroll, outbound clicks, file downloads) active.
 */
function ensureGaConfigured(allowGoogleSignals = false): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  if (window.__mpGaConfigured) return;

  window.__mpGaConfigured = true;
  window.gtag('config', GA_MEASUREMENT_ID, {
    send_page_view: false,
    anonymize_ip: true,
    allow_google_signals: allowGoogleSignals
  });
}

/**
 * Sanitizes text parameters so PII (emails, phone numbers, Aadhaar/long ID numbers)
 * is NEVER transmitted to Google Analytics.
 */
export function sanitizeAnalyticsString(value: unknown, maxLength = 120): string {
  if (value === null || value === undefined) return '';
  let text = String(value).replace(/\s+/g, ' ').trim();
  if (!text) return '';

  // Redact email addresses
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted]');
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
    const parsed = new URL(trimmed, typeof window !== 'undefined' ? window.location.origin : 'https://www.mpexamupdates.in');
    const clean = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '') || parsed.origin;
    return sanitizeAnalyticsString(clean, 200);
  } catch {
    const noQuery = trimmed.split('#')[0].split('?')[0];
    return sanitizeAnalyticsString(noQuery, 200);
  }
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
 * Sanitizes pathname + search query so sensitive params (oobCode, email, tokens) are never sent.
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
  if (consent === 'declined') {
    window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
    return false;
  }

  window[`ga-disable-${GA_MEASUREMENT_ID}`] = false;
  ensureGaConfigured(consent === 'accepted');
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
      const maxLen = key === 'link_url' || key === 'page_location' ? 200 : 120;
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
  if (['about', 'contact', 'privacy-policy', 'terms-and-conditions', 'disclaimer', 'advertisement', 'sitemap'].includes(clean)) {
    return 'static_page';
  }
  return 'other';
}

/**
 * Sends a single deduplicated SPA page_view hit for public routes only.
 * Also keeps GA4 page context synced for Enhanced Measurement (scroll, outbound clicks, file downloads).
 * Explicitly excludes /admin and /reset-password routes.
 */
export function trackPageView(pathname: string, search = '', pageTitle?: string): void {
  if (typeof window === 'undefined') return;

  if (isExcludedAnalyticsRoute(pathname)) {
    window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
    return;
  }

  if (!canTrackNow(pathname)) return;

  const pagePath = sanitizePagePath(pathname, search);
  const now = Date.now();

  // Prevent duplicate page_view hits from React StrictMode double effects or redundant updates
  if (pagePath === lastTrackedPageKey && now - lastTrackedPageTs < 1500) {
    return;
  }
  lastTrackedPageKey = pagePath;
  lastTrackedPageTs = now;

  const title = sanitizeAnalyticsString(pageTitle || document.title || 'MP Exam Update', 120);
  const origin = window.location.origin;
  const pageLocation = `${origin}${pagePath}`;

  try {
    // Sync current SPA route context so GA4 Enhanced Measurement events (scroll, outbound click, file_download)
    // attach to the active SPA page_path & page_title accurately
    window.gtag!('set', {
      page_title: title,
      page_path: pagePath,
      page_location: pageLocation
    });
    window.gtag!('event', 'page_view', {
      page_title: title,
      page_path: pagePath,
      page_location: pageLocation,
      content_group: getPageCategory(pathname)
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
  | 'job_card';

/**
 * 1. Job detail view event
 */
export function trackJobDetailView(
  post: Post,
  categorySlug: string,
  isExpired: boolean
): void {
  trackEvent('job_detail_view', {
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    job_id: post.id,
    job_slug: post.slug,
    job_title: post.title || post.titleHindi,
    job_category: categorySlug,
    post_type: post.postType || 'job',
    organization: post.organization,
    is_expired: isExpired
  });
}

/**
 * 2. Apply Online / official apply link click -> `apply_link_click`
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
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    job_id: post.id,
    job_slug: post.slug,
    job_title: post.title || post.titleHindi,
    job_category: post.category || post.categoryId,
    organization: post.organization,
    link_url: sanitizeLinkUrl(targetUrl),
    link_domain: extractSafeHostname(targetUrl),
    link_label: linkLabel,
    click_location: clickLocation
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
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    job_id: post.id,
    job_slug: post.slug,
    job_title: post.title || post.titleHindi,
    job_category: post.category || post.categoryId,
    organization: post.organization,
    link_url: sanitizeLinkUrl(url),
    link_domain: extractSafeHostname(url),
    link_label: linkLabel,
    click_location: clickLocation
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
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    job_id: post.id,
    job_slug: post.slug,
    job_title: post.title || post.titleHindi,
    job_category: post.category || post.categoryId,
    organization: post.organization,
    link_url: sanitizeLinkUrl(url),
    link_domain: extractSafeHostname(url),
    link_label: linkLabel,
    click_location: clickLocation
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
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    job_id: post.id,
    job_slug: post.slug,
    job_title: post.title || post.titleHindi,
    job_category: post.category || post.categoryId,
    organization: post.organization,
    link_url: sanitizeLinkUrl(url),
    link_domain: extractSafeHostname(url),
    link_label: linkLabel,
    click_location: clickLocation
  });
}

/**
 * 6. Official notification PDF link click -> `notification_pdf_click` + existing `pdf_download`
 */
export function trackNotificationPdfClick(
  post: Post,
  url: string,
  clickLocation: JobActionLocation,
  linkLabel = 'Official Notification PDF'
): void {
  if (!url) return;
  if (shouldSkipDuplicateEvent(`notification_pdf_click:${post.slug}:${url}`)) return;

  const safeUrl = sanitizeLinkUrl(url);
  const safeDomain = extractSafeHostname(url);
  const fileName = extractSafeFileName(url);

  trackEvent('notification_pdf_click', {
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    job_id: post.id,
    job_slug: post.slug,
    job_title: post.title || post.titleHindi,
    job_category: post.category || post.categoryId,
    organization: post.organization,
    file_name: fileName,
    link_url: safeUrl,
    link_domain: safeDomain,
    link_label: linkLabel,
    click_location: clickLocation
  });

  // Preserve existing `pdf_download` custom event for official notification PDFs
  trackEvent('pdf_download', {
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    job_id: post.id,
    job_slug: post.slug,
    job_title: post.title || post.titleHindi,
    job_category: post.category || post.categoryId,
    organization: post.organization,
    document_type: 'official_notification',
    file_name: fileName,
    link_url: safeUrl,
    link_domain: safeDomain,
    link_label: linkLabel,
    click_location: clickLocation
  });
}

/**
 * 7. Official Portal / Website link click (routes specialized types to their dedicated events)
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
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    job_id: post.id,
    job_slug: post.slug,
    job_title: post.title || post.titleHindi,
    job_category: post.category || post.categoryId,
    organization: post.organization,
    link_type: linkType,
    link_url: sanitizeLinkUrl(url),
    link_domain: extractSafeHostname(url),
    link_label: linkLabel || 'Official Website',
    click_location: clickLocation
  });
}

/**
 * 8. Existing `pdf_download` event (used for inline content PDFs or direct PDF downloads)
 */
export function trackPdfDownload(
  post: Post,
  url: string,
  documentType: 'official_notification' | 'content_pdf' | 'admit_card_pdf' | 'answer_key_pdf' | 'result_pdf',
  clickLocation: JobActionLocation
): void {
  if (!url) return;
  if (shouldSkipDuplicateEvent(`pdf_download:${post.slug}:${url}`)) return;

  trackEvent('pdf_download', {
    page_slug: post.slug,
    page_title: post.titleHindi || post.title,
    job_id: post.id,
    job_slug: post.slug,
    job_title: post.title || post.titleHindi,
    job_category: post.category || post.categoryId,
    organization: post.organization,
    document_type: documentType,
    file_name: extractSafeFileName(url),
    link_url: sanitizeLinkUrl(url),
    link_domain: extractSafeHostname(url),
    click_location: clickLocation
  });
}

/**
 * Helper for notification PDF links: fires `notification_pdf_click` (and preserves `pdf_download`).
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
 * 9. Job card / job title click that opens a job detail page -> `job_card_click`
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
    page_slug: pageCtx.page_slug,
    page_title: pageCtx.page_title,
    job_id: post.id,
    job_slug: slug,
    job_title: post.title || post.titleHindi,
    job_category: post.category || post.categoryId,
    post_type: post.postType || 'job',
    organization: post.organization,
    link_url: `/job/${slug}`,
    link_label: label,
    click_location: clickLocation
  });
}

/**
 * 10. Website search event (keeps GA4 recommended `search` event working)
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
    results_count: typeof resultsCount === 'number' ? resultsCount : undefined,
    filter_type: filterType && filterType !== 'all' ? filterType : undefined
  });
}

/**
 * 11. Explicit search submission event -> `search_submit` (called on actual user submit / chip click)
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
    link_label: cleanTerm,
    results_count: typeof resultsCount === 'number' ? resultsCount : undefined,
    filter_type: filterType && filterType !== 'all' ? filterType : undefined
  });
}

/**
 * 12. Category/board/attribute filter selection -> `filter_click`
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
    click_location: clickLocation
  });
}

/**
 * 13. Category click event (preserved existing event)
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
  const pageCtx = getCurrentPageContext();
  trackEvent('category_click', {
    page_slug: pageCtx.page_slug,
    page_title: pageCtx.page_title,
    category_slug: categorySlug,
    category_name: categoryName || categorySlug,
    link_label: categoryName || categorySlug,
    click_location: clickLocation
  });
}

/**
 * 14. Job share event (GA4 recommended `share` event; not tracked by Enhanced Measurement)
 */
export function trackJobShare(
  method: 'whatsapp' | 'telegram' | 'facebook' | 'copy_link' | 'native_share',
  jobTitle: string,
  jobSlug: string
): void {
  trackEvent('share', {
    method,
    content_type: 'job_post',
    item_id: jobSlug,
    job_title: jobTitle
  });
}

/**
 * 15. Bookmark action event
 */
export function trackJobBookmark(
  action: 'add' | 'remove' | 'clear_all',
  clickLocation: 'job_detail' | 'job_card' | 'saved_jobs_page',
  post?: Post,
  removedCount?: number
): void {
  trackEvent('job_bookmark', {
    bookmark_action: action,
    click_location: clickLocation,
    job_id: post?.id,
    job_slug: post?.slug,
    job_title: post ? (post.title || post.titleHindi) : undefined,
    job_category: post ? (post.category || post.categoryId) : undefined,
    removed_count: typeof removedCount === 'number' ? removedCount : undefined
  });
}
