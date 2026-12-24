import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Category, Post } from '../src/types';
import {
  handlePublicDataRequest,
  resetPublicDataCache
} from '../src/api/publicDataHandler';
import { handleRenderRequest, resetRenderHandlerCache } from '../src/api/renderHandler';
import { renderSsrRoute, sanitizeArticleHtml } from '../src/services/ssrRenderer';
import {
  isEligibleJobPosting,
  isTentativeOrUnconfirmedJob
} from '../src/utils/jobPostingSchema';

interface MockRes {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  setHeader: (name: string, value: string) => void;
  status: (code: number) => MockRes;
  send: (payload: string) => MockRes;
  end: () => MockRes;
}

function createMockRes(): MockRes {
  const res: MockRes = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = String(value);
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    }
  };
  return res;
}

function makeCategories(): Category[] {
  return [
    {
      id: 'cat-jobs',
      slug: 'sarkari-naukri',
      nameHindi: 'सरकारी नौकरी',
      nameEnglish: 'Govt Jobs',
      description: 'Latest jobs',
      icon: 'Briefcase',
      order: 1
    }
  ];
}

function makePublishedPosts(count: number): Post[] {
  const posts: Post[] = [];
  const baseMs = Date.UTC(2026, 11, 20, 12, 0, 0);
  for (let i = 1; i <= count; i++) {
    const publishedAt = new Date(baseMs - i * 3600_000).toISOString();
    posts.push({
      id: `post_${i}`,
      title: `MP Govt Recruitment Post ${i}`,
      titleHindi: `एमपी सरकारी भर्ती पोस्ट ${i}`,
      slug: `mp-govt-recruitment-post-${i}`,
      postType: 'job',
      category: 'sarkari-naukri',
      categoryId: 'cat-jobs',
      categoryName: 'Govt Jobs',
      organization: 'MPESB',
      excerpt: `Confirmed recruitment details for post ${i}.`,
      content: `<p>Official notification released for recruitment ${i}. Apply online before the last date.</p>`,
      applyLink: `https://esb.mp.gov.in/apply-${i}`,
      notificationPdfLink: `https://esb.mp.gov.in/notif-${i}.pdf`,
      applicationStartDate: '2026-12-01',
      applicationLastDate: '2027-02-28',
      status: 'published',
      publishedAt,
      createdAt: publishedAt,
      updatedAt: publishedAt,
      views: i,
      tags: ['mpesb']
    } as unknown as Post);
  }
  return posts;
}

/**
 * Minimal strict HTML nesting & balance validator for sanitizer regression tests.
 * Ensures every non-void opening tag matches its exact closing tag in LIFO order.
 */
function assertBalancedHtml(html: string, label: string) {
  const voidTags = new Set(['br', 'hr', 'img', 'meta', 'link', 'input']);
  const tagRe = /<(\/?)([a-z0-9-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/gi;
  const stack: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(html)) !== null) {
    const isClose = Boolean(match[1]);
    const tag = match[2].toLowerCase();
    const isSelfClose = match[4] === '/';

    if (isClose) {
      assert.ok(
        !voidTags.has(tag),
        `[${label}] Unexpected closing void tag </${tag}> in: ${html}`
      );
      const top = stack.pop();
      assert.equal(
        top,
        tag,
        `[${label}] Mismatched closing tag </${tag}> (expected </${top || 'NONE'}>) in: ${html}`
      );
    } else if (!voidTags.has(tag) && !isSelfClose) {
      stack.push(tag);
    }
  }

  assert.equal(
    stack.length,
    0,
    `[${label}] Unclosed tags remaining [${stack.join(', ')}] in: ${html}`
  );
}

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

