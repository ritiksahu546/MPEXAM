import { Post, Category } from '../types';

export const DEFAULT_BASE_URL = 'https://www.mpexamupdates.in';

/**
 * Normalizes any URL or path to the strict www canonical production domain:
 * https://www.mpexamupdates.in
 */
export function normalizeCanonicalUrl(rawUrl?: string | null, baseUrl: string = DEFAULT_BASE_URL): string {
  const cleanBase = baseUrl.replace(/^https?:\/\/(www\.)?mpexamupdates\.in/i, DEFAULT_BASE_URL).replace(/\/+$/, '');
  if (!rawUrl) return `${cleanBase}/`;

  let cleaned = String(rawUrl).trim();
  // Strip hash and query parameters
  cleaned = cleaned.split('#')[0].split('?')[0].trim();

  // Force https://www.mpexamupdates.in (www canonical)
  cleaned = cleaned.replace(/^https?:\/\/(www\.)?mpexamupdates\.in/i, DEFAULT_BASE_URL);

  // If relative path, prepend cleanBase
  if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
    const rel = cleaned.replace(/^\/+/, '');
    cleaned = rel ? `${cleanBase}/${rel}` : `${cleanBase}/`;
  }

  // Normalize legacy category paths
  cleaned = cleaned.replace(/\/category\/central-government-jobs(\/|$)/i, '/category/central-jobs');
  cleaned = cleaned.replace(/\/category\/scheme(\/|$)/i, '/category/sarkari-yojana');
  cleaned = cleaned.replace(/\/category\/govt-schemes(\/|$)/i, '/category/sarkari-yojana');
  cleaned = cleaned.replace(/\/category\/mp-govt-jobs(\/|$)/i, '/category/sarkari-naukri');

  // Keep trailing slash ONLY for root domain
  if (/^https?:\/\/[^/]+\/?$/i.test(cleaned)) {
    return `${cleaned.replace(/\/+$/, '')}/`;
  }

  return cleaned.replace(/\/+$/, '');
}

/**
 * Normalizes an image URL for Open Graph / Twitter / Schema without stripping query parameters
 * (so signed URLs such as Firebase Storage `?alt=media&token=...` remain valid).
 */
export function normalizeImageUrl(rawUrl?: string | null, baseUrl: string = DEFAULT_BASE_URL): string {
  const cleanBase = baseUrl.replace(/^https?:\/\/(www\.)?mpexamupdates\.in/i, DEFAULT_BASE_URL).replace(/\/+$/, '');
  const trimmed = String(rawUrl || '').trim();
  const withoutQuery = trimmed.split('?')[0].split('#')[0].toLowerCase();
  if (!trimmed || trimmed.startsWith('data:') || withoutQuery.endsWith('.svg')) {
    return `${cleanBase}/og-banner.png`;
  }
  if (/^https?:\/\/(www\.)?mpexamupdates\.in/i.test(trimmed)) {
    return trimmed.replace(/^https?:\/\/(www\.)?mpexamupdates\.in/i, cleanBase);
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  const rel = trimmed.replace(/^\/+/, '');
  return `${cleanBase}/${rel}`;
}

/**
 * Escapes XML special characters for safe inclusion in XML elements.
 */
export function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Safely formats any valid date string or Date object to YYYY-MM-DD for sitemaps.org standard.
 * Returns undefined if date is missing, empty, or invalid.
 * Strictly avoids fallback to today's date so search engines are not fed false modification times.
 */
export function formatDateToYMD(dateInput?: string | null): string | undefined {
  if (!dateInput) return undefined;
  const trimmed = String(dateInput).trim();
  if (!trimmed) return undefined;

  // If already in YYYY-MM-DD format
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const year = parseInt(trimmed.slice(0, 4), 10);
    if (year >= 2000 && year <= 2099) return trimmed;
  }

  // If ISO 8601 string starting with YYYY-MM-DD (e.g. 2026-09-09T14:32:00.000Z)
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const ymd = trimmed.slice(0, 10);
    const year = parseInt(ymd.slice(0, 4), 10);
    if (year >= 2000 && year <= 2099) return ymd;
  }

  // If DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = parseInt(dmyMatch[3], 10);
    if (year >= 2000 && year <= 2099) {
      return `${year}-${month}-${day}`;
    }
  }

  try {
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      const year = d.getUTCFullYear();
      if (year >= 2000 && year <= 2099) {
        return d.toISOString().split('T')[0];
      }
    }
  } catch {}

  return undefined;
}

