import { Post, Category } from '../types';
import {
  DEFAULT_BASE_URL,
  normalizeCategorySlug,
  normalizePostSlug,
  normalizeCanonicalUrl,
  normalizeImageUrl,
  doesPostMatchCategory,
  formatDateToYMD
} from '../utils/sitemapGenerator';
import {
  isEligibleJobPosting,
  isNationalJobPost,
  resolveEmploymentType,
  buildJobPostingJsonLd
} from '../utils/jobPostingSchema';
import { getDeadlineInfo, getPostTypeMeta, isCentralGovtPost, isMpGovtPost, nonEmptyRealValue } from '../utils/deadlineStatus';
import { getRelevantRelatedPosts } from '../utils/relatedPosts';

const BASE_URL = DEFAULT_BASE_URL; // https://www.mpexamupdates.in
const INDEX_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

export interface SsrRenderResult {
  statusCode: number;
  redirectLocation?: string;
  robotsTag: string;
  cacheControl: string;
  html: string;
  canonicalUrl: string;
  routeType: string;
}

function stripHtml(html?: string | null): string {
  if (!html) return '';
  return String(html).replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

const ALLOWED_ARTICLE_TAGS = new Set([
  'p', 'br', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u',
  'ul', 'ol', 'li', 'table', 'caption', 'thead', 'tbody', 'tfoot',
  'tr', 'th', 'td', 'a', 'blockquote', 'hr', 'div', 'span'
]);

const VOID_ARTICLE_TAGS = new Set(['br', 'hr']);

const ALLOWED_TABLE_SCOPES = new Set(['col', 'row', 'colgroup', 'rowgroup']);

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);?/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function sanitizeArticleHref(rawHref: string): string {
  // Decode up to 2 passes to catch obfuscated schemes like &#106;avascript: or &amp;#x6a;avascript:
  const decoded = decodeHtmlEntities(decodeHtmlEntities(rawHref)).trim();
  if (!decoded) return '';
  // Reject control characters and dangerous schemes (javascript:, data:, vbscript:)
  if (/[\u0000-\u001f\u007f]/.test(decoded)) return '';
  const compact = decoded.replace(/\s+/g, '').toLowerCase();
  if (
    compact.startsWith('javascript:') ||
    compact.startsWith('data:') ||
    compact.startsWith('vbscript:')
  ) {
    return '';
  }
  if (
    decoded.startsWith('/') ||
    decoded.startsWith('#') ||
    /^https?:\/\//i.test(decoded) ||
    /^mailto:/i.test(decoded)
  ) {
    return decoded;
  }
  return '';
}

function extractAttrValue(attrs: string, name: string): string | null {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`, 'i');
  const m = attrs.match(re);
  if (!m) return null;
  return (m[1] ?? m[2] ?? m[3] ?? '').trim();
}

function escapeStrayAngleBrackets(text: string): string {
  return text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

interface OpenTagEntry {
  sourceTag: string;
  emittedClose: string;
}

/**
 * Pure-JS allowlist HTML sanitizer with stack-based tag balancing for SSR article bodies.
 * Preserves semantic headings, lists, sanitized hyperlinks, and responsive tables while:
 * - Matching downgraded <a href="javascript:..."><span> tags with </span> (never </a>)
 * - Wrapping/closing <table> strictly with <div class="overflow-x-auto my-3"><table>...</table></div>
 * - Dropping orphan closing tags and non-void self-closing structural tags
 * - Auto-closing any unclosed tags in LIFO order at EOF
 */
export function sanitizeArticleHtml(rawHtml?: string | null): string {
  if (!rawHtml) return '';
  let input = String(rawHtml);

  // Strip HTML comments and high-risk elements including their inner contents (and trailing unclosed blocks)
  input = input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|noscript|template)\b[^>]*>[\s\S]*$/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|form|input|textarea|select|button|meta|link|base)\b[^>]*\/?>/gi, '');

  // Plain-text fallback when content has no HTML tags
  if (!/<[a-z][\s\S]*>/i.test(input)) {
    return `<div class="whitespace-pre-line">${escapeHtml(input)}</div>`;
  }

  const tagRe = /<(\/?)([a-z0-9-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/gi;
  const openStack: OpenTagEntry[] = [];
  const out: string[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(input)) !== null) {
    if (match.index > lastIndex) {
      out.push(escapeStrayAngleBrackets(input.slice(lastIndex, match.index)));
    }
    lastIndex = tagRe.lastIndex;

    const closingSlash = match[1];
    let tag = String(match[2]).toLowerCase();
    const rawAttrs = match[3] || '';
    const selfClosingSlash = match[4];

    // Demote embedded H1 tags to H2 so the page keeps a single primary H1
    if (tag === 'h1') {
      tag = 'h2';
    }

    if (!ALLOWED_ARTICLE_TAGS.has(tag)) {
      continue;
    }

    if (closingSlash) {
      if (VOID_ARTICLE_TAGS.has(tag)) continue;
      // Only emit a closing tag if a matching open tag exists on the stack; unwind inner unclosed tags cleanly
      let matchIdx = -1;
      for (let i = openStack.length - 1; i >= 0; i--) {
        if (openStack[i].sourceTag === tag) {
          matchIdx = i;
          break;
        }
      }
      if (matchIdx === -1) {
        // Orphan closing tag — drop cleanly
        continue;
      }
      while (openStack.length > matchIdx) {
        const entry = openStack.pop()!;
        out.push(entry.emittedClose);
      }
      continue;
    }

    if (VOID_ARTICLE_TAGS.has(tag)) {
      out.push(`<${tag} />`);
      continue;
    }

    // Ignore empty self-closing non-void tags such as <table/> or <a/> to avoid malformed wrappers
    if (selfClosingSlash === '/') {
      continue;
    }

    if (tag === 'a') {
      const rawHref = extractAttrValue(rawAttrs, 'href') || '';
      const safeHref = sanitizeArticleHref(rawHref);
      const rawTitle = extractAttrValue(rawAttrs, 'title');
      if (!safeHref) {
        out.push(rawTitle ? `<span title="${escapeAttr(rawTitle)}">` : '<span>');
        openStack.push({ sourceTag: 'a', emittedClose: '</span>' });
        continue;
      }
      const isExternal =
        /^https?:\/\//i.test(safeHref) &&
        !/^https?:\/\/(www\.)?mpexamupdates\.in(\/|$)/i.test(safeHref);
      const attrsOut = [`href="${escapeAttr(safeHref)}"`];
      if (rawTitle) attrsOut.push(`title="${escapeAttr(rawTitle)}"`);
      if (isExternal) {
        attrsOut.push('target="_blank"', 'rel="noopener noreferrer"');
      }
      attrsOut.push('class="text-[#0f2b5b] font-semibold underline"');
      out.push(`<a ${attrsOut.join(' ')}>`);
      openStack.push({ sourceTag: 'a', emittedClose: '</a>' });
      continue;
    }

    if (tag === 'table') {
      out.push('<div class="overflow-x-auto my-3"><table class="w-full min-w-[420px] border-collapse border border-slate-300 text-xs sm:text-sm">');
      openStack.push({ sourceTag: 'table', emittedClose: '</table></div>' });
      continue;
    }

    if (tag === 'th' || tag === 'td') {
      const attrsOut: string[] = [
        tag === 'th'
          ? 'class="bg-slate-50 text-[#0f2b5b] font-bold p-2 border border-slate-300 text-left"'
          : 'class="p-2 border border-slate-300 align-top"'
      ];
      const colspan = extractAttrValue(rawAttrs, 'colspan');
      if (colspan && /^\d{1,2}$/.test(colspan)) attrsOut.push(`colspan="${colspan}"`);
      const rowspan = extractAttrValue(rawAttrs, 'rowspan');
      if (rowspan && /^\d{1,2}$/.test(rowspan)) attrsOut.push(`rowspan="${rowspan}"`);
      if (tag === 'th') {
        const scope = (extractAttrValue(rawAttrs, 'scope') || '').toLowerCase();
        if (ALLOWED_TABLE_SCOPES.has(scope)) attrsOut.push(`scope="${scope}"`);
      }
      out.push(`<${tag} ${attrsOut.join(' ')}>`);
      openStack.push({ sourceTag: tag, emittedClose: `</${tag}>` });
      continue;
    }

    if (tag === 'h2') out.push('<h2 class="text-base font-bold text-[#0f2b5b] mt-4 mb-1.5">');
    else if (tag === 'h3' || tag === 'h4') out.push(`<${tag} class="text-sm font-bold text-[#0f2b5b] mt-3 mb-1">`);
    else if (tag === 'ul') out.push('<ul class="list-disc pl-5 my-2 space-y-1">');
    else if (tag === 'ol') out.push('<ol class="list-decimal pl-5 my-2 space-y-1">');
    else if (tag === 'p') out.push('<p class="my-2">');
    else if (tag === 'blockquote') out.push('<blockquote class="border-l-4 border-slate-300 pl-3 my-2 text-slate-600">');
    else out.push(`<${tag}>`);

    openStack.push({ sourceTag: tag, emittedClose: `</${tag}>` });
  }

  if (lastIndex < input.length) {
    out.push(escapeStrayAngleBrackets(input.slice(lastIndex)));
  }

  // Close any remaining unclosed tags in LIFO order
  while (openStack.length > 0) {
    out.push(openStack.pop()!.emittedClose);
  }

  return out.join('').trim();
}

function escapeHtml(str?: string | null): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str?: string | null): string {
  return escapeHtml(str);
}

function safeExternalUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

function safeIsoDate(dateStr?: string): string | undefined {
  if (!dateStr) return undefined;
  const ymd = formatDateToYMD(dateStr);
  if (ymd) return `${ymd}T00:00:00.000Z`;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return undefined;
  return d.toISOString();
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trim()}…`;
}

const HUB_ALIAS_CATEGORY_PATHS: Record<string, string> = {
  'admit-card': '/admit-cards',
  results: '/results',
  'answer-key': '/answer-keys'
};

function getCategoryHref(slug: string): string {
  return HUB_ALIAS_CATEGORY_PATHS[slug] || `/category/${slug}`;
}

function formatCategoryLabel(nameHindi?: string, nameEnglish?: string): string {
  const hi = (nameHindi || '').trim();
  const en = (nameEnglish || '').trim();
  if (!hi) return en;
  if (!en || hi.toLowerCase().includes(en.toLowerCase()) || /\([^)]+\)/.test(hi)) return hi;
  return `${hi} (${en})`;
}