async function run() {
  const posts250 = makePublishedPosts(250);
  const categories = makeCategories();

  // =========================================================
  // 1. Shared CDN-cached public data handler (250+ posts!)
  // =========================================================
  await test('CDN /api/public-data returns all 250 published posts with shared CDN cache headers', async () => {
    resetPublicDataCache();
    const res = createMockRes();
    const mixedPosts: Post[] = [
      ...posts250,
      { ...posts250[0], id: 'draft_999', slug: 'secret-draft-post', status: 'draft' }
    ];

    await handlePublicDataRequest(
      { method: 'GET', url: '/api/public-data', query: {} },
      res,
      {
        fetchDataset: async () => ({
          posts: mixedPosts,
          categories,
          fetchedAt: Date.now()
        })
      }
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['cache-control'], 'public, s-maxage=300, stale-while-revalidate=3600');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.match(res.headers['content-type'] || '', /application\/json/);

    const payload = JSON.parse(res.body);
    assert.equal(payload.status, 'ok');
    assert.equal(payload.count, 250, 'All 250 published posts must be returned (no 200 cap, no drafts)');
    assert.equal(payload.posts.length, 250);
    assert.ok(payload.posts.some((p: Post) => p.slug === 'mp-govt-recruitment-post-250'));
    assert.ok(!payload.posts.some((p: Post) => p.id === 'draft_999'));
  });

  await test('CDN /api/public-data returns 503 + no-store on cold dataset failure', async () => {
    resetPublicDataCache();
    const res = createMockRes();
    await handlePublicDataRequest(
      { method: 'GET', url: '/api/public-data', query: {} },
      res,
      {
        fetchDataset: async () => {
          throw new Error('RESOURCE_EXHAUSTED: Quota exceeded');
        }
      }
    );
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['retry-after'], '120');
    assert.equal(JSON.parse(res.body).status, 'error');
  });

  await test('CDN /api/public-data?slug=... returns 200 for post #250, 404 for missing/draft, 503 on DB error', async () => {
    resetPublicDataCache();
    const post250 = posts250[249];

    const resFound = createMockRes();
    await handlePublicDataRequest(
      { method: 'GET', url: '/api/public-data?slug=mp-govt-recruitment-post-250', query: { slug: 'mp-govt-recruitment-post-250' } },
      resFound,
      { fetchPostBySlug: async () => ({ status: 'found', post: post250 }) }
    );
    assert.equal(resFound.statusCode, 200);
    assert.equal(resFound.headers['cache-control'], 'public, s-maxage=300, stale-while-revalidate=3600');
    assert.equal(JSON.parse(resFound.body).post.id, 'post_250');

    const resDraft = createMockRes();
    await handlePublicDataRequest(
      { method: 'GET', url: '/api/public-data?slug=draft-post', query: { slug: 'draft-post' } },
      resDraft,
      { fetchPostBySlug: async () => ({ status: 'found', post: { ...post250, status: 'draft' } }) }
    );
    assert.equal(resDraft.statusCode, 404);
    assert.equal(JSON.parse(resDraft.body).status, 'not_found');

    const resMissing = createMockRes();
    await handlePublicDataRequest(
      { method: 'GET', url: '/api/public-data?slug=no-such-job', query: { slug: 'no-such-job' } },
      resMissing,
      { fetchPostBySlug: async () => ({ status: 'not_found' }) }
    );
    assert.equal(resMissing.statusCode, 404);

    const resErr = createMockRes();
    await handlePublicDataRequest(
      { method: 'GET', url: '/api/public-data?slug=mp-govt-recruitment-post-250', query: { slug: 'mp-govt-recruitment-post-250' } },
      resErr,
      { fetchPostBySlug: async () => ({ status: 'error', error: new Error('timeout') }) }
    );
    assert.equal(resErr.statusCode, 503);
    assert.equal(resErr.headers['cache-control'], 'no-store');
    assert.equal(JSON.parse(resErr.body).status, 'error');

    const resInvalid = createMockRes();
    await handlePublicDataRequest(
      { method: 'GET', url: '/api/public-data?slug=../../etc/passwd', query: { slug: '../../etc/passwd' } },
      resInvalid,
      {
        fetchPostBySlug: async () => {
          throw new Error('Should not query Firestore on invalid slug');
        }
      }
    );
    assert.equal(resInvalid.statusCode, 404);
  });

  await test('CDN /api/public-data rejects non-GET/HEAD methods with 405', async () => {
    const res = createMockRes();
    await handlePublicDataRequest({ method: 'POST', url: '/api/public-data', query: {} }, res);
    assert.equal(res.statusCode, 405);
    assert.equal(res.headers['allow'], 'GET, HEAD');
  });

  // =========================================================
  // 2. 200-post cap removed & App.tsx + SSR support post #250
  // =========================================================
  await test('SSR render serves post #250 out of 250 posts with HTTP 200 and proper canonical', async () => {
    resetRenderHandlerCache();
    const res = createMockRes();
    const shell =
      '<!doctype html><html><head><title>Home</title><meta name="description" content="" /><link rel="canonical" href="https://www.mpexamupdates.in/" /><meta name="robots" content="index, follow" /><script id="seo-json-ld" type="application/ld+json">{}</script></head><body><div id="root"><!--PRERENDER_START--><!--PRERENDER_END--></div></body></html>';

    await handleRenderRequest(
      { url: '/job/mp-govt-recruitment-post-250', query: { __path: '/job/mp-govt-recruitment-post-250' } },
      res,
      {
        loadTemplate: () => shell,
        fetchDataset: async () => ({ posts: posts250, categories })
      }
    );

    assert.equal(res.statusCode, 200);
    assert.ok(res.body.includes('https://www.mpexamupdates.in/job/mp-govt-recruitment-post-250'));
    assert.ok(res.body.includes('MP Govt Recruitment Post 250'));
  });

  await test('storage.ts removes MAX_PUBLIC_POSTS_CAP=200, fetches /api/public-data first, and App.tsx wires lookupPublishedPostBySlug', () => {
    const storageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/storage.ts'), 'utf-8');
    assert.ok(!storageSrc.includes('MAX_PUBLIC_POSTS_CAP'), 'MAX_PUBLIC_POSTS_CAP must be removed');
    assert.ok(storageSrc.includes('/api/public-data'), 'storage.ts must use shared /api/public-data endpoint');
    assert.ok(storageSrc.includes('export async function lookupPublishedPostBySlug'), 'lookupPublishedPostBySlug must be exported');

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
    assert.ok(appSrc.includes('lookupPublishedPostBySlug'), 'App.tsx must import and call lookupPublishedPostBySlug');
    assert.ok(appSrc.includes("slugLookup.status === 'error'"), 'App.tsx must distinguish lookup errors from 404');
    assert.ok(appSrc.includes('<DataErrorState'), 'App.tsx must render DataErrorState on lookup errors');
  });

  // =========================================================
  // 3. JobPosting schema blocked when tentative info is ONLY in post.content
  // =========================================================
  await test('JobPosting schema is blocked when tentative/unconfirmed info appears ONLY in post.content (EN & HI)', () => {
    const baseJob: Post = {
      ...posts250[0],
      title: 'MP Police Sub Inspector Recruitment 2026',
      titleHindi: 'एमपी पुलिस सब इंस्पेक्टर भर्ती 2026',
      slug: 'mp-police-si-recruitment-2026',
      excerpt: 'Complete vacancy details and eligibility criteria.',
      applyLink: 'https://esb.mp.gov.in/apply-si',
      applicationStartDate: '2026-12-01',
      applicationLastDate: '2027-02-28'
    };

    const tentativeContents = [
      '<p>This recruitment is tentative and awaiting final clearance.</p>',
      '<p>The official notification has not been released yet.</p>',
      '<p><strong>Note:</strong> Proposed recruitment for 500 posts.</p>',
      '<p>Vacancies are purely tentative and unconfirmed at this stage.</p>',
      '<p>Expected notification will be published in March 2027.</p>',
      '<p>Application dates are yet to be announced.</p>',
      '<p>यह प्रस्तावित भर्ती है।</p>',
      '<p>आधिकारिक नोटिफिकेशन अभी जारी नहीं हुआ है।</p>',
      '<p>अनुमानित पद 1200 से अधिक हो सकते हैं।</p>',
      '<p>भर्ती अभी पुष्ट नहीं है।</p>'
    ];

    for (const html of tentativeContents) {
      const candidate: Post = { ...baseJob, content: html };
      assert.equal(isTentativeOrUnconfirmedJob(candidate), true, `Should detect tentative content: ${html}`);
      assert.equal(isEligibleJobPosting(candidate), false, `Should block JobPosting for content: ${html}`);
    }

    // Also verify SSR route emits NO JobPosting JSON-LD when tentative text is only in content
    const shell =
      '<!doctype html><html><head><title>Home</title><meta name="description" content="" /><link rel="canonical" href="https://www.mpexamupdates.in/" /><meta name="robots" content="index, follow" /><script id="seo-json-ld" type="application/ld+json">{}</script></head><body><div id="root"><!--PRERENDER_START--><!--PRERENDER_END--></div></body></html>';
    const tentativeSsr = renderSsrRoute(
      '/job/mp-police-si-recruitment-2026',
      shell,
      [{ ...baseJob, content: '<p>Official notification has not been issued yet.</p>' }],
      categories
    );
    assert.ok(!tentativeSsr.html.includes('"@type":"JobPosting"'), 'SSR must omit JobPosting when content is unconfirmed');
  });

  await test('Confirmed active job mentioning only "tentative exam date" or "expected cutoff" still emits JobPosting', () => {
    const confirmedJob: Post = {
      ...posts250[0],
      title: 'MPPSC State Service Recruitment 2026',
      slug: 'mppsc-state-service-recruitment-2026',
      excerpt: 'Official notification released. Apply online before last date.',
      content:
        '<p>Official notification has been released. The written exam date is tentative (likely June 2027). Expected cutoff is 72–76 marks. Tentative answer key will follow.</p>',
      applyLink: 'https://mppsc.mp.gov.in/apply-2026',
      applicationStartDate: '2026-12-01',
      applicationLastDate: '2027-02-28'
    };

    assert.equal(isTentativeOrUnconfirmedJob(confirmedJob), false);
    assert.equal(isEligibleJobPosting(confirmedJob), true);
  });

  // =========================================================
  // 4. SSR HTML sanitizer produces strictly balanced, safe HTML
  // =========================================================
  await test('sanitizeArticleHtml outputs balanced HTML for unsafe links, obfuscated URLs, unclosed tables, orphans, and self-closing tags', () => {
    const cases: Array<{ label: string; input: string; check?: (out: string) => void }> = [
      {
        label: 'javascript link downgraded to span',
        input: '<p><a href="javascript:alert(1)">Unsafe</a></p>',
        check: (out) => {
          assert.ok(!out.includes('</a>'), `Should not emit stray </a>: ${out}`);
          assert.ok(out.includes('<span>Unsafe</span>'), `Expected balanced <span>Unsafe</span>: ${out}`);
          assert.ok(!/javascript:/i.test(out));
        }
      },
      {
        label: 'entity-obfuscated javascript URL',
        input: '<a href="&#106;avascript:alert(1)" title="Click">Trick</a>',
        check: (out) => {
          assert.ok(!out.includes('<a '), `Must neutralize obfuscated javascript: href: ${out}`);
          assert.ok(!out.includes('</a>'), `Must close downgraded span with </span>: ${out}`);
          assert.ok(out.includes('</span>'));
        }
      },
      {
        label: 'double-encoded entity javascript URL',
        input: '<a href="&amp;#x6a;avascript:alert(1)">Double</a>',
        check: (out) => {
          assert.ok(!out.includes('<a '));
          assert.ok(out.includes('<span>Double</span>'));
        }
      },
      {
        label: 'unclosed table auto-closed with wrapper div',
        input: '<table><tr><td>Cell 1<td>Cell 2',
        check: (out) => {
          assert.ok(out.includes('<div class="overflow-x-auto my-3"><table'));
          assert.ok(out.endsWith('</table></div>'), `Must close table and wrapper div: ${out}`);
        }
      },
      {
        label: 'orphan closing tags removed',
        input: '</p></div></a><p>Valid text</p></span></table>',
        check: (out) => {
          assert.equal(out, '<p class="my-2">Valid text</p>');
        }
      },
      {
        label: 'self-closing table ignored',
        input: '<p>Before</p><table/><p>After</p>',
        check: (out) => {
          assert.ok(!out.includes('<table'));
          assert.ok(!out.includes('</table>'));
        }
      },
      {
        label: 'misnested tags unwound cleanly',
        input: '<b><i>Hello</b></i>',
        check: (out) => {
          assert.equal(out, '<b><i>Hello</i></b>');
        }
      },
      {
        label: 'valid links and tables preserved',
        input:
          '<h1>Overview</h1><p>Visit <a href="https://esb.mp.gov.in">MPESB</a> and <a href="/jobs">All Jobs</a>.</p><table><thead><tr><th scope="col">Post</th><th scope="col">Count</th></tr></thead><tbody><tr><td>SI</td><td>500</td></tr></tbody></table>',
        check: (out) => {
          assert.ok(!out.includes('<h1'), 'Embedded h1 must be demoted to h2');
          assert.ok(out.includes('<h2 '));
          assert.ok(out.includes('href="https://esb.mp.gov.in" target="_blank" rel="noopener noreferrer"'));
          assert.ok(out.includes('href="/jobs"'));
          assert.ok(out.includes('<table '));
          assert.ok(out.includes('</table></div>'));
        }
      },
      {
        label: 'unclosed script stripped completely',
        input: '<p>Safe</p><script>alert(1)',
        check: (out) => {
          assert.equal(out, '<p class="my-2">Safe</p>');
        }
      }
    ];

    for (const tc of cases) {
      const out = sanitizeArticleHtml(tc.input);
      assertBalancedHtml(out, tc.label);
      if (tc.check) tc.check(out);
    }
  });

  // =========================================================
  // 5. Verify bundled API output exists after build
  // =========================================================
  await test('api/public-data.js bundle exists and exports default handler', async () => {
    const bundlePath = path.resolve(process.cwd(), 'api/public-data.js');
    assert.ok(fs.existsSync(bundlePath), 'api/public-data.js must be generated by npm run build');
    const mod = await import(bundlePath);
    assert.equal(typeof mod.default, 'function');
    assert.equal(typeof mod.handlePublicDataRequest, 'function');
  });

  console.log(`\nV25 Regression Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
