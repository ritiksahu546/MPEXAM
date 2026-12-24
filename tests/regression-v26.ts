import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { handleRenderRequest, resetRenderHandlerCache } from '../src/api/renderHandler';
import { handlePublicDataRequest, resetPublicDataCache } from '../src/api/publicDataHandler';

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
  return {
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
}

const SHELL_HTML =
  '<!doctype html><html lang="hi"><head><meta charset="UTF-8" /><title>MP Exam Update</title><meta name="description" content="Home" /><link rel="canonical" href="https://www.mpexamupdates.in/" /><meta name="robots" content="index, follow" /><script id="seo-json-ld" type="application/ld+json">{}</script></head><body><div id="root"><!--PRERENDER_START--><!--PRERENDER_END--></div></body></html>';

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
  // 1. Source & bundle checks: NO direct getDoc(doc(db, 'posts', ...)) or documentId() fallback anywhere
  await test('No direct getDoc or documentId() fallback on posts exists in src/ or bundled api/*.js', () => {
    const files = [
      'src/api/renderHandler.ts',
      'src/api/publicDataHandler.ts',
      'src/services/storage.ts',
      'api/render.js',
      'api/public-data.js'
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      const codeOnly = content.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      assert.ok(
        !/getDoc\s*\(\s*doc\s*\(\s*db\s*,\s*['"]posts['"]/.test(codeOnly),
        `Direct getDoc on posts must not exist in ${rel}`
      );
      assert.ok(
        !/where\s*\(\s*documentId\s*\(/.test(codeOnly),
        `where(documentId(), ...) triggers permission-denied on missing docs in live rules; must not exist in ${rel}`
      );
      assert.ok(
        /where\s*\(\s*['"]id['"]\s*,\s*['"]==['"]/.test(codeOnly),
        `${rel} must use published-only where('id', '==', ...) query fallback`
      );
    }
  });

  // 2. Admin and reset-password shells render HTTP 200 independently of Firestore quota exhaustion
  await test('SSR /admin, /admin/*, /reset-password, /reset-password/* return HTTP 200 noindex during quota exhaustion without calling fetchDataset', async () => {
    const routes = [
      { path: '/admin', expectedType: 'admin' },
      { path: '/admin/', expectedType: 'admin' },
      { path: '/admin/posts', expectedType: 'admin' },
      { path: '/admin/login', expectedType: 'admin' },
      { path: '/ADMIN/settings', expectedType: 'admin' },
      { path: '/reset-password', expectedType: 'reset-password' },
      { path: '/reset-password/', expectedType: 'reset-password' },
      { path: '/reset-password/confirm', expectedType: 'reset-password' }
    ];

    for (const tc of routes) {
      resetRenderHandlerCache();
      let datasetCalls = 0;
      const res = createMockRes();
      await handleRenderRequest(
        { url: tc.path, query: { __path: tc.path } },
        res,
        {
          loadTemplate: () => SHELL_HTML,
          fetchDataset: async () => {
            datasetCalls += 1;
            const err: any = new Error('RESOURCE_EXHAUSTED: Quota exceeded');
            err.code = 'resource-exhausted';
            throw err;
          },
          fetchPostBySlug: async () => {
            throw new Error('Must not query single post for private/auth routes');
          }
        }
      );

      assert.equal(datasetCalls, 0, `${tc.path} must NOT trigger public fetchDataset()`);
      assert.equal(res.statusCode, 200, `${tc.path} must return HTTP 200 even during quota exhaustion`);
      assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow', `${tc.path} must stay noindex, nofollow`);
      assert.equal(res.headers['cache-control'], 'no-store, private', `${tc.path} must stay no-store, private`);
      assert.equal(res.headers['x-mpexam-route-type'], tc.expectedType);
      assert.ok(res.body.includes('<div id="root">'), `${tc.path} must serve SPA shell`);
    }
  });

  // 3. Public routes still return HTTP 503 during quota exhaustion (no homepage canonical)
  await test('Public routes still return HTTP 503 without homepage canonical during quota exhaustion', async () => {
    for (const pubPath of ['/', '/jobs', '/job/mp-police-2026']) {
      resetRenderHandlerCache();
      const res = createMockRes();
      await handleRenderRequest(
        { url: pubPath, query: { __path: pubPath } },
        res,
        {
          loadTemplate: () => SHELL_HTML,
          fetchDataset: async () => {
            const err: any = new Error('RESOURCE_EXHAUSTED: Quota exceeded');
            err.code = 'resource-exhausted';
            throw err;
          }
        }
      );
      assert.equal(res.statusCode, 503, `${pubPath} must return 503 on cold dataset outage`);
      assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow');
      assert.equal(res.headers['cache-control'], 'no-store');
      assert.ok(!res.body.includes('rel="canonical"'), `${pubPath} 503 must omit canonical tag`);
    }
  });

  // 4. Temporary post lookup error still returns HTTP 503 (never false 404)
  await test('Temporary single-post lookup error still returns HTTP 503 on /job/:slug', async () => {
    resetRenderHandlerCache();
    const res = createMockRes();
    await handleRenderRequest(
      { url: '/job/temp-db-error-post', query: { __path: '/job/temp-db-error-post' } },
      res,
      {
        loadTemplate: () => SHELL_HTML,
        fetchDataset: async () => ({ posts: [], categories: [] }),
        fetchPostBySlug: async () => ({ status: 'error', error: new Error('unavailable') })
      }
    );
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['cache-control'], 'no-store');
  });

  // 5. Client App.tsx preserves auth gating & renders admin/reset independently of dataError/isLoading
  await test('App.tsx renders reset-password and admin views before loading/error gates and requires currentUser for AdminDashboard', () => {
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const resetIdx = appSrc.indexOf('if (isResetPasswordRoute)');
    const adminIdx = appSrc.indexOf('if (isAdminRoute)');
    const loadingIdx = appSrc.indexOf('if (isLoading)');
    const errorIdx = appSrc.indexOf('if (dataError)');
    assert.ok(resetIdx > 0 && resetIdx < loadingIdx && resetIdx < errorIdx, 'ResetPasswordView must bypass loading/error gates');
    assert.ok(adminIdx > 0 && adminIdx < loadingIdx && adminIdx < errorIdx, 'Admin routes must bypass loading/error gates');
    assert.ok(appSrc.includes('if (!currentUser)') && appSrc.includes('<AdminLoginView'), 'AdminDashboard must stay behind authentication');
  });

  // 6. Live Firestore verification against bundled api/public-data.js & api/render.js
  const missingSlug = 'definitely-nonexistent-v26-check-99999';
  const apiPublicData = await import(path.resolve(process.cwd(), 'api/public-data.js'));
  const apiRender = await import(path.resolve(process.cwd(), 'api/render.js'));

  await test('Live bundled /api/public-data returns 404 (not 503) for a genuinely missing post', async () => {
    apiPublicData.resetPublicDataCache();
    const res = createMockRes();
    await apiPublicData.default(
      { method: 'GET', url: `/api/public-data?slug=${missingSlug}`, query: { slug: missingSlug } },
      res
    );
    assert.equal(res.statusCode, 404, `Expected genuine 404, got ${res.statusCode}: ${res.body}`);
    assert.equal(JSON.parse(res.body).status, 'not_found');
  });

  await test('Live bundled /api/render returns 404 (not 503) for a genuinely missing post', async () => {
    apiRender.resetRenderHandlerCache();
    const res = createMockRes();
    await apiRender.default(
      { url: `/job/${missingSlug}`, query: { __path: `/job/${missingSlug}` } },
      res
    );
    assert.equal(res.statusCode, 404, `Expected genuine 404, got ${res.statusCode}`);
    assert.equal(res.headers['x-robots-tag'], 'noindex, follow');
  });

  await test('Live bundled /api/public-data returns 200 and live /api/render returns 200 for an existing published post and /admin', async () => {
    apiPublicData.resetPublicDataCache();
    const resList = createMockRes();
    await apiPublicData.default({ method: 'GET', url: '/api/public-data', query: {} }, resList);
    assert.equal(resList.statusCode, 200);
    const listData = JSON.parse(resList.body);
    assert.ok(listData.count > 0 && Array.isArray(listData.posts), 'Expected live published posts');

    const samplePost = listData.posts[0];
    const resById = createMockRes();
    apiPublicData.resetPublicDataCache();
    await apiPublicData.default(
      { method: 'GET', url: `/api/public-data?slug=${samplePost.id}`, query: { slug: samplePost.id } },
      resById
    );
    assert.equal(resById.statusCode, 200, `Document ID lookup via published-only documentId() query should return 200 for ${samplePost.id}`);
    assert.equal(JSON.parse(resById.body).post.id, samplePost.id);

    const resAdmin = createMockRes();
    await apiRender.default({ url: '/admin', query: { __path: '/admin' } }, resAdmin);
    assert.equal(resAdmin.statusCode, 200);
    assert.equal(resAdmin.headers['x-robots-tag'], 'noindex, nofollow');

    const resReset = createMockRes();
    await apiRender.default({ url: '/reset-password', query: { __path: '/reset-password' } }, resReset);
    assert.equal(resReset.statusCode, 200);
    assert.equal(resReset.headers['x-robots-tag'], 'noindex, nofollow');

    // Keep source handler imports exercised cleanly too
    resetPublicDataCache();
    const resBad = createMockRes();
    await handlePublicDataRequest(
      { method: 'GET', url: '/api/public-data?slug=../bad', query: { slug: '../bad' } },
      resBad
    );
    assert.equal(resBad.statusCode, 404);
  });

  console.log(`\nV26 Regression Summary: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