function deduplicateCategories(categories: Category[]): Category[] {
  const map = new Map<string, Category>();
  const sorted = [...categories].sort((a, b) => (a.order || 0) - (b.order || 0));
  for (const cat of sorted) {
    if (!cat || !cat.slug || (cat as Category & { active?: boolean }).active === false) continue;
    const cleanSlug = normalizeCategorySlug(cat.slug);
    if (!cleanSlug) continue;
    if (!map.has(cleanSlug)) {
      map.set(cleanSlug, { ...cat, slug: cleanSlug });
    }
  }
  return Array.from(map.values());
}

function buildSharedShell(innerMainHtml: string, canonicalCategories: Category[]): string {
  const topCatLinks = canonicalCategories
    .slice(0, 12)
    .map(
      c =>
        `<a href="${escapeAttr(getCategoryHref(c.slug))}" class="text-xs text-blue-700 hover:underline font-semibold">${escapeHtml(
          c.nameHindi || c.nameEnglish
        )}</a>`
    )
    .join(' • ');

  return `
    <div class="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col">
      <header class="bg-[#0f2b5b] text-white py-4 px-4 sm:px-6 shadow-xs">
        <div class="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <a href="/" class="text-xl font-black tracking-tight text-white">MP Exam Update</a>
          <nav aria-label="Main Navigation" class="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-semibold">
            <a href="/" class="hover:underline text-white">होम</a>
            <a href="/jobs" class="hover:underline text-white">सरकारी नौकरी</a>
            <a href="/admit-cards" class="hover:underline text-white">एडमिट कार्ड</a>
            <a href="/results" class="hover:underline text-white">रिजल्ट</a>
            <a href="/answer-keys" class="hover:underline text-white">उत्तर कुंजी</a>
            <a href="/category/previous-papers" class="hover:underline text-white">पिछले पेपर</a>
            <a href="/categories" class="hover:underline text-amber-300">सभी श्रेणियां</a>
          </nav>
        </div>
      </header>
      <main class="max-w-6xl mx-auto w-full px-4 py-8 flex-1 space-y-6">
        ${innerMainHtml}
        <section aria-label="Explore Categories" class="bg-white p-5 rounded-2xl border border-slate-200 mt-8">
          <h2 class="text-base font-bold text-slate-900 mb-2">प्रमुख भर्ती श्रेणियां (MP Exam Categories)</h2>
          <p class="leading-relaxed">${topCatLinks}</p>
        </section>
      </main>
      <footer class="bg-slate-900 text-slate-300 py-8 px-4 mt-12 text-xs">
        <div class="max-w-6xl mx-auto space-y-4">
          <div class="flex flex-wrap items-center gap-4 font-medium">
            <a href="/" class="hover:text-white">होमपेज</a>
            <a href="/jobs" class="hover:text-white">नवीनतम नौकरियां</a>
            <a href="/admit-cards" class="hover:text-white">प्रवेश पत्र</a>
            <a href="/results" class="hover:text-white">परीक्षा परिणाम</a>
            <a href="/answer-keys" class="hover:text-white">उत्तर कुंजी</a>
            <a href="/category/previous-papers" class="hover:text-white">पिछले वर्ष के पेपर</a>
            <a href="/category/exam-calendar" class="hover:text-white">परीक्षा कैलेंडर</a>
            <a href="/categories" class="hover:text-white">समस्त श्रेणियां</a>
            <a href="/about" class="hover:text-white">हमारे बारे में</a>
            <a href="/contact" class="hover:text-white">संपर्क करें</a>
            <a href="/privacy-policy" class="hover:text-white">गोपनीयता नीति</a>
            <a href="/terms" class="hover:text-white">Terms</a>
            <a href="/disclaimer" class="hover:text-white">अस्वीकरण</a>
            <a href="/advertisement" class="hover:text-white">विज्ञापन नीति</a>
            <a href="/sitemap" class="hover:text-white">HTML साइटमैप</a>
          </div>
          <p class="text-slate-400">
            वैधानिक अस्वीकरण: mpexamupdates.in किसी भी सरकारी विभाग या आयोग की आधिकारिक वेबसाइट नहीं है। यह मध्य प्रदेश एवं अखिल भारतीय प्रतियोगी परीक्षा अभ्यर्थियों के लिए एक स्वतंत्र शैक्षणिक व रोजगार सूचना पोर्टल है।
          </p>
        </div>
      </footer>
    </div>
  `;
}

function renderPostsListHtml(postsList: Post[], emptyText: string, limit = 100): string {
  if (postsList.length === 0) {
    return `<p class="text-slate-600 text-sm bg-white p-5 rounded-xl border border-slate-200">${escapeHtml(emptyText)}</p>`;
  }
  return `
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      ${postsList
        .slice(0, limit)
        .map(p => {
          const cleanSlug = normalizePostSlug(p.slug);
          const isPyq = p.postType === 'previous_paper';
          const isSyllabus = p.postType === 'syllabus';
          const deadline = getDeadlineInfo(p.applicationLastDate, p.applicationStartDate);
          const realVacancy = isPyq || isSyllabus ? '' : nonEmptyRealValue(p.vacancy);
          const realQual = nonEmptyRealValue(p.qualification);
          const realLastDate = isPyq || isSyllabus ? '' : nonEmptyRealValue(p.applicationLastDate);
          const shortVacancy = realVacancy ? truncateText(stripHtml(realVacancy), 70) : '';
          const shortQual = realQual ? truncateText(stripHtml(realQual), 90) : '';
          const statusBadge = isPyq
            ? '<span class="text-blue-700 font-bold">पिछले वर्ष का प्रश्न पत्र (PYQ)</span>'
            : isSyllabus
              ? `<span class="text-slate-700 font-bold">${escapeHtml(getPostTypeMeta(p.postType).labelHindi)}</span>`
              : deadline.isClosed
                ? '<span class="text-slate-600 font-semibold">आवेदन बंद (Closed)</span>'
                : '<span class="text-emerald-700 font-bold">सक्रिय (Active)</span>';
          return `
          <article class="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
            <div class="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span class="font-semibold text-blue-700">${escapeHtml(p.organization || 'मध्य प्रदेश शासन')}</span>
              ${statusBadge}
            </div>
            <h2 class="text-base sm:text-lg font-bold text-slate-900">
              <a href="/job/${escapeAttr(cleanSlug)}" class="text-blue-800 hover:underline">${escapeHtml(
                p.titleHindi || p.title
              )}</a>
            </h2>
            ${
              p.titleHindi && p.title && p.title !== p.titleHindi
                ? `<p class="text-xs text-slate-500 font-medium">${escapeHtml(p.title)}</p>`
                : ''
            }
            ${
              p.excerpt
                ? `<p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(
                    truncateText(stripHtml(p.excerpt), 160)
                  )}</p>`
                : ''
            }
            ${
              shortVacancy || shortQual || realLastDate
                ? `<div class="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs text-slate-700">
                    ${shortVacancy ? `<span>कुल पद: <strong>${escapeHtml(shortVacancy)}</strong></span>` : ''}
                    ${shortQual ? `<span>${isPyq ? 'परीक्षा स्तर' : 'योग्यता'}: <strong>${escapeHtml(shortQual)}</strong></span>` : ''}
                    ${realLastDate ? `<span>अंतिम तिथि: <strong class="text-red-700">${escapeHtml(realLastDate)}</strong></span>` : ''}
                  </div>`
                : ''
            }
          </article>
        `;
        })
        .join('')}
    </div>
  `;
}

function injectMetaIntoTemplate(
  baseHtml: string,
  meta: {
    title: string;
    description: string;
    canonicalUrl: string;
    robotsContent: string;
    ogType?: 'website' | 'article';
    ogImage?: string;
    jsonLd?: object | object[];
    prerenderHtml?: string;
  }
): string {
  let html = baseHtml;
  const cleanCanonical = normalizeCanonicalUrl(meta.canonicalUrl, BASE_URL);
  const cleanOgImage = normalizeImageUrl(meta.ogImage, BASE_URL);

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(meta.title)}</title>`);

  if (/<meta\s+name="description"/i.test(html)) {
    html = html.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeAttr(meta.description)}" />`
    );
  } else {
    html = html.replace('</head>', `    <meta name="description" content="${escapeAttr(meta.description)}" />\n  </head>`);
  }

  if (/<link\s+rel="canonical"/i.test(html)) {
    html = html.replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${escapeAttr(cleanCanonical)}" />`
    );
  } else {
    html = html.replace('</head>', `    <link rel="canonical" href="${escapeAttr(cleanCanonical)}" />\n  </head>`);
  }

  if (/<meta\s+name="robots"/i.test(html)) {
    html = html.replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${escapeAttr(meta.robotsContent)}" />`
    );
  } else {
    html = html.replace('</head>', `    <meta name="robots" content="${escapeAttr(meta.robotsContent)}" />\n  </head>`);
  }

  const ogTitleTag = `<meta property="og:title" content="${escapeAttr(meta.title)}" />`;
  const ogDescTag = `<meta property="og:description" content="${escapeAttr(meta.description)}" />`;
  const ogUrlTag = `<meta property="og:url" content="${escapeAttr(cleanCanonical)}" />`;
  const ogTypeTag = `<meta property="og:type" content="${escapeAttr(meta.ogType || 'website')}" />`;
  const ogImageTag = `<meta property="og:image" content="${escapeAttr(cleanOgImage)}" />`;
  const twitterTitleTag = `<meta name="twitter:title" content="${escapeAttr(meta.title)}" />`;
  const twitterDescTag = `<meta name="twitter:description" content="${escapeAttr(meta.description)}" />`;
  const twitterImageTag = `<meta name="twitter:image" content="${escapeAttr(cleanOgImage)}" />`;

  html = html.replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, ogTitleTag);
  html = html.replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, ogDescTag);
  html = html.replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, ogUrlTag);
  html = html.replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, ogTypeTag);
  html = html.replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, ogImageTag);
  html = html.replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, twitterTitleTag);
  html = html.replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, twitterDescTag);
  html = html.replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, twitterImageTag);

  if (meta.jsonLd) {
    const safeJsonLd = JSON.stringify(meta.jsonLd, null, 2).replace(/<\/script/gi, '<\\/script');
    if (html.includes('id="seo-json-ld"')) {
      html = html.replace(
        /<script\s+id="seo-json-ld"\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
        `<script id="seo-json-ld" type="application/ld+json">\n${safeJsonLd}\n    </script>`
      );
    } else {
      html = html.replace(
        '</head>',
        `    <script id="seo-json-ld" type="application/ld+json">\n${safeJsonLd}\n    </script>\n  </head>`
      );
    }
  }

  if (meta.prerenderHtml) {
    if (html.includes('<!--PRERENDER_START-->') && html.includes('<!--PRERENDER_END-->')) {
      html = html.replace(
        /<!--PRERENDER_START-->[\s\S]*?<!--PRERENDER_END-->/i,
        `<!--PRERENDER_START-->${meta.prerenderHtml}<!--PRERENDER_END-->`
      );
    }
  }

  return html;
}