/**
 * Normalizes a category slug to its canonical form.
 * Maps legacy or internal IDs ("central-government-jobs", "scheme", "govt-schemes", "mp-govt-jobs")
 * to their canonical public slugs.
 */
export function normalizeCategorySlug(rawSlug?: string | null): string {
  if (!rawSlug) return '';
  const trimmed = String(rawSlug)
    .trim()
    .toLowerCase()
    .replace(/^#\/?/, '')
    .replace(/^category\//, '')
    .replace(/^\/+|\/+$/g, '');

  if (trimmed === 'central-government-jobs') return 'central-jobs';
  if (trimmed === 'scheme' || trimmed === 'govt-schemes') return 'sarkari-yojana';
  if (trimmed === 'mp-govt-jobs') return 'sarkari-naukri';
  if (trimmed === 'mp-teacher') return 'teacher-jobs';
  return trimmed;
}

/**
 * Normalizes a post slug to clean path format.
 */
export function normalizePostSlug(rawSlug?: string | null): string {
  if (!rawSlug) return '';
  return String(rawSlug)
    .trim()
    .replace(/^#\/?/, '')
    .replace(/^(job|post)\//, '')
    .replace(/^\/+|\/+$/g, '');
}

/**
 * Determines whether a post belongs to a category by checking categoryId, slug, name,
 * postType, and department keywords consistently across client UI, prerendering, and sitemap.
 */
export function doesPostMatchCategory(post: Post, cat?: Category | null, rawTargetSlug?: string): boolean {
  const canonicalTarget = normalizeCategorySlug(rawTargetSlug || cat?.slug || cat?.id);
  if (!canonicalTarget) return true;

  const postCatSlug = normalizeCategorySlug(post.category || post.categoryId);
  const postCatIdSlug = normalizeCategorySlug(post.categoryId);

  if (postCatSlug === canonicalTarget || postCatIdSlug === canonicalTarget) {
    return true;
  }

  if (cat) {
    if (post.categoryId === cat.id || post.category === cat.id) return true;
    if (cat.nameEnglish && (post.categoryName?.toLowerCase() === cat.nameEnglish.toLowerCase() || post.category?.toLowerCase() === cat.nameEnglish.toLowerCase())) {
      return true;
    }
    if (cat.nameHindi && (post.categoryName === cat.nameHindi || post.category === cat.nameHindi)) {
      return true;
    }
  }

  // Match vertical category hubs with their corresponding postTypes and exact department signals
  const combinedText = `${post.slug || ''} ${post.title || ''} ${post.titleHindi || ''} ${post.organization || ''} ${post.categoryName || ''} ${(post.tags || []).join(' ')}`.toLowerCase();

  switch (canonicalTarget) {
    case 'admit-card':
      return post.postType === 'admit_card' || postCatIdSlug === 'admit-card' || Boolean(post.admitCardLink);
    case 'results':
      return post.postType === 'result' || postCatIdSlug === 'results' || Boolean(post.resultLink);
    case 'answer-key':
      return post.postType === 'answer_key' || postCatIdSlug === 'answer-key' || Boolean(post.answerKeyLink);
    case 'syllabus':
      return post.postType === 'syllabus' || postCatIdSlug === 'syllabus';
    case 'previous-papers':
      return post.postType === 'previous_paper' || postCatIdSlug === 'previous-papers' || combinedText.includes('previous paper') || combinedText.includes('प्रश्न पत्र');
    case 'sarkari-yojana':
      return post.postType === 'scheme' || postCatIdSlug === 'sarkari-yojana' || combinedText.includes('yojana') || combinedText.includes('योजना');
    case 'sarkari-naukri': {
      // MP State Govt Jobs (exclude central-only SSC/RRB/UPSC/Banking/Exam-Calendar posts)
      const isCentralOrOther =
        postCatIdSlug === 'central-jobs' ||
        postCatIdSlug === 'exam-calendar' ||
        /\b(ssc|rrb|upsc|sbi|ibps|sidbi|rbi)\b/i.test(combinedText) ||
        combinedText.includes('railway') ||
        combinedText.includes('रेलवे') ||
        combinedText.includes('union public service');
      return post.postType === 'job' && !isCentralOrOther;
    }
    case 'exam-calendar':
      return (
        postCatIdSlug === 'exam-calendar' ||
        combinedText.includes('exam calendar') ||
        combinedText.includes('परीक्षा कैलेंडर') ||
        combinedText.includes('exam-calendar')
      );
    case 'mp-police': {
      const isCentralPolice =
        combinedText.includes('delhi police') ||
        combinedText.includes('capf') ||
        /\bssc\b/i.test(combinedText);
      if (isCentralPolice) return false;
      return (
        combinedText.includes('mp police') ||
        combinedText.includes('एमपी पुलिस') ||
        combinedText.includes('मध्य प्रदेश पुलिस') ||
        combinedText.includes('police') ||
        combinedText.includes('पुलिस') ||
        combinedText.includes('subedar') ||
        combinedText.includes('constable')
      );
    }
    case 'mppsc':
      return combinedText.includes('mppsc') || combinedText.includes('मध्य प्रदेश लोक सेवा आयोग');
    case 'mpesb':
      return combinedText.includes('mpesb') || combinedText.includes('vyapam') || combinedText.includes('व्यापम') || combinedText.includes('कर्मचारी चयन मंडल');
    case 'teacher-jobs':
      return (
        combinedText.includes('teacher') ||
        combinedText.includes('शिक्षक') ||
        /\b(tet|mptet|ctet)\b/i.test(combinedText) ||
        /वर्ग[\s-]*[123१२३]/.test(combinedText)
      );
    case 'patwari':
      return combinedText.includes('patwari') || combinedText.includes('पटवारी') || combinedText.includes('राजस्व निरीक्षक');
    case 'panchayat':
      return combinedText.includes('panchayat') || combinedText.includes('पंचायत') || combinedText.includes('ग्रामीण विकास');
    case 'central-jobs': {
      if (post.postType !== 'job' || postCatIdSlug === 'exam-calendar') return false;
      return (
        /\b(ssc|rrb|upsc|sbi|ibps|sidbi|rbi)\b/i.test(combinedText) ||
        combinedText.includes('रेलवे') ||
        combinedText.includes('railway') ||
        combinedText.includes('central') ||
        combinedText.includes('केंद्र')
      );
    }
    default:
      return false;
  }
}

export interface SitemapUrlEntry {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
}

/**
 * Generates valid Sitemaps.org XML containing all indexable public URLs.
 * Strict rules:
 * 1. Clean path-based URLs only (NO hash '#' symbols)
 * 2. Only published posts (NO drafts/archived/deleted)
 * 3. Exact canonical www domain: https://www.mpexamupdates.in
 * 4. Real lastmod dates from posts/updates (omitted if unknown; NO fake today's date)
 * 5. Deduplicates categories by canonical slug and maps "central-government-jobs" -> "central-jobs"
 * 6. Guarantees no duplicate <loc> entries
 * 7. XML safety escaping on all values
 */
export function generateSitemapXml(
  posts: Post[] = [],
  categories: Category[] = [],
  baseUrl: string = DEFAULT_BASE_URL
): string {
  const normalizedBaseUrl = baseUrl
    .replace(/^https?:\/\/(www\.)?mpexamupdates\.in/i, DEFAULT_BASE_URL)
    .replace(/\/+$/, '');

  // 1. Filter only published posts with a valid slug
  const publishedPosts = posts.filter(
    p => p.status === 'published' && p.slug && typeof p.slug === 'string' && p.slug.trim().length > 0
  );

  // Determine latest post update date for dynamic listing pages (ONLY if real dates exist)
  let latestGlobalPostDate: string | undefined = undefined;
  if (publishedPosts.length > 0) {
    const postDates = publishedPosts
      .map(p => formatDateToYMD(p.updatedAt || p.publishedAt || p.createdAt))
      .filter((d): d is string => Boolean(d))
      .sort((a, b) => b.localeCompare(a));
    if (postDates.length > 0) {
      latestGlobalPostDate = postDates[0];
    }
  }

  // Registry to prevent ANY duplicate <loc> entries
  const seenUrls = new Set<string>();
  const urlEntries: SitemapUrlEntry[] = [];

  const addUrlEntry = (entry: SitemapUrlEntry) => {
    if (!entry.loc || typeof entry.loc !== 'string') return;
    const cleanUrl = normalizeCanonicalUrl(entry.loc, normalizedBaseUrl);

    // Strict safety filters
    if (!cleanUrl.startsWith(normalizedBaseUrl)) return;
    if (cleanUrl.includes('#') || cleanUrl.includes('?')) return;
    if (cleanUrl.includes('/admin')) return;
    if (cleanUrl.includes('/reset-password')) return;
    if (cleanUrl.includes('/search')) return;
    if (cleanUrl.includes('/saved-jobs')) return;
    if (cleanUrl.includes('/404')) return;

    if (seenUrls.has(cleanUrl)) return;
    seenUrls.add(cleanUrl);

    urlEntries.push({
      loc: cleanUrl,
      lastmod: formatDateToYMD(entry.lastmod),
      changefreq: entry.changefreq,
      priority: entry.priority
    });
  };

  const admitCardPosts = publishedPosts.filter(p => doesPostMatchCategory(p, null, 'admit-card'));
  const resultPosts = publishedPosts.filter(p => doesPostMatchCategory(p, null, 'results'));
  const answerKeyPosts = publishedPosts.filter(p => doesPostMatchCategory(p, null, 'answer-key'));
  const mpHubPosts = publishedPosts.filter(p => doesPostMatchCategory(p, null, 'sarkari-naukri'));
  const centralHubPosts = publishedPosts.filter(p => doesPostMatchCategory(p, null, 'central-jobs'));
  const calendarHubPosts = publishedPosts.filter(
    p => Boolean((p.examDate || '').trim() || (p.applicationLastDate || '').trim()) || doesPostMatchCategory(p, null, 'exam-calendar')
  );

  const getLatestDateForPosts = (list: Post[]): string | undefined => {
    const dates = list
      .map(p => formatDateToYMD(p.updatedAt || p.publishedAt || p.createdAt))
      .filter((d): d is string => Boolean(d))
      .sort((a, b) => b.localeCompare(a));
    return dates[0];
  };

  // 2. Core Static & Hub Pages (only include populated exam hubs so sitemap has zero thin/empty pages)
  const staticPages: SitemapUrlEntry[] = [
    { loc: `${normalizedBaseUrl}/`, lastmod: latestGlobalPostDate, changefreq: 'hourly', priority: '1.0' },
    { loc: `${normalizedBaseUrl}/jobs`, lastmod: latestGlobalPostDate, changefreq: 'daily', priority: '0.9' },
    ...(mpHubPosts.length > 0
      ? [{ loc: `${normalizedBaseUrl}/mp-jobs`, lastmod: getLatestDateForPosts(mpHubPosts), changefreq: 'daily', priority: '0.8' }]
      : []),
    ...(centralHubPosts.length > 0
      ? [{ loc: `${normalizedBaseUrl}/central-jobs`, lastmod: getLatestDateForPosts(centralHubPosts), changefreq: 'daily', priority: '0.8' }]
      : []),
    ...(admitCardPosts.length > 0
      ? [{ loc: `${normalizedBaseUrl}/admit-cards`, lastmod: getLatestDateForPosts(admitCardPosts), changefreq: 'daily', priority: '0.9' }]
      : []),
    ...(resultPosts.length > 0
      ? [{ loc: `${normalizedBaseUrl}/results`, lastmod: getLatestDateForPosts(resultPosts), changefreq: 'daily', priority: '0.9' }]
      : []),
    ...(answerKeyPosts.length > 0
      ? [{ loc: `${normalizedBaseUrl}/answer-keys`, lastmod: getLatestDateForPosts(answerKeyPosts), changefreq: 'daily', priority: '0.8' }]
      : []),
    ...(calendarHubPosts.length > 0
      ? [{ loc: `${normalizedBaseUrl}/exam-calendar`, lastmod: getLatestDateForPosts(calendarHubPosts), changefreq: 'weekly', priority: '0.8' }]
      : []),
    { loc: `${normalizedBaseUrl}/categories`, lastmod: latestGlobalPostDate, changefreq: 'weekly', priority: '0.8' },
    { loc: `${normalizedBaseUrl}/about`, lastmod: '2026-11-26', changefreq: 'monthly', priority: '0.6' },
    { loc: `${normalizedBaseUrl}/contact`, lastmod: '2026-03-01', changefreq: 'monthly', priority: '0.6' },
    { loc: `${normalizedBaseUrl}/terms`, lastmod: '2026-12-24', changefreq: 'monthly', priority: '0.6' }
  ];

  for (const page of staticPages) {
    addUrlEntry(page);
  }

  // 3. Category Pages - Deduplicated by canonical slug, excluding duplicate hub aliases & empty categories
  const HUB_ALIAS_CATEGORY_SLUGS = new Set(['admit-card', 'results', 'answer-key']);
  const canonicalCategoriesMap = new Map<string, { category: Category; posts: Post[] }>();

  for (const cat of categories) {
    if (!cat || !cat.slug || (cat as Category & { active?: boolean }).active === false) continue;
    const canonicalSlug = normalizeCategorySlug(cat.slug);
    if (!canonicalSlug || HUB_ALIAS_CATEGORY_SLUGS.has(canonicalSlug)) continue;

    const catPosts = publishedPosts.filter(p => doesPostMatchCategory(p, cat, canonicalSlug));

    if (!canonicalCategoriesMap.has(canonicalSlug)) {
      canonicalCategoriesMap.set(canonicalSlug, {
        category: { ...cat, slug: canonicalSlug },
        posts: catPosts
      });
    } else {
      const existing = canonicalCategoriesMap.get(canonicalSlug)!;
      for (const p of catPosts) {
        if (!existing.posts.some(ep => ep.id === p.id)) {
          existing.posts.push(p);
        }
      }
    }
  }

  // Sort canonical categories consistently and include ONLY categories that currently have published posts
  const sortedCanonicalEntries = Array.from(canonicalCategoriesMap.entries()).sort(
    ([slugA, a], [slugB, b]) => (a.category.order || 0) - (b.category.order || 0) || slugA.localeCompare(slugB)
  );

  for (const [canonicalSlug, data] of sortedCanonicalEntries) {
    if (data.posts.length === 0) continue;

    const catLastmod = getLatestDateForPosts(data.posts);

    addUrlEntry({
      loc: `${normalizedBaseUrl}/category/${canonicalSlug}`,
      lastmod: catLastmod,
      changefreq: 'daily',
      priority: '0.8'
    });
  }

  // 4. Published Job/Post Detail Pages
  for (const post of publishedPosts) {
    const cleanSlug = normalizePostSlug(post.slug);
    if (!cleanSlug) continue;

    const postDate = formatDateToYMD(post.updatedAt || post.publishedAt || post.createdAt);

    addUrlEntry({
      loc: `${normalizedBaseUrl}/job/${cleanSlug}`,
      lastmod: postDate,
      changefreq: 'weekly',
      priority: '0.9'
    });
  }

  // 5. Build XML with XML safety escaping
  const xmlUrls = urlEntries
    .map(entry => {
      const escapedLoc = escapeXml(entry.loc);
      const lines = [
        '  <url>',
        `    <loc>${escapedLoc}</loc>`
      ];
      if (entry.lastmod) {
        lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
      }
      if (entry.changefreq) {
        lines.push(`    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`);
      }
      if (entry.priority) {
        lines.push(`    <priority>${escapeXml(entry.priority)}</priority>`);
      }
      lines.push('  </url>');
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${xmlUrls}
</urlset>`.trim();
}

/**
 * Generates standard robots.txt referencing the production www sitemap.xml.
 */
export function generateRobotsTxt(baseUrl: string = DEFAULT_BASE_URL): string {
  const normalizedBaseUrl = baseUrl
    .replace(/^https?:\/\/(www\.)?mpexamupdates\.in/i, DEFAULT_BASE_URL)
    .replace(/\/+$/, '');
  return `User-agent: *
Allow: /

# Private admin, auth, search & user-specific routes (enforced consistently for all crawlers)
Disallow: /admin
Disallow: /admin/
Disallow: /reset-password
Disallow: /reset-password/
Disallow: /search
Disallow: /saved-jobs

Sitemap: ${normalizedBaseUrl}/sitemap.xml
`.trim();
}
