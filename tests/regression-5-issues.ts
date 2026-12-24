/**
 * Targeted regression test suite reproducing and verifying all 5 pending issues:
 * 1. HTTP 503 (no 200, no homepage canonical) during Firestore quota failures in src/api/renderHandler.ts
 * 2. HTTP 503 (no false 404) when single-post Firestore lookup fails temporarily
 * 3. Bounded pagination, shared TTL caching, in-flight dedupe, and single-doc slug lookup in src/services/storage.ts
 * 4. Preserved sanitized hyperlinks and tables (with XSS stripped) in src/services/ssrRenderer.ts
 * 5. No JobPosting schema on tentative/unconfirmed recruitment posts in src/utils/jobPostingSchema.ts
 *
 * Run with: npx tsx tests/regression-5-issues.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handleRenderRequest, resetRenderHandlerCache } from '../src/api/renderHandler';
import { sanitizeArticleHtml, renderSsrRoute } from '../src/services/ssrRenderer';
import { isEligibleJobPosting, isTentativeOrUnconfirmedJob } from '../src/utils/jobPostingSchema';
import type { Post, Category } from '../src/types';

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body = '';
  return {
    headers,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = String(v);
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    send(payload: string) {
      body = String(payload);
      return this;
    },
    end(payload?: string) {
      if (payload) body = String(payload);
      return this;
    }
  };
}

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: 'mpesb',
    nameHindi: 'MPESB / व्यापम',
    nameEnglish: 'MPESB',
    slug: 'mpesb',
    description: 'MPESB updates',
    order: 1,
    icon: 'Briefcase'
  }
];

const CONFIRMED_JOB: Post = {
  id: 'job_confirmed_1',
  title: 'MPESB Group 2 Recruitment 2026',
  titleHindi: 'MPESB ग्रुप 2 भर्ती 2026',
  slug: 'mpesb-group-2-recruitment-2026',
  excerpt: 'Official recruitment notification released for 500 posts.',
  content:
    '<h1>Overview</h1>' +
    '<p>Read <a href="/category/mpesb">all MPESB updates</a> and ' +
    '<a href="https://esb.mp.gov.in/rulebook.pdf" onclick="alert(1)">Official Rulebook</a>.</p>' +
    '<table><thead><tr><th scope="col">Post</th><th scope="col">Vacancies</th></tr></thead>' +
    '<tbody><tr><td colspan="1">Inspector</td><td>500</td></tr></tbody></table>' +
    '<script>window.evil=true;</script>' +
    '<iframe src="https://evil.example/embed"></iframe>' +
    '<p><a href="javascript:alert(1)">Unsafe Link</a></p>',
  category: 'mpesb',
  categoryId: 'mpesb',
  organization: 'MPESB',
  postType: 'job',
  applicationStartDate: '2026-12-01',
  applicationLastDate: '2027-02-28',
  examDate: '2027-04-15',
  vacancy: '500',
  qualification: 'Graduate',
  ageLimit: '18-40 Years',
  applicationFee: 'Rs 500',
  salary: 'Rs 36,200',
  selectionProcess: 'Written Exam',
  examPattern: 'CBT 200 Marks',
  syllabus: 'General Studies',
  documentsRequired: 'Aadhaar',
  howToApply: 'Apply online via esb.mp.gov.in',
  applyLink: 'https://esb.mp.gov.in/apply',
  officialWebsite: 'https://esb.mp.gov.in/',
  status: 'published',
  featured: true,
  viewCount: 100,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  publishedAt: '2026-12-01T00:00:00.000Z'
};

const SHELL_HTML =
  '<!doctype html><html lang="hi"><head><title>MP Exam Update</title>' +
  '<meta name="description" content="home" />' +
  '<link rel="canonical" href="https://www.mpexamupdates.in/" />' +
  '<meta name="robots" content="index, follow" />' +
  '<meta property="og:title" content="" /><meta property="og:description" content="" />' +
  '<meta property="og:type" content="website" /><meta property="og:url" content="https://www.mpexamupdates.in/" />' +
  '<meta property="og:image" content="https://www.mpexamupdates.in/og-banner.png" />' +
  '<meta name="twitter:title" content="" /><meta name="twitter:description" content="" />' +
  '<meta name="twitter:image" content="https://www.mpexamupdates.in/og-banner.png" />' +
  '<script id="seo-json-ld" type="application/ld+json">{"@type":"WebSite"}</script>' +
  '</head><body><div id="root"><!--PRERENDER_START--><!--PRERENDER_END--></div></body></html>';

let passed = 0;
const failures: string[] = [];

function check(cond: boolean, name: string) {
  if (cond) {
    passed += 1;
  } else {
    failures.push(name);
    console.error('FAIL:', name);
  }
}

async function run() {
  // ------------------------------------------------------------------
  // ISSUE 1: HTTP 503 (no 200, no homepage canonical) on Firestore quota failure
  // ------------------------------------------------------------------
  resetRenderHandlerCache();
  const resQuotaJob = createMockRes();
  await handleRenderRequest(
    { url: '/job/mpesb-group-2-recruitment-2026', headers: { host: 'www.mpexamupdates.in' } },
    resQuotaJob,
    {
      loadTemplate: () => SHELL_HTML,
      fetchDataset: async () => {
        const err: any = new Error('Quota exceeded.');
        err.code = 'resource-exhausted';
        throw err;
      }
    }
  );
  check(resQuotaJob.statusCode === 503, 'Issue 1: quota failure returns HTTP 503 (not 200)');
  check(resQuotaJob.headers['x-robots-tag'] === 'noindex, nofollow', 'Issue 1: X-Robots-Tag is noindex, nofollow');
  check(resQuotaJob.headers['cache-control'] === 'no-store', 'Issue 1: Cache-Control is no-store');
  check(Boolean(resQuotaJob.headers['retry-after']), 'Issue 1: Retry-After header present');
  check(!/<link[^>]*rel=["']canonical["']/i.test(resQuotaJob.body), 'Issue 1: no homepage canonical tag on 503 HTML');
  check(!resQuotaJob.body.includes('"@type":"WebSite"') && !resQuotaJob.body.includes('"@type":"JobPosting"'), 'Issue 1: no fake homepage/JobPosting JSON-LD on 503 HTML');

  // ------------------------------------------------------------------
  // ISSUE 2: Prevent false HTTP 404 when single-post lookup fails temporarily
  // ------------------------------------------------------------------
  const resLookupErr = createMockRes();
  await handleRenderRequest(
    { url: '/job/brand-new-post-2026', headers: { host: 'www.mpexamupdates.in' } },
    resLookupErr,
    {
      loadTemplate: () => SHELL_HTML,
      fetchDataset: async () => ({ posts: [CONFIRMED_JOB], categories: SAMPLE_CATEGORIES }),
      fetchPostBySlug: async () => ({ status: 'error', error: new Error('UNAVAILABLE') })
    }
  );
  check(resLookupErr.statusCode === 503, 'Issue 2: temporary lookup error returns HTTP 503 (not false 404)');
  check(resLookupErr.headers['x-robots-tag'] === 'noindex, nofollow', 'Issue 2: lookup error sets noindex, nofollow');
  check(!/<link[^>]*rel=["']canonical["']/i.test(resLookupErr.body), 'Issue 2: lookup error omits homepage canonical');

  const resRealNotFound = createMockRes();
  await handleRenderRequest(
    { url: '/job/definitely-missing-post-xyz', headers: { host: 'www.mpexamupdates.in' } },
    resRealNotFound,
    {
      loadTemplate: () => SHELL_HTML,
      fetchDataset: async () => ({ posts: [CONFIRMED_JOB], categories: SAMPLE_CATEGORIES }),
      fetchPostBySlug: async () => ({ status: 'not_found' })
    }
  );
  check(resRealNotFound.statusCode === 404, 'Issue 2: confirmed missing post still returns HTTP 404');
  check(resRealNotFound.headers['x-robots-tag'] === 'noindex, follow', 'Issue 2: genuine 404 keeps noindex, follow');

  // ------------------------------------------------------------------
  // ISSUE 3: Bounded pagination, shared caching & single-doc slug lookup in src/services/storage.ts
  // ------------------------------------------------------------------
  const storageSrc = fs.readFileSync('src/services/storage.ts', 'utf8');
  check(storageSrc.includes('CACHE_TTL_MS = 15 * 60 * 1000'), 'Issue 3: storage uses 15m shared public TTL');
  check(!storageSrc.includes('MAX_PUBLIC_POSTS_CAP'), 'Issue 3: storage removes the old 200-post cap');
  check(storageSrc.includes('PUBLIC_PAGE_SIZE = 100') && storageSrc.includes('/api/public-data'), 'Issue 3: storage uses shared CDN endpoint with 100-doc paginated fallback');
  check(storageSrc.includes('memoryPageCache'), 'Issue 3: getPublishedPostsPage caches pages in memory');
  check(storageSrc.includes('inflightPagePromises'), 'Issue 3: getPublishedPostsPage deduplicates concurrent page requests');
  check(storageSrc.includes('BroadcastChannel'), 'Issue 3: cross-tab cache invalidation wired via BroadcastChannel');
  check(
    /export async function lookupPublishedPostBySlug[\s\S]{0,1800}fsLimit\(1\)/.test(storageSrc) &&
      /export async function getPostBySlug[\s\S]{0,200}lookupPublishedPostBySlug/.test(storageSrc),
    'Issue 3: lookupPublishedPostBySlug performs targeted single-document limit(1) lookup and getPostBySlug delegates to it'
  );
  check(
    !/export async function getPosts[\s\S]{0,1500}getDocs\(query\(\s*collection\(db,\s*'posts'\),\s*where\('status',\s*'==',\s*'published'\)\s*\)\)/.test(storageSrc),
    'Issue 3: getPosts no longer runs unbounded full-collection published scan'
  );

  // ------------------------------------------------------------------
  // ISSUE 4: Preserve sanitized article hyperlinks & tables in src/services/ssrRenderer.ts
  // ------------------------------------------------------------------
  const cleanHtml = sanitizeArticleHtml(CONFIRMED_JOB.content);
  check(cleanHtml.includes('<a href="/category/mpesb"'), 'Issue 4: internal hyperlink preserved');
  check(
    cleanHtml.includes('<a href="https://esb.mp.gov.in/rulebook.pdf"') && cleanHtml.includes('rel="noopener noreferrer"'),
    'Issue 4: external hyperlink preserved with rel="noopener noreferrer"'
  );
  check(cleanHtml.includes('<table') && cleanHtml.includes('<th ') && cleanHtml.includes('scope="col"') && cleanHtml.includes('<td '), 'Issue 4: table structure and safe scope preserved');
  check(cleanHtml.includes('<h2 ') && !/<h1[\s>]/i.test(cleanHtml), 'Issue 4: embedded H1 demoted to H2');
  check(!/<script/i.test(cleanHtml) && !/window\.evil/i.test(cleanHtml), 'Issue 4: script tag and payload stripped');
  check(!/<iframe/i.test(cleanHtml), 'Issue 4: iframe stripped');
  check(!/onclick=/i.test(cleanHtml), 'Issue 4: inline onclick handler stripped');
  check(!/javascript:/i.test(cleanHtml), 'Issue 4: javascript: URL blocked');

  const ssrJob = renderSsrRoute('/job/mpesb-group-2-recruitment-2026', SHELL_HTML, [CONFIRMED_JOB], SAMPLE_CATEGORIES);
  check(ssrJob.statusCode === 200, 'Issue 4: SSR job route returns 200');
  check(ssrJob.html.includes('<a href="https://esb.mp.gov.in/rulebook.pdf"') && ssrJob.html.includes('<table '), 'Issue 4: rendered SSR HTML contains preserved link and table');

  // ------------------------------------------------------------------
  // ISSUE 5: Block JobPosting schema on tentative/unconfirmed recruitment posts
  // ------------------------------------------------------------------
  const tentativeVariants: Array<[string, Partial<Post>]> = [
    ['English tentative title', { ...CONFIRMED_JOB, title: 'MP Police Constable 2027 Tentative Recruitment', slug: 'mp-police-2027-tentative' }],
    ['English expected title', { ...CONFIRMED_JOB, title: 'MPESB Expected Vacancy 2027', slug: 'mpesb-expected-vacancy-2027' }],
    ['English proposed title', { ...CONFIRMED_JOB, title: 'Proposed Teacher Bharti 2027', slug: 'proposed-teacher-bharti-2027' }],
    ['Hindi अनुमानित title', { ...CONFIRMED_JOB, title: 'MP Patwari अनुमानित भर्ती 2027', slug: 'mp-patwari-2027' }],
    ['Hindi संभावित excerpt', { ...CONFIRMED_JOB, excerpt: 'यह संभावित भर्ती सूचना है, नोटिफिकेशन अभी जारी नहीं हुआ है।' }],
    ['TBA last date', { ...CONFIRMED_JOB, applicationLastDate: 'TBA', applicationStartDate: 'Soon' }],
    ['Draft status', { ...CONFIRMED_JOB, status: 'draft' }]
  ];

  for (const [label, post] of tentativeVariants) {
    check(isTentativeOrUnconfirmedJob(post) === true, `Issue 5: detects tentative (${label})`);
    check(isEligibleJobPosting(post) === false, `Issue 5: blocks JobPosting (${label})`);
  }

  check(isTentativeOrUnconfirmedJob(CONFIRMED_JOB) === false, 'Issue 5: confirmed job is NOT flagged tentative');
  check(isEligibleJobPosting(CONFIRMED_JOB) === true, 'Issue 5: confirmed active job IS eligible for JobPosting');
  check(/"@type"\s*:\s*"JobPosting"/.test(ssrJob.html), 'Issue 5: SSR emits JobPosting for confirmed active job');

  const tentativeJob = { ...CONFIRMED_JOB, slug: 'mp-police-2027-tentative', title: 'MP Police Constable 2027 Tentative Recruitment' };
  const ssrTentative = renderSsrRoute('/job/mp-police-2027-tentative', SHELL_HTML, [tentativeJob], SAMPLE_CATEGORIES);
  check(!/"@type"\s*:\s*"JobPosting"/.test(ssrTentative.html), 'Issue 5: SSR omits JobPosting for tentative job');
  check(/"@type"\s*:\s*"Article"/.test(ssrTentative.html), 'Issue 5: SSR keeps Article schema for tentative job');

  console.log(JSON.stringify({ passed, failed: failures.length, total: passed + failures.length, failures }, null, 2));
  if (failures.length > 0) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