const STATIC_PAGE_META: Record<
  string,
  { title: string; description: string; schemaType: string; heading: string; bodyHtml: string }
> = {
  about: {
    title: 'हमारे बारे में (About Us) | MP Exam Update',
    description:
      'MP Exam Update (mpexamupdates.in) मध्य प्रदेश का समर्पित सरकारी नौकरी व परीक्षा पोर्टल है। हमारी संपादकीय टीम, सत्यापन प्रक्रिया एवं उद्देश्य।',
    schemaType: 'AboutPage',
    heading: 'हमारे बारे में (About Us) — MP Exam Update',
    bodyHtml: `
      <p class="text-slate-700 text-sm leading-relaxed">
        <strong>MP Exam Update (mpexamupdates.in)</strong> मध्य प्रदेश एवं अखिल भारतीय प्रतियोगी परीक्षा अभ्यर्थियों के लिए एक स्वतंत्र शैक्षणिक व रोजगार सूचना पोर्टल है। यहाँ MPPSC, MPESB (व्यापम), एमपी पुलिस, शिक्षक पात्रता परीक्षा, SSC, रेलवे (RRB), बैंकिंग, यूपीएससी, प्रवेश पत्र, परिणाम, उत्तर कुंजी और पिछले वर्ष के प्रश्न पत्रों की सत्यापित जानकारी सरल हिंदी व अंग्रेज़ी में प्रकाशित की जाती है।
      </p>
      <p class="text-slate-700 text-sm leading-relaxed">
        प्रत्येक अपडेट को संबंधित आयोग की आधिकारिक वेबसाइट व नोटिफिकेशन पीडीएफ से सत्यापित करने के बाद प्रकाशित किया जाता है। हम किसी भी सरकारी संस्था का प्रतिनिधित्व नहीं करते और न ही कोई आवेदन शुल्क लेते हैं।
      </p>
    `
  },
  contact: {
    title: 'संपर्क करें (Contact Us) | MP Exam Update',
    description:
      'MP Exam Update सहायता टीम से संपर्क करें। भर्ती सूचना, त्रुटि सुधार, सुझाव, विज्ञापन और तकनीकी सहायता के लिए ई-मेल एवं आधिकारिक चैनल।',
    schemaType: 'ContactPage',
    heading: 'संपर्क करें (Contact Us) — MP Exam Update',
    bodyHtml: `
      <p class="text-slate-700 text-sm leading-relaxed">
        किसी भी भर्ती अधिसूचना में सुधार, सुझाव, कॉपीराइट सूचना या विज्ञापन पूछताछ के लिए आप हमारी संपादकीय टीम से संपर्क कर सकते हैं।
      </p>
      <ul class="list-disc pl-5 text-sm text-slate-700 space-y-1.5">
        <li>आधिकारिक वेबसाइट: <a href="https://www.mpexamupdates.in/" class="text-blue-700 underline">https://www.mpexamupdates.in/</a></li>
        <li>टेलीग्राम चैनल: <a href="https://t.me/mpexamupdate_official" target="_blank" rel="noopener noreferrer" class="text-blue-700 underline">t.me/mpexamupdate_official</a></li>
        <li>व्हाट्सऐप चैनल: <a href="https://whatsapp.com/channel/0029Vb99hA4LNSZz2y8ODd3I" target="_blank" rel="noopener noreferrer" class="text-blue-700 underline">MP Exam Update WhatsApp Channel</a></li>
      </ul>
    `
  },
  'privacy-policy': {
    title: 'गोपनीयता नीति (Privacy Policy) | MP Exam Update',
    description:
      'MP Exam Update की गोपनीयता नीति: कुकीज़, Google Analytics 4 सहमति नियंत्रण, Google AdSense पारदर्शिता एवं उपयोगकर्ता डेटा सुरक्षा।',
    schemaType: 'WebPage',
    heading: 'गोपनीयता नीति (Privacy Policy)',
    bodyHtml: `
      <p class="text-slate-700 text-sm leading-relaxed">
        <strong>MP Exam Update (mpexamupdates.in)</strong> उपयोगकर्ताओं की गोपनीयता का सम्मान करता है। हम सामान्य पाठकों से कोई नाम, पता, आधार संख्या, रोल नंबर, पासवर्ड या भुगतान जानकारी नहीं मांगते।
      </p>
      <h2 class="text-lg font-bold text-slate-900">1. Google Analytics 4 एवं कुकी सहमति</h2>
      <p class="text-slate-700 text-sm leading-relaxed">
        वेबसाइट के प्रदर्शन और लोकप्रिय परीक्षा श्रेणियों को समझने के लिए हम Google Analytics 4 (GA4) एवं Google Consent Mode v2 का उपयोग करते हैं। आप साइट के फ़ूटर में मौजूद कुकी सेटिंग्स से किसी भी समय ट्रैकिंग को अस्वीकार कर सकते हैं।
      </p>
      <h2 class="text-lg font-bold text-slate-900">2. तृतीय-पक्ष विज्ञापन एवं DART कुकीज़</h2>
      <p class="text-slate-700 text-sm leading-relaxed">
        विज्ञापन प्रदर्शित होने पर Google सहित तृतीय-पक्ष विक्रेता कुकीज़ का उपयोग कर सकते हैं। उपयोगकर्ता Google Ad Settings पर जाकर व्यक्तिगत विज्ञापनों से ऑप्ट-आउट कर सकते हैं।
      </p>
      <h2 class="text-lg font-bold text-slate-900">3. स्थानीय ब्राउज़र स्टोरेज</h2>
      <p class="text-slate-700 text-sm leading-relaxed">
        आपके द्वारा सहेजी गई नौकरियां (Bookmarks) और कुकी प्राथमिकताएं केवल आपके अपने ब्राउज़र के Local Storage में रहती हैं।
      </p>
    `
  },
  terms: {
    title: 'नियम व शर्तें (Terms & Conditions) | MP Exam Update',
    description:
      'MP Exam Update के उपयोग की शर्तें, जानकारी की सीमा (आधिकारिक नोटिफिकेशन ही अंतिम), PYQ व तृतीय-पक्ष लिंक की ज़िम्मेदारी और बदलाव के अधिकार।',
    schemaType: 'WebPage',
    heading: 'नियम व शर्तें (Terms & Conditions)',
    bodyHtml: `
      <p class="text-slate-700 text-sm leading-relaxed">
        <strong>MP Exam Update (mpexamupdates.in)</strong> का उपयोग करके आप नीचे दी गई शर्तों से सहमत होते हैं। ये शर्तें वेबसाइट पर उपलब्ध सभी पृष्ठों, भर्ती अपडेट्स, परीक्षा कैलेंडर और अध्ययन सामग्री पर लागू होती हैं।
      </p>
      <h2 class="text-lg font-bold text-slate-900">1. वेबसाइट का उपयोग</h2>
      <p class="text-slate-700 text-sm leading-relaxed">
        यह पोर्टल प्रतियोगी परीक्षाओं की तैयारी करने वाले अभ्यर्थियों के लिए सामान्य सूचना एवं मार्गदर्शन हेतु संचालित है। आप इसका उपयोग केवल वैध और व्यक्तिगत जानकारी प्राप्त करने के लिए कर सकते हैं। बिना अनुमति के सामग्री की कॉपी, स्क्रैपिंग या व्यावसायिक उपयोग वर्जित है।
      </p>
      <h2 class="text-lg font-bold text-slate-900">2. जानकारी की सीमा (आधिकारिक नोटिफिकेशन ही अंतिम सत्य)</h2>
      <p class="text-slate-700 text-sm leading-relaxed">
        हम सभी जानकारियों को सटीक और समय पर देने का प्रयास करते हैं, किंतु किसी भी त्रुटि या विभागीय बदलाव की स्थिति में संबंधित आयोग/विभाग की आधिकारिक वेबसाइट पर प्रकाशित मूल नोटिफिकेशन ही अंतिम और मान्य होगा। आवेदन या शुल्क भुगतान से पूर्व आधिकारिक विज्ञप्ति अवश्य जांचें।
      </p>
      <h2 class="text-lg font-bold text-slate-900">3. PYQ एवं तृतीय-पक्ष लिंक की ज़िम्मेदारी</h2>
      <p class="text-slate-700 text-sm leading-relaxed">
        पिछले वर्ष के प्रश्न पत्र (PYQ), सिलेबस संदर्भ और बाहरी वेबसाइटों के लिंक केवल सहायता हेतु दिए जाते हैं। तृतीय-पक्ष वेबसाइटों की सामग्री, उपलब्धता, सुरक्षा या गोपनीयता नीति के लिए MP Exam Update उत्तरदायी नहीं है।
      </p>
      <h2 class="text-lg font-bold text-slate-900">4. बदलाव का अधिकार</h2>
      <p class="text-slate-700 text-sm leading-relaxed">
        MP Exam Update को समय-समय पर इन शर्तों या वेबसाइट की सामग्री में बिना पूर्व सूचना के परिवर्तन करने का अधिकार है। नई शर्तें इस पृष्ठ पर प्रकाशित होने के साथ लागू मानी जाएंगी।
      </p>
      <p class="text-slate-700 text-sm leading-relaxed">
        किसी प्रश्न या सामग्री सुधार अनुरोध के लिए <a href="/contact" class="text-blue-700 underline">संपर्क पृष्ठ</a> का उपयोग करें। अंतिम अद्यतन: दिसंबर 2026।
      </p>
    `
  },
  'terms-and-conditions': {
    title: 'नियम एवं शर्तें (Terms & Conditions) | MP Exam Update',
    description: 'MP Exam Update पोर्टल के उपयोग से संबंधित नियम एवं शर्तें, कॉपीराइट हटाने की प्रक्रिया (DMCA) और सामग्री नीति।',
    schemaType: 'WebPage',
    heading: 'नियम एवं शर्तें (Terms & Conditions)',
    bodyHtml: `
      <p class="text-slate-700 text-sm leading-relaxed">
        mpexamupdates.in पर उपलब्ध सभी जानकारी केवल शैक्षणिक व सामान्य सूचना उद्देश्य के लिए है। आवेदन करने से पहले अभ्यर्थियों को संबंधित विभाग की आधिकारिक वेबसाइट एवं मूल अधिसूचना पीडीएफ की पुष्टि करना अनिवार्य है।
      </p>
      <h2 class="text-lg font-bold text-slate-900">सामग्री उपयोग एवं बाहरी लिंक</h2>
      <p class="text-slate-700 text-sm leading-relaxed">
        आधिकारिक डाउनलोड व आवेदन लिंक पाठकों की सुविधा हेतु संबंधित सरकारी पोर्टलों पर ले जाते हैं। किसी भी तृतीय-पक्ष वेबसाइट की नीतियों के लिए MP Exam Update उत्तरदायी नहीं है।
      </p>
      <h2 class="text-lg font-bold text-slate-900">कॉपीराइट एवं सामग्री हटाने का अनुरोध (Copyright / DMCA)</h2>
      <p class="text-slate-700 text-sm leading-relaxed">
        हम बौद्धिक संपदा अधिकारों का सम्मान करते हैं। यदि आपको लगता है कि पोर्टल पर किसी लिंक, संदर्भ या सामग्री से आपके कॉपीराइट का उल्लंघन हुआ है, तो कृपया <a href="/contact" class="text-blue-700 underline">संपर्क पृष्ठ</a> पर मूल स्वामित्व विवरण के साथ सूचना दें; सत्यापन उपरांत सामग्री को शीघ्र संशोधित या हटा दिया जाएगा।
      </p>
    `
  },
  disclaimer: {
    title: 'वैधानिक अस्वीकरण (Disclaimer) | MP Exam Update',
    description:
      'MP Exam Update एक स्वतंत्र शैक्षणिक सूचना पोर्टल है। यह किसी भी सरकारी विभाग, MPPSC, MPESB, SSC या UPSC की आधिकारिक वेबसाइट नहीं है।',
    schemaType: 'WebPage',
    heading: 'वैधानिक अस्वीकरण (Disclaimer)',
    bodyHtml: `
      <p class="text-slate-700 text-sm leading-relaxed">
        <strong>MP Exam Update (mpexamupdates.in)</strong> एक स्वतंत्र शैक्षणिक व रोजगार सूचना पोर्टल है। इसका किसी भी केंद्र या राज्य सरकार, MPPSC, MPESB (व्यापम), रेलवे, SSC, UPSC या किसी भी सरकारी प्राधिकरण से कोई आधिकारिक संबंध नहीं है।
      </p>
      <p class="text-slate-700 text-sm leading-relaxed">
        सभी आधिकारिक लोगो, नाम, नियमपुस्तिकाएं और पीडीएफ दस्तावेज़ उनके संबंधित विभागों की संपत्ति हैं। हम किसी भी भर्ती में आवेदन स्वीकार नहीं करते, कोई शुल्क नहीं लेते और चयन का कोई दावा नहीं करते। आवेदन से पहले सदैव मूल आधिकारिक विज्ञप्ति की पुष्टि करें।
      </p>
    `
  },
  advertisement: {
    title: 'विज्ञापन नीति (Advertisement Policy) | MP Exam Update',
    description: 'MP Exam Update पर शैक्षणिक संस्थानों, कोचिंग और परीक्षा तैयारी संसाधनों के लिए विज्ञापन एवं प्रायोजन दिशानिर्देश।',
    schemaType: 'WebPage',
    heading: 'विज्ञापन नीति (Advertisement Policy)',
    bodyHtml: `
      <p class="text-slate-700 text-sm leading-relaxed">
        हम पारदर्शी और छात्र-हितैषी विज्ञापन नीति का पालन करते हैं। विज्ञापन पोर्टल के सर्वर एवं संपादकीय संचालन को सहयोग करने के लिए दिखाए जाते हैं।
      </p>
      <ul class="list-disc pl-5 text-sm text-slate-700 space-y-1.5">
        <li>सभी विज्ञापन स्पष्ट रूप से "Advertisement / विज्ञापन" के रूप में चिह्नित होते हैं।</li>
        <li>आधिकारिक डाउनलोड एवं आवेदन बटन से पर्याप्त दूरी रखी जाती है ताकि पाठकों को कोई भ्रम न हो।</li>
        <li>भ्रामक, अवैध, सट्टेबाजी या छात्र-विरोधी विज्ञापनों की अनुमति नहीं है।</li>
      </ul>
    `
  }
};

function renderNotFoundResult(
  baseHtml: string,
  canonicalCategories: Category[],
  requestedPath: string
): SsrRenderResult {
  const cleanUrl = normalizeCanonicalUrl(`${BASE_URL}${requestedPath.startsWith('/') ? requestedPath : `/${requestedPath}`}`, BASE_URL);
  const notFoundHtml = buildSharedShell(
    `
      <article class="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 space-y-4">
        <p class="text-xs font-bold uppercase tracking-wider text-red-700">HTTP 404 — Page Not Found</p>
        <h1 class="text-2xl sm:text-3xl font-black text-slate-900">क्षमा करें, यह पृष्ठ उपलब्ध नहीं है (404)</h1>
        <p class="text-sm text-slate-600 leading-relaxed">
          आपके द्वारा खोजा गया भर्ती पृष्ठ या लिंक हटाया जा चुका है या इसका URL बदल गया है। कृपया नीचे दिए गए अनुभागों से सक्रिय सरकारी नौकरियां, एडमिट कार्ड, परिणाम और पिछले वर्ष के पेपर देखें।
        </p>
        <div class="flex flex-wrap gap-2.5 pt-2">
          <a href="/jobs" class="px-4 py-2 rounded-lg bg-[#0f2b5b] text-white text-xs font-bold">नवीनतम सरकारी नौकरियां</a>
          <a href="/admit-cards" class="px-4 py-2 rounded-lg bg-slate-100 text-slate-900 text-xs font-bold border border-slate-200">एडमिट कार्ड</a>
          <a href="/results" class="px-4 py-2 rounded-lg bg-slate-100 text-slate-900 text-xs font-bold border border-slate-200">परीक्षा परिणाम</a>
          <a href="/answer-keys" class="px-4 py-2 rounded-lg bg-slate-100 text-slate-900 text-xs font-bold border border-slate-200">उत्तर कुंजी</a>
          <a href="/category/previous-papers" class="px-4 py-2 rounded-lg bg-slate-100 text-slate-900 text-xs font-bold border border-slate-200">पिछले वर्ष के पेपर</a>
        </div>
      </article>
    `,
    canonicalCategories
  );

  return {
    statusCode: 404,
    robotsTag: 'noindex, follow',
    cacheControl: 'public, s-maxage=60, stale-while-revalidate=300',
    canonicalUrl: cleanUrl,
    routeType: 'not-found',
    html: injectMetaIntoTemplate(baseHtml, {
      title: '404 — पृष्ठ उपलब्ध नहीं है | MP Exam Update',
      description: 'यह पृष्ठ उपलब्ध नहीं है। MP Exam Update पर सक्रिय सरकारी नौकरियां, एडमिट कार्ड, परिणाम और उत्तर कुंजी देखें।',
      canonicalUrl: cleanUrl,
      robotsContent: 'noindex, follow',
      ogType: 'website',
      prerenderHtml: notFoundHtml
    })
  };
}

function renderPostPage(
  baseHtml: string,
  post: Post,
  allPublishedPosts: Post[],
  canonicalCategories: Category[]
): SsrRenderResult {
  const cleanSlug = normalizePostSlug(post.slug);
  const postUrl = normalizeCanonicalUrl(`${BASE_URL}/job/${cleanSlug}`, BASE_URL);
  const rawTitle = (post.seoTitle || post.titleHindi || post.title || 'MP Exam Update').trim();
  const postTitle = rawTitle.includes('MP Exam Update') ? rawTitle : `${rawTitle} | MP Exam Update`;

  const deadline = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
  const isPyq = post.postType === 'previous_paper';
  const isSyllabus = post.postType === 'syllabus';

  const cleanSummary = truncateText(
    post.metaDescription ||
      post.seoDescription ||
      post.excerpt ||
      stripHtml(post.content) ||
      `${post.titleHindi || post.title} - ${post.organization || 'MP Exam Update'} आधिकारिक जानकारी, पात्रता एवं डाउनलोड लिंक।`,
    160
  );

  const matchedCat = canonicalCategories.find(
    c => c.id === post.categoryId || normalizeCategorySlug(c.slug) === normalizeCategorySlug(post.category || post.categoryId)
  );
  const catSlug = matchedCat ? matchedCat.slug : normalizeCategorySlug(post.category || post.categoryId || 'sarkari-naukri');
  const catName = matchedCat?.nameHindi || post.categoryName || 'सरकारी नौकरी';
  const catHref = getCategoryHref(catSlug);
  const isExamCalendarCategory =
    catSlug === 'exam-calendar' ||
    normalizeCategorySlug(post.categoryId) === 'exam-calendar' ||
    normalizeCategorySlug(post.category) === 'exam-calendar' ||
    (post.categoryName || '').trim() === 'परीक्षा कैलेंडर' ||
    (post.categoryName || '').trim().toLowerCase() === 'exam calendar';
  const postOgImage = normalizeImageUrl(post.featuredImage, BASE_URL);

  const validFaqs = Array.isArray(post.faqs)
    ? post.faqs.filter(f => f && f.question?.trim() && f.answer?.trim())
    : [];

  const schemas: Record<string, any>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: post.titleHindi || post.title,
      description: cleanSummary,
      url: postUrl,
      image: [postOgImage],
      author: {
        '@type': 'Organization',
        name: 'MP Exam Update Editorial Team',
        url: `${BASE_URL}/about`
      },
      publisher: {
        '@type': 'Organization',
        name: 'MP Exam Update',
        url: `${BASE_URL}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${BASE_URL}/og-banner.png`,
          width: 1200,
          height: 630
        }
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': postUrl
      },
      ...(safeIsoDate(post.publishedAt || post.createdAt)
        ? { datePublished: safeIsoDate(post.publishedAt || post.createdAt) }
        : {}),
      ...(safeIsoDate(post.updatedAt || post.publishedAt || post.createdAt)
        ? { dateModified: safeIsoDate(post.updatedAt || post.publishedAt || post.createdAt) }
        : {})
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'होम', item: `${BASE_URL}/` },
        { '@type': 'ListItem', position: 2, name: catName, item: normalizeCanonicalUrl(`${BASE_URL}${catHref}`, BASE_URL) },
        { '@type': 'ListItem', position: 3, name: post.titleHindi || post.title, item: postUrl }
      ]
    }
  ];

  if (validFaqs.length > 0) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: validFaqs.map(f => ({
        '@type': 'Question',
        name: f.question.trim(),
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer.trim()
        }
      }))
    });
  }

  // Strictly emit JobPosting ONLY for active, non-expired genuine recruitment posts (NEVER PYQs, exam dates, or closed jobs)
  if (isEligibleJobPosting(post)) {
    schemas.push(
      buildJobPostingJsonLd(
        {
          title: post.title || post.titleHindi,
          description: cleanSummary,
          identifier: post.slug || post.id,
          datePosted: post.publishedAt || post.createdAt,
          validThrough: post.applicationLastDate,
          organization: post.organization || (isNationalJobPost(post) ? 'Government of India' : 'Government of Madhya Pradesh'),
          officialWebsite: safeExternalUrl(post.officialSourceUrl || post.officialWebsite),
          location: post.location,
          salary: post.salary,
          employmentType: resolveEmploymentType(post.employmentType, `${post.title || ''} ${post.titleHindi || ''}`),
          isNational: isNationalJobPost(post)
        },
        cleanSummary
      )
    );
  }

  const relatedPosts = getRelevantRelatedPosts(post, allPublishedPosts, 6);
  const officialSource = safeExternalUrl(post.officialSourceUrl || post.officialWebsite);
  const applyUrl = isPyq || isSyllabus ? '' : safeExternalUrl(post.applyLink);
  const notifUrl = safeExternalUrl(post.notificationPdf || post.notificationLink);
  const admitUrl = safeExternalUrl(post.admitCardLink);
  const resultUrl = safeExternalUrl(post.resultLink);
  const answerKeyUrl = safeExternalUrl(post.answerKeyLink);
  const officialSiteUrl = safeExternalUrl(post.officialWebsite);

  const realVacancy = isPyq || isSyllabus ? '' : nonEmptyRealValue(post.vacancy);
  const realQualification = nonEmptyRealValue(post.qualification);
  const realAgeLimit = isPyq ? '' : nonEmptyRealValue(post.ageLimit);
  const realSalary = isPyq ? '' : nonEmptyRealValue(post.salary);
  const realStartDate = isPyq || isSyllabus ? '' : nonEmptyRealValue(post.applicationStartDate);
  const realLastDate = isPyq || isSyllabus ? '' : nonEmptyRealValue(post.applicationLastDate);
  const realExamDate = nonEmptyRealValue(post.examDate);
  const realFee = isPyq ? '' : nonEmptyRealValue(post.applicationFee);
  const realHowToApply = isPyq ? '' : nonEmptyRealValue(post.howToApply);

  const summaryRows: Array<[string, string]> = [];
  if (post.organization) summaryRows.push(['विभाग / आयोग (Organization)', post.organization]);
  summaryRows.push(['श्रेणी (Category)', catName]);
  if (isPyq) {
    summaryRows.push(['सामग्री प्रकार (Resource Type)', 'पिछले वर्ष का प्रश्न पत्र (Previous Year Question Paper)']);
    if (realQualification) summaryRows.push(['परीक्षा स्तर / योग्यता', realQualification]);
    if (realExamDate) summaryRows.push(['परीक्षा तिथि (Exam Date)', realExamDate]);
  } else {
    if (realVacancy) summaryRows.push(['कुल पद (Vacancy)', realVacancy]);
    if (realQualification) summaryRows.push(['शैक्षणिक योग्यता (Qualification)', realQualification]);
    if (realAgeLimit) summaryRows.push(['आयु सीमा (Age Limit)', realAgeLimit]);
    if (realSalary) summaryRows.push(['वेतनमान (Salary)', realSalary]);
    if (realStartDate) summaryRows.push(['आवेदन प्रारंभ तिथि', realStartDate]);
    if (realLastDate) summaryRows.push(['आवेदन अंतिम तिथि', realLastDate]);
    if (realExamDate) summaryRows.push(['परीक्षा तिथि (Exam Date)', realExamDate]);
    if (realFee) summaryRows.push(['आवेदन शुल्क (Fee)', realFee]);
  }

  const articleHtml = buildSharedShell(
    `
      <nav aria-label="Breadcrumb" class="text-xs text-slate-500">
        <a href="/" class="hover:underline">होम</a> /
        <a href="${escapeAttr(catHref)}" class="hover:underline">${escapeHtml(catName)}</a> /
        <span>${escapeHtml(post.titleHindi || post.title)}</span>
      </nav>
      <article class="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 space-y-6">
        <header class="space-y-2 border-b border-slate-100 pb-4">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="px-2.5 py-1 rounded-md bg-blue-50 text-blue-900 font-bold">${escapeHtml(catName)}</span>
            ${
              isPyq
                ? '<span class="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-800 font-bold">Previous Year Question Paper</span>'
                : isSyllabus
                  ? `<span class="px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 font-bold">${escapeHtml(getPostTypeMeta(post.postType).labelHindi)}</span>`
                  : deadline.isClosed
                    ? '<span class="px-2.5 py-1 rounded-md bg-slate-200 text-slate-800 font-bold">आवेदन बंद (Closed)</span>'
                    : '<span class="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 font-bold">सक्रिय अपडेट (Active)</span>'
            }
          </div>
          <h1 class="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">${escapeHtml(
            post.titleHindi || post.title
          )}</h1>
          ${
            post.title && post.titleHindi && post.title !== post.titleHindi
              ? `<p class="text-sm font-medium text-slate-600">${escapeHtml(post.title)}</p>`
              : ''
          }
          ${post.excerpt ? `<p class="text-sm text-slate-700 leading-relaxed pt-1">${escapeHtml(stripHtml(post.excerpt))}</p>` : ''}
        </header>

        ${
          isPyq
            ? `<div class="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm text-slate-800">
                 <strong>अध्ययन संदर्भ सूचना:</strong> यह पृष्ठ अभ्यर्थियों की परीक्षा तैयारी हेतु पिछले वर्ष के प्रश्न पत्र की संरचना, पाठ्यक्रम एवं परीक्षा पैटर्न प्रदान करता है। आधिकारिक प्रश्न पत्र व उत्तर कुंजी के लिए संबंधित आयोग/बोर्ड की आधिकारिक वेबसाइट देखें।
               </div>`
            : ''
        }

        ${
          summaryRows.length > 0
            ? `
          <section class="overflow-x-auto">
            <h2 class="text-base font-bold text-slate-900 mb-2">संक्षिप्त विवरण (Quick Summary)</h2>
            <table class="w-full text-xs sm:text-sm border border-slate-200">
              <tbody>
                ${summaryRows
                  .map(
                    ([k, v]) => `
                  <tr class="border-b border-slate-200">
                    <th class="text-left p-2.5 bg-slate-50 font-bold text-slate-800 w-1/3">${escapeHtml(k)}</th>
                    <td class="p-2.5 text-slate-700">${escapeHtml(v)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </section>
        `
            : ''
        }

        ${
          post.content
            ? `
          <section class="space-y-2">
            <h2 class="text-base font-bold text-slate-900">विस्तृत जानकारी (Detailed Overview)</h2>
            <div class="article-prose text-xs sm:text-sm text-slate-700 leading-relaxed">${sanitizeArticleHtml(
              post.content
            )}</div>
          </section>
        `
            : ''
        }

        ${
          !isPyq && nonEmptyRealValue(post.selectionProcess)
            ? `<section class="space-y-1"><h2 class="text-base font-bold text-slate-900">चयन प्रक्रिया (Selection Process)</h2><p class="text-xs sm:text-sm text-slate-700 whitespace-pre-line">${escapeHtml(nonEmptyRealValue(post.selectionProcess))}</p></section>`
            : ''
        }
        ${
          nonEmptyRealValue(post.examPattern)
            ? `<section class="space-y-1"><h2 class="text-base font-bold text-slate-900">परीक्षा पैटर्न (Exam Pattern)</h2><p class="text-xs sm:text-sm text-slate-700 whitespace-pre-line">${escapeHtml(nonEmptyRealValue(post.examPattern))}</p></section>`
            : ''
        }
        ${
          nonEmptyRealValue(post.syllabus)
            ? `<section class="space-y-1"><h2 class="text-base font-bold text-slate-900">पाठ्यक्रम (Syllabus)</h2><p class="text-xs sm:text-sm text-slate-700 whitespace-pre-line">${escapeHtml(nonEmptyRealValue(post.syllabus))}</p></section>`
            : ''
        }
        ${
          realHowToApply
            ? `<section class="space-y-1"><h2 class="text-base font-bold text-slate-900">आवेदन प्रक्रिया (How to Apply)</h2><p class="text-xs sm:text-sm text-slate-700 whitespace-pre-line">${escapeHtml(realHowToApply)}</p></section>`
            : ''
        }

        <section class="border-t border-slate-200 pt-4">
          <h2 class="text-base font-bold text-slate-900 mb-2">महत्वपूर्ण आधिकारिक लिंक (Official Links)</h2>
          <ul class="space-y-2 text-sm">
            ${applyUrl ? `<li><a href="${escapeAttr(applyUrl)}" target="_blank" rel="noopener noreferrer" class="text-blue-700 font-semibold hover:underline">${deadline.isClosed ? 'आधिकारिक आवेदन पोर्टल (आवेदन अवधि समाप्त / Closed)' : 'ऑनलाइन आवेदन करें (Apply Online)'}</a></li>` : ''}
            ${notifUrl ? `<li><a href="${escapeAttr(notifUrl)}" target="_blank" rel="noopener noreferrer" class="text-blue-700 font-semibold hover:underline">${isPyq ? 'आधिकारिक प्रश्न पत्र / पोर्टल लिंक (Official Question Paper / Portal)' : isExamCalendarCategory ? 'MPESB परीक्षा कैलेंडर' : 'आधिकारिक अधिसूचना पीडीएफ (Official Notification PDF)'}</a></li>` : ''}
            ${admitUrl ? `<li><a href="${escapeAttr(admitUrl)}" target="_blank" rel="noopener noreferrer" class="text-blue-700 font-semibold hover:underline">प्रवेश पत्र डाउनलोड करें (Download Admit Card)</a></li>` : ''}
            ${resultUrl ? `<li><a href="${escapeAttr(resultUrl)}" target="_blank" rel="noopener noreferrer" class="text-blue-700 font-semibold hover:underline">परीक्षा परिणाम देखें (Check Result)</a></li>` : ''}
            ${answerKeyUrl ? `<li><a href="${escapeAttr(answerKeyUrl)}" target="_blank" rel="noopener noreferrer" class="text-blue-700 font-semibold hover:underline">उत्तर कुंजी डाउनलोड करें (Download Answer Key)</a></li>` : ''}
            ${officialSiteUrl ? `<li><a href="${escapeAttr(officialSiteUrl)}" target="_blank" rel="noopener noreferrer" class="text-blue-700 font-semibold hover:underline">आधिकारिक वेबसाइट (Official Website)</a></li>` : ''}
          </ul>
          ${
            officialSource
              ? `<p class="text-xs text-slate-500 mt-3">सत्यापित आधिकारिक स्रोत (Official Source): <a href="${escapeAttr(officialSource)}" target="_blank" rel="noopener noreferrer" class="text-blue-700 underline">${escapeHtml(officialSource)}</a>${post.verifiedAt ? ` • सत्यापन तिथि: ${escapeHtml(formatDateToYMD(post.verifiedAt) || post.verifiedAt)}` : ''}</p>`
              : ''
          }
        </section>

        ${
          validFaqs.length > 0
            ? `
          <section class="border-t border-slate-200 pt-4 space-y-2.5">
            <h2 class="text-base font-bold text-slate-900">अक्सर पूछे जाने वाले प्रश्न (FAQs)</h2>
            ${validFaqs
              .map(
                f => `
              <div class="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <h3 class="font-bold text-xs sm:text-sm text-slate-900">${escapeHtml(f.question)}</h3>
                <p class="text-xs text-slate-700 mt-1">${escapeHtml(f.answer)}</p>
              </div>
            `
              )
              .join('')}
          </section>
        `
            : ''
        }
      </article>

      ${
        relatedPosts.length > 0
          ? `
        <section class="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-bold text-slate-900">संबंधित परीक्षा अपडेट (Related Updates)</h2>
            <a href="${escapeAttr(catHref)}" class="text-xs font-bold text-blue-700 hover:underline">${escapeHtml(catName)} देखें →</a>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            ${relatedPosts
              .map(
                rel => `
              <a href="/job/${escapeAttr(normalizePostSlug(rel.slug))}" class="p-3 rounded-xl border border-slate-200 hover:border-blue-400 block">
                <strong class="text-sm text-blue-800 font-bold block">${escapeHtml(rel.titleHindi || rel.title)}</strong>
                <span class="text-xs text-slate-500">${escapeHtml(rel.organization || 'MP Exam Update')}</span>
              </a>
            `
              )
              .join('')}
          </div>
        </section>
      `
          : ''
      }
    `,
    canonicalCategories
  );

  return {
    statusCode: 200,
    robotsTag: INDEX_ROBOTS,
    cacheControl: 'public, s-maxage=300, stale-while-revalidate=3600',
    canonicalUrl: postUrl,
    routeType: 'post',
    html: injectMetaIntoTemplate(baseHtml, {
      title: postTitle,
      description: cleanSummary,
      canonicalUrl: postUrl,
      robotsContent: INDEX_ROBOTS,
      ogType: 'article',
      ogImage: postOgImage,
      jsonLd: schemas,
      prerenderHtml: articleHtml
    })
  };
}

/**
 * Renders any route path cleanly using live published Firestore posts and categories.
 * Guarantees accurate HTTP status codes (200 / 301 / 404), self-referencing www canonicals,
 * accurate robots directives, valid JSON-LD, and crawlable semantic HTML.
 */
export function renderSsrRoute(
  rawPath: string,
  baseHtml: string,
  publishedPosts: Post[],
  categories: Category[]
): SsrRenderResult {
  const canonicalCategories = deduplicateCategories(categories);
  const pathOnly = (rawPath || '/').split('?')[0].split('#')[0];
  const cleanPath = pathOnly.replace(/^\/+/, '').replace(/\/+$/, '');
  const lowerPath = cleanPath.toLowerCase();

  // 1. Canonical 301 redirects for singular aliases and /post/:slug
  const singularRedirectMap: Record<string, string> = {
    'admit-card': '/admit-cards',
    result: '/results',
    'answer-key': '/answer-keys',
    admission: '/admissions',
    category: '/categories',
    'mp-job': '/mp-jobs',
    'central-job': '/central-jobs',
    syllabus: '/category/syllabus'
  };
  if (singularRedirectMap[lowerPath]) {
    const target = `${BASE_URL}${singularRedirectMap[lowerPath]}`;
    return {
      statusCode: 301,
      redirectLocation: target,
      robotsTag: INDEX_ROBOTS,
      cacheControl: 'public, max-age=86400',
      canonicalUrl: target,
      routeType: 'redirect',
      html: ''
    };
  }
  if (lowerPath.startsWith('post/')) {
    const slug = normalizePostSlug(cleanPath.slice(5));
    if (slug) {
      const target = `${BASE_URL}/job/${slug}`;
      return {
        statusCode: 301,
        redirectLocation: target,
        robotsTag: INDEX_ROBOTS,
        cacheControl: 'public, max-age=86400',
        canonicalUrl: target,
        routeType: 'redirect',
        html: ''
      };
    }
  }

  // 2. Private / Auth / Noindex utility routes (MUST return HTTP 200 + noindex, nofollow — NEVER 404)
  if (lowerPath === 'admin' || lowerPath.startsWith('admin/')) {
    const canonical = normalizeCanonicalUrl(`${BASE_URL}/${cleanPath}`, BASE_URL);
    return {
      statusCode: 200,
      robotsTag: 'noindex, nofollow',
      cacheControl: 'no-store, private',
      canonicalUrl: canonical,
      routeType: 'admin',
      html: injectMetaIntoTemplate(baseHtml, {
        title: 'Admin Portal | MP Exam Update',
        description: 'MP Exam Update authorized administration portal.',
        canonicalUrl: canonical,
        robotsContent: 'noindex, nofollow',
        ogType: 'website',
        prerenderHtml: '<div class="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6"><p>Loading Admin Portal…</p></div>'
      })
    };
  }

  if (lowerPath === 'reset-password' || lowerPath.startsWith('reset-password/')) {
    const canonical = `${BASE_URL}/reset-password`;
    return {
      statusCode: 200,
      robotsTag: 'noindex, nofollow',
      cacheControl: 'no-store, private',
      canonicalUrl: canonical,
      routeType: 'reset-password',
      html: injectMetaIntoTemplate(baseHtml, {
        title: 'Reset Password | MP Exam Update',
        description: 'Secure account password reset utility for authorized MP Exam Update staff.',
        canonicalUrl: canonical,
        robotsContent: 'noindex, nofollow',
        ogType: 'website',
        prerenderHtml: '<div class="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6"><p>Loading Password Reset…</p></div>'
      })
    };
  }

  if (lowerPath === 'search' || lowerPath === 'saved-jobs') {
    const canonical = `${BASE_URL}/${lowerPath}`;
    return {
      statusCode: 200,
      robotsTag: 'noindex, follow',
      cacheControl: 'public, s-maxage=60, stale-while-revalidate=300',
      canonicalUrl: canonical,
      routeType: lowerPath,
      html: injectMetaIntoTemplate(baseHtml, {
        title: lowerPath === 'search' ? 'खोज (Search) | MP Exam Update' : 'सहेजी गई नौकरियां (Saved Jobs) | MP Exam Update',
        description: 'MP Exam Update पर सरकारी नौकरी, एडमिट कार्ड, परिणाम और पिछले वर्ष के पेपर खोजें।',
        canonicalUrl: canonical,
        robotsContent: 'noindex, follow',
        ogType: 'website'
      })
    };
  }

  // 3. Homepage
  if (cleanPath === '') {
    const homepageSchema = [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        '@id': `${BASE_URL}/#website`,
        name: 'MP Exam Update',
        url: `${BASE_URL}/`,
        description: 'मध्य प्रदेश सरकारी नौकरी, MPPSC, MPESB व्यापम भर्ती एवं प्रवेश पत्र पोर्टल',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${BASE_URL}/search?q={search_term_string}`,
          'query-input': 'required name=search_term_string'
        }
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': `${BASE_URL}/#organization`,
        name: 'MP Exam Update',
        url: `${BASE_URL}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${BASE_URL}/og-banner.png`,
          width: 1200,
          height: 630
        }
      }
    ];
    const pyqPreviewPosts = publishedPosts.filter(p => p.postType === 'previous_paper').slice(0, 12);
    const homeHtml = buildSharedShell(
      `
        <section class="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
          <h1 class="text-2xl sm:text-3xl font-black text-slate-900">मध्य प्रदेश सरकारी नौकरी एवं परीक्षा पोर्टल 2026 (MP Exam Update)</h1>
          <p class="text-slate-600 text-sm leading-relaxed">
            MPPSC, MPESB (व्यापम), एमपी पुलिस, शिक्षक भर्ती, केंद्र सरकार की भर्तियों (SSC, RRB, UPSC, Banking), प्रवेश पत्र, परीक्षा परिणाम एवं पिछले वर्ष के प्रश्न पत्रों की प्रामाणिक जानकारी।
          </p>
          <div class="flex flex-wrap gap-2 pt-2">
            <a href="/mp-jobs" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">MP सरकारी नौकरी</a>
            <a href="/central-jobs" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">केंद्र सरकार नौकरी</a>
            <a href="/exam-calendar" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">परीक्षा कैलेंडर</a>
            ${canonicalCategories
              .map(
                c =>
                  `<a href="${escapeAttr(getCategoryHref(c.slug))}" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">${escapeHtml(
                    c.nameHindi
                  )}</a>`
              )
              .join('')}
          </div>
        </section>
        <section class="space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-xl font-bold text-slate-900">नवीनतम सरकारी नौकरियां एवं परीक्षा अपडेट्स</h2>
            <a href="/jobs" class="text-sm font-bold text-blue-700 hover:underline">सभी भर्तियां देखें →</a>
          </div>
          ${renderPostsListHtml(publishedPosts, 'वर्तमान में कोई नई पोस्ट उपलब्ध नहीं है।', 40)}
        </section>
        ${
          pyqPreviewPosts.length > 0
            ? `<section class="space-y-4">
                 <div class="flex items-center justify-between">
                   <h2 class="text-xl font-bold text-slate-900">पिछले वर्ष के प्रश्न पत्र (Previous Year Papers)</h2>
                   <a href="/category/previous-papers" class="text-sm font-bold text-blue-700 hover:underline">सभी पेपर देखें →</a>
                 </div>
                 ${renderPostsListHtml(pyqPreviewPosts, '', 12)}
               </section>`
            : ''
        }
      `,
      canonicalCategories
    );

    return {
      statusCode: 200,
      robotsTag: INDEX_ROBOTS,
      cacheControl: 'public, s-maxage=300, stale-while-revalidate=3600',
      canonicalUrl: `${BASE_URL}/`,
      routeType: 'home',
      html: injectMetaIntoTemplate(baseHtml, {
        title: 'MP Exam Update - मध्य प्रदेश सरकारी नौकरी एवं परीक्षा पोर्टल 2026',
        description:
          'MP Exam Update: मध्य प्रदेश सरकारी नौकरी, MPPSC, MPESB (व्यापम), पुलिस भर्ती, शिक्षक भर्ती, एडमिट कार्ड, रिजल्ट, उत्तर कुंजी और पिछले वर्ष के पेपर।',
        canonicalUrl: `${BASE_URL}/`,
        robotsContent: INDEX_ROBOTS,
        ogType: 'website',
        jsonLd: homepageSchema,
        prerenderHtml: homeHtml
      })
    };
  }

  // 4. Individual Post Route (/job/:slug)
  if (lowerPath.startsWith('job/')) {
    const slug = normalizePostSlug(cleanPath.slice(4));
    const matchedPost = publishedPosts.find(
      p => p.status === 'published' && (normalizePostSlug(p.slug) === slug || p.id === slug)
    );
    if (!matchedPost) {
      return renderNotFoundResult(baseHtml, canonicalCategories, `/${cleanPath}`);
    }
    return renderPostPage(baseHtml, matchedPost, publishedPosts, canonicalCategories);
  }

  // 5. Category Route (/category/:slug)
  if (lowerPath.startsWith('category/')) {
    const rawSlug = cleanPath.slice(9);
    const canonicalSlug = normalizeCategorySlug(rawSlug);
    if (!canonicalSlug) {
      return renderNotFoundResult(baseHtml, canonicalCategories, `/${cleanPath}`);
    }
    if (HUB_ALIAS_CATEGORY_PATHS[canonicalSlug]) {
      const target = `${BASE_URL}${HUB_ALIAS_CATEGORY_PATHS[canonicalSlug]}`;
      return {
        statusCode: 301,
        redirectLocation: target,
        robotsTag: INDEX_ROBOTS,
        cacheControl: 'public, max-age=86400',
        canonicalUrl: target,
        routeType: 'redirect',
        html: ''
      };
    }
    if (canonicalSlug !== rawSlug.toLowerCase()) {
      const target = `${BASE_URL}/category/${canonicalSlug}`;
      return {
        statusCode: 301,
        redirectLocation: target,
        robotsTag: INDEX_ROBOTS,
        cacheControl: 'public, max-age=86400',
        canonicalUrl: target,
        routeType: 'redirect',
        html: ''
      };
    }

    const cat = canonicalCategories.find(c => c.slug === canonicalSlug || c.id === canonicalSlug);
    if (!cat) {
      return renderNotFoundResult(baseHtml, canonicalCategories, `/${cleanPath}`);
    }

    const matchingPosts = publishedPosts.filter(p => doesPostMatchCategory(p, cat, canonicalSlug));
    const catUrl = `${BASE_URL}/category/${canonicalSlug}`;
    const label = formatCategoryLabel(cat.nameHindi, cat.nameEnglish);
    const isMpesbHub = canonicalSlug === 'mpesb';
    const isPyqHub = canonicalSlug === 'previous-papers';
    const title = isMpesbHub
      ? 'MP Vyapam (MPESB) 2027 — Latest Vacancy, Admit Card, Results & Old Papers | MP Exam Update'
      : isPyqHub
        ? 'पिछले वर्ष के प्रश्न पत्र (Previous Year Papers) — MPPSC, MPESB, MP Police, CTET, SSC | MP Exam Update'
        : `${label} भर्ती एवं परीक्षा अपडेट | MP Exam Update`;
    const description = isMpesbHub
      ? 'MP Vyapam (MPESB) 2027 की नवीनतम भर्ती, परीक्षा कैलेंडर 2027, एडमिट कार्ड, परीक्षा परिणाम, उत्तर कुंजी और पुराने प्रश्न पत्र। स्वतंत्र शैक्षणिक सूचना पोर्टल।'
      : isPyqHub
        ? 'MPPSC, MPESB (व्यापम), MP Police, MPTET, CTET, SSC, Railway, Banking और UPSC के पिछले वर्ष के प्रश्न पत्र एवं परीक्षा पैटर्न एक ही स्थान पर।'
        : truncateText(
            `${cat.description || cat.nameHindi}। ${label} से जुड़ी नवीनतम सरकारी नौकरी, प्रवेश पत्र, परीक्षा तिथि, उत्तर कुंजी एवं पिछले वर्ष के प्रश्न पत्र।`,
            160
          );
    const robotsContent = matchingPosts.length > 0 ? INDEX_ROBOTS : 'noindex, follow';

    const catSchema = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: isMpesbHub
        ? 'MP Vyapam (MPESB) 2027 — Latest Vacancy, Admit Card, Results & Old Papers'
        : label,
      description,
      url: catUrl,
      breadcrumb: {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'होम', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'श्रेणियां', item: `${BASE_URL}/categories` },
          { '@type': 'ListItem', position: 3, name: cat.nameHindi, item: catUrl }
        ]
      }
    };

    const hubExtraHtml = isMpesbHub
      ? `<div class="flex flex-wrap gap-2 pt-2">
           <a href="/category/exam-calendar" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">MPESB परीक्षा कैलेंडर 2027</a>
           <a href="/category/previous-papers" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">पुराने प्रश्न पत्र (Old Papers)</a>
           <a href="/admit-cards" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">एडमिट कार्ड</a>
           <a href="/results" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">परीक्षा परिणाम</a>
         </div>
         <p class="text-xs text-slate-500 pt-1">नोट: यह MPESB (व्यापम) की आधिकारिक वेबसाइट नहीं है। आधिकारिक नियमपुस्तिका एवं आवेदन के लिए <a href="https://esb.mp.gov.in" target="_blank" rel="noopener noreferrer" class="text-blue-700 underline">esb.mp.gov.in</a> देखें।</p>`
      : isPyqHub
        ? `<div class="flex flex-wrap gap-2 pt-2">
             <a href="/category/mppsc" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">MPPSC</a>
             <a href="/category/mpesb" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">MPESB / व्यापम</a>
             <a href="/category/mp-police" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">MP Police</a>
             <a href="/category/teacher-jobs" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">MPTET / CTET</a>
             <a href="/central-jobs" class="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">SSC / Railway / Banking</a>
           </div>`
        : '';

    const catHtml = buildSharedShell(
      `
        <nav aria-label="Breadcrumb" class="text-xs text-slate-500">
          <a href="/" class="hover:underline">होम</a> /
          <a href="/categories" class="hover:underline">श्रेणियां</a> /
          <span>${escapeHtml(label)}</span>
        </nav>
        <section class="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
          <h1 class="text-2xl sm:text-3xl font-black text-slate-900">${escapeHtml(
            isMpesbHub ? 'MP Vyapam (MPESB) 2027 — भर्ती, परीक्षा कैलेंडर, एडमिट कार्ड एवं पुराने पेपर' : label
          )}</h1>
          <p class="text-slate-600 text-sm">${escapeHtml(
            isMpesbHub ? description : cat.description || `${cat.nameHindi} से संबंधित सत्यापित अपडेट एवं परीक्षा सूचनाएं।`
          )}</p>
          ${hubExtraHtml}
        </section>
        ${renderPostsListHtml(
          matchingPosts,
          `${cat.nameHindi} श्रेणी में वर्तमान में कोई प्रकाशित पोस्ट उपलब्ध नहीं है। नई आधिकारिक अधिसूचना जारी होते ही यहाँ प्रकाशित की जाएगी।`,
          120
        )}
      `,
      canonicalCategories
    );

    return {
      statusCode: 200,
      robotsTag: robotsContent,
      cacheControl: 'public, s-maxage=300, stale-while-revalidate=3600',
      canonicalUrl: catUrl,
      routeType: 'category',
      html: injectMetaIntoTemplate(baseHtml, {
        title,
        description,
        canonicalUrl: catUrl,
        robotsContent,
        ogType: 'website',
        jsonLd: catSchema,
        prerenderHtml: catHtml
      })
    };
  }

  // 6. Core Hub Pages
  const hubConfigs: Record<
    string,
    { title: string; heading: string; description: string; posts: Post[]; allowEmptyIndex?: boolean }
  > = {
    jobs: {
      title: 'मध्य प्रदेश नवीनतम सरकारी नौकरियां (MP Latest Govt Jobs) | MP Exam Update',
      heading: 'मध्य प्रदेश नवीनतम सरकारी नौकरियां (MP Latest Jobs)',
      description:
        'मध्य प्रदेश एवं केंद्र सरकार की नवीनतम सरकारी नौकरियां — MPPSC, MPESB (व्यापम), पुलिस, शिक्षक, SSC, RRB, UPSC एवं बैंकिंग भर्तियां।',
      posts: publishedPosts.filter(p => p.postType === 'job' || !p.postType),
      allowEmptyIndex: true
    },
    'admit-cards': {
      title: 'मध्य प्रदेश प्रवेश पत्र (MP Admit Card) डाउनलोड | MP Exam Update',
      heading: 'मध्य प्रदेश प्रवेश पत्र (MP Admit Cards)',
      description: 'MPPSC, MPESB (व्यापम), एमपी पुलिस, SSC, RRB एवं अन्य परीक्षाओं के आधिकारिक एडमिट कार्ड और परीक्षा तिथि सूचना।',
      posts: publishedPosts.filter(p => doesPostMatchCategory(p, null, 'admit-card'))
    },
    results: {
      title: 'मध्य प्रदेश परीक्षा परिणाम (MP Sarkari Results) | MP Exam Update',
      heading: 'मध्य प्रदेश परीक्षा परिणाम (MP Sarkari Results)',
      description: 'मध्य प्रदेश एवं केंद्रीय भर्ती परीक्षाओं के आधिकारिक परिणाम, मेरिट लिस्ट, स्कोरकार्ड और कट-ऑफ अंक।',
      posts: publishedPosts.filter(p => doesPostMatchCategory(p, null, 'results'))
    },
    'answer-keys': {
      title: 'मध्य प्रदेश परीक्षा उत्तर कुंजी (MP Answer Keys) | MP Exam Update',
      heading: 'मध्य प्रदेश परीक्षा उत्तर कुंजी (MP Answer Keys)',
      description: 'MPPSC, MPESB, पुलिस, SSC व केंद्रीय परीक्षाओं की आधिकारिक मॉडल उत्तर कुंजी और आपत्ति लिंक।',
      posts: publishedPosts.filter(p => doesPostMatchCategory(p, null, 'answer-key'))
    },
    admissions: {
      title: 'प्रवेश सूचना एवं काउंसलिंग (MP Admissions) | MP Exam Update',
      heading: 'प्रवेश सूचना एवं काउंसलिंग (MP Admissions)',
      description: 'मध्य प्रदेश विश्वविद्यालय, कॉलेज, बी.एड., डी.एल.एड. एवं प्रवेश परीक्षा काउंसलिंग अपडेट।',
      posts: publishedPosts.filter(p => p.postType === 'admission')
    },
    'mp-jobs': {
      title: 'मध्य प्रदेश सरकारी नौकरी (MP State Govt Jobs) | MP Exam Update',
      heading: 'मध्य प्रदेश सरकारी नौकरी (MP Government Jobs)',
      description: 'MPPSC, MPESB (व्यापम), एमपी पुलिस, शिक्षक भर्ती एवं मध्य प्रदेश शासन के विभागों की भर्तियां।',
      posts: publishedPosts.filter(p => (p.postType === 'job' || !p.postType) && isMpGovtPost(p))
    },
    'central-jobs': {
      title: 'केंद्र सरकार की नौकरियां (Central Govt Jobs) | MP Exam Update',
      heading: 'केंद्र सरकार की नौकरियां (Central Government Jobs)',
      description: 'SSC, रेलवे (RRB), बैंकिंग (SBI/IBPS), UPSC, Defence एवं अखिल भारतीय सरकारी भर्तियां।',
      posts: publishedPosts.filter(p => (p.postType === 'job' || !p.postType) && isCentralGovtPost(p))
    },
    'exam-calendar': {
      title: 'मध्य प्रदेश परीक्षा कैलेंडर (MP Exam Calendar) | MP Exam Update',
      heading: 'मध्य प्रदेश परीक्षा कैलेंडर (MP Exam Calendar)',
      description: 'आगामी सरकारी परीक्षा तिथियां, MPESB/MPPSC/RRB/UPSC परीक्षा कैलेंडर एवं आवेदन अंतिम तिथियों की सूची।',
      posts: publishedPosts.filter(
        p =>
          (p.postType === 'syllabus'
            ? Boolean((p.examDate || '').trim())
            : Boolean((p.examDate || '').trim() || (p.applicationLastDate || '').trim())) ||
          doesPostMatchCategory(p, null, 'exam-calendar')
      )
    },
    categories: {
      title: 'समस्त भर्ती श्रेणियां (All MP Job Categories) | MP Exam Update',
      heading: 'समस्त श्रेणियां एवं विभाग (All Recruitment Categories)',
      description: 'MPPSC, MPESB, पुलिस, शिक्षक, पटवारी, पंचायत, केंद्रीय नौकरियां, पिछले वर्ष के पेपर और परीक्षा कैलेंडर।',
      posts: publishedPosts,
      allowEmptyIndex: true
    }
  };

  if (hubConfigs[lowerPath]) {
    const hub = hubConfigs[lowerPath];
    const hubUrl = `${BASE_URL}/${lowerPath}`;
    const robotsContent = hub.allowEmptyIndex || hub.posts.length > 0 ? INDEX_ROBOTS : 'noindex, follow';

    const hubSchema = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: hub.heading,
      description: hub.description,
      url: hubUrl,
      breadcrumb: {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'होम', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: hub.heading, item: hubUrl }
        ]
      }
    };

    const hubBody =
      lowerPath === 'categories'
        ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            ${canonicalCategories
              .map(cat => {
                const label = formatCategoryLabel(cat.nameHindi, cat.nameEnglish);
                const href = getCategoryHref(cat.slug);
                return `
                <div class="bg-white p-5 rounded-xl border border-slate-200 space-y-2">
                  <h2 class="text-lg font-bold text-slate-900"><a href="${escapeAttr(href)}" class="text-blue-800 hover:underline">${escapeHtml(label)}</a></h2>
                  <p class="text-xs text-slate-600">${escapeHtml(cat.description || `${cat.nameHindi} से संबंधित अपडेट्स।`)}</p>
                </div>
              `;
              })
              .join('')}
          </div>
        `
        : renderPostsListHtml(hub.posts, 'वर्तमान में इस अनुभाग में कोई प्रकाशित अपडेट उपलब्ध नहीं है।');

    const hubHtml = buildSharedShell(
      `
        <nav aria-label="Breadcrumb" class="text-xs text-slate-500"><a href="/" class="hover:underline">होम</a> / <span>${escapeHtml(hub.heading)}</span></nav>
        <section class="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
          <h1 class="text-2xl sm:text-3xl font-black text-slate-900">${escapeHtml(hub.heading)}</h1>
          <p class="text-slate-600 text-sm">${escapeHtml(hub.description)}</p>
        </section>
        ${hubBody}
      `,
      canonicalCategories
    );

    return {
      statusCode: 200,
      robotsTag: robotsContent,
      cacheControl: 'public, s-maxage=300, stale-while-revalidate=3600',
      canonicalUrl: hubUrl,
      routeType: 'hub',
      html: injectMetaIntoTemplate(baseHtml, {
        title: hub.title,
        description: hub.description,
        canonicalUrl: hubUrl,
        robotsContent,
        ogType: 'website',
        jsonLd: hubSchema,
        prerenderHtml: hubHtml
      })
    };
  }

  // 7. Static Editorial & Legal Pages
  if (STATIC_PAGE_META[lowerPath]) {
    const page = STATIC_PAGE_META[lowerPath];
    const pageUrl = `${BASE_URL}/${lowerPath}`;
    const pageHtml = buildSharedShell(
      `
        <nav aria-label="Breadcrumb" class="text-xs text-slate-500"><a href="/" class="hover:underline">होम</a> / <span>${escapeHtml(page.heading)}</span></nav>
        <article class="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 space-y-4">
          <h1 class="text-2xl sm:text-3xl font-black text-slate-900">${escapeHtml(page.heading)}</h1>
          ${page.bodyHtml}
        </article>
      `,
      canonicalCategories
    );
    return {
      statusCode: 200,
      robotsTag: INDEX_ROBOTS,
      cacheControl: 'public, s-maxage=3600, stale-while-revalidate=86400',
      canonicalUrl: pageUrl,
      routeType: 'static',
      html: injectMetaIntoTemplate(baseHtml, {
        title: page.title,
        description: page.description,
        canonicalUrl: pageUrl,
        robotsContent: INDEX_ROBOTS,
        ogType: 'website',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': page.schemaType,
          name: page.heading,
          description: page.description,
          url: pageUrl
        },
        prerenderHtml: pageHtml
      })
    };
  }

  // 8. HTML Sitemap page (/sitemap)
  if (lowerPath === 'sitemap') {
    const pageUrl = `${BASE_URL}/sitemap`;
    const sitemapHtml = buildSharedShell(
      `
        <article class="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 space-y-5">
          <h1 class="text-2xl sm:text-3xl font-black text-slate-900">HTML साइटमैप (Sitemap) — MP Exam Update</h1>
          <section class="space-y-2">
            <h2 class="text-lg font-bold text-slate-900">प्रमुख श्रेणियां</h2>
            <ul class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-sm">
              ${canonicalCategories
                .map(c => `<li><a href="${escapeAttr(getCategoryHref(c.slug))}" class="text-blue-700 hover:underline">${escapeHtml(c.nameHindi)}</a></li>`)
                .join('')}
            </ul>
          </section>
          <section class="space-y-2">
            <h2 class="text-lg font-bold text-slate-900">सभी प्रकाशित अपडेट्स (${publishedPosts.length})</h2>
            <ul class="space-y-1.5 text-sm">
              ${publishedPosts
                .slice(0, 120)
                .map(p => `<li><a href="/job/${escapeAttr(normalizePostSlug(p.slug))}" class="text-blue-700 hover:underline">${escapeHtml(p.titleHindi || p.title)}</a></li>`)
                .join('')}
            </ul>
          </section>
        </article>
      `,
      canonicalCategories
    );
    return {
      statusCode: 200,
      robotsTag: INDEX_ROBOTS,
      cacheControl: 'public, s-maxage=600, stale-while-revalidate=3600',
      canonicalUrl: pageUrl,
      routeType: 'sitemap-html',
      html: injectMetaIntoTemplate(baseHtml, {
        title: 'HTML साइटमैप (Sitemap) | MP Exam Update',
        description: 'MP Exam Update की सभी भर्ती श्रेणियां, एडमिट कार्ड, परिणाम, पिछले वर्ष के पेपर और सक्रिय अधिसूचनाओं की पूर्ण सूची।',
        canonicalUrl: pageUrl,
        robotsContent: INDEX_ROBOTS,
        ogType: 'website',
        prerenderHtml: sitemapHtml
      })
    };
  }

  // 9. Tag pages (/tag/:tag)
  if (lowerPath.startsWith('tag/')) {
    const rawTag = decodeURIComponent(cleanPath.slice(4)).trim();
    const matchedPosts = publishedPosts.filter(p =>
      Array.isArray(p.tags) && p.tags.some(t => t.toLowerCase().trim() === rawTag.toLowerCase())
    );
    const tagUrl = normalizeCanonicalUrl(`${BASE_URL}/tag/${encodeURIComponent(rawTag)}`, BASE_URL);
    const robotsContent = matchedPosts.length > 0 ? INDEX_ROBOTS : 'noindex, follow';
    const tagHtml = buildSharedShell(
      `
        <section class="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
          <h1 class="text-2xl sm:text-3xl font-black text-slate-900">#${escapeHtml(rawTag)} — संबंधित परीक्षा अपडेट</h1>
        </section>
        ${renderPostsListHtml(matchedPosts, 'इस टैग के लिए वर्तमान में कोई प्रकाशित पोस्ट उपलब्ध नहीं है।')}
      `,
      canonicalCategories
    );
    return {
      statusCode: 200,
      robotsTag: robotsContent,
      cacheControl: 'public, s-maxage=300, stale-while-revalidate=3600',
      canonicalUrl: tagUrl,
      routeType: 'tag',
      html: injectMetaIntoTemplate(baseHtml, {
        title: `#${rawTag} परीक्षा अपडेट | MP Exam Update`,
        description: `#${rawTag} से संबंधित नवीनतम सरकारी नौकरी, प्रवेश पत्र एवं परीक्षा अपडेट।`,
        canonicalUrl: tagUrl,
        robotsContent,
        ogType: 'website',
        prerenderHtml: tagHtml
      })
    };
  }

  // 10. Genuine 404 for all unrecognized routes
  return renderNotFoundResult(baseHtml, canonicalCategories, `/${cleanPath}`);
}
