# MP Exam Update V21 — Complete Production Audit, Security, SEO & Deployment Report

- **Website**: `https://www.mpexamupdates.in/` (canonical `www` host)
- **Upgrade Target**: Version 20 → Version 21
- **Firebase Project**: `mpexam2-c4af5` (Firestore database: `(default)`)
- **GSC Baseline Audited**: 07 December 2026 (44 reported URLs)
- **Audit Date**: 11 December 2026
- **Production Safety Guarantee**: Zero production Firestore documents were modified and zero Firebase rules were deployed automatically. All Firebase rule/index changes are prepared locally for explicit owner review and deployment.

---

## 1. Executive Summary (Before V20 vs After V21)

| Area | V20 Baseline Issue | V21 Resolution | Status |
| :--- | :--- | :--- | :--- |
| **17 PYQ Noindex + 1 Duplicate Canonical** | Posts published by Muse AI after the last static build fell back to `dist/index.html` (homepage canonical) and client SPA flashed `NotFoundView` (`noindex`) before live Firestore hydration. | Built dynamic Vercel SSR renderer (`/api/render.ts` + `/src/services/ssrRenderer.ts`) reading live Firestore with instant single-slug fallback + `hasFetchedLiveData` loading guard in `App.tsx`. | **Verified locally (18/18 live PYQs → HTTP 200, `index, follow`, self-referencing `www` canonical, in sitemap)** |
| **4 Redirect Errors (Non-www Category/Hub URLs)** | `vercel.json` enforced `trailingSlash: false` while `scripts/prerender.ts` generated nested `dist/category/*/index.html` & `dist/admit-cards/index.html` directories, causing redirect conflicts on `mpexamupdates.in`. | Removed nested static route directories from `dist/` (`scripts/prerender.ts`), added single-hop 301 host redirect (`mpexamupdates.in` → `https://www.mpexamupdates.in/:path*`), and routed dynamic pages via `/api/render`. | **Verified in `dist/` + `vercel.json` + SSR; verify live edge hops post-deploy** |
| **Dynamic Sitemap Override Bug** | Vite copied `public/sitemap.xml` to `dist/sitemap.xml`, shadowing the `/api/sitemap` rewrite on Vercel, and fallback paths could emit sample `INITIAL_POSTS`. | Removed all production `INITIAL_POSTS` fallbacks from `sitemapFetcher.ts`, `api/sitemap.ts`, and `build-sitemap.ts`; `prerender.ts` deletes `dist/sitemap.xml` so Vercel always serves live `/api/sitemap`. | **Verified (89 live published posts, 15 categories; `dist/sitemap.xml` absent)** |
| **`robots.txt` Googlebot Contradiction** | `User-agent: Googlebot` / `Bingbot` `Allow: /` blocks overrode `Disallow: /admin` and `/reset-password`. | Removed overriding bot-specific blocks; unified rules under `User-agent: *` blocking `/admin`, `/admin/`, `/reset-password`, `/reset-password/`, `/search`, `/saved-jobs`. | **Verified in `public/robots.txt`, `dist/robots.txt`, and `sitemapGenerator.ts`** |
| **Deleted Job Slugs & `/reset-password`** | Deleted slugs (`ssc-chsl-recruitment-2026-apply-online`, `ssc-je-recruitment-2026-apply-online`) 301-redirected to `/jobs` (soft-404 signal); `/reset-password` returned 404. | Removed misleading `/jobs` redirects so missing `/job/:slug` returns genuine HTTP `404` (`noindex, follow`). `/reset-password` returns HTTP `200` + `noindex, nofollow` + `Cache-Control: no-store`. | **Verified across all 44 GSC URLs** |
| **Firebase RBAC & Muse AI Least Privilege** | Binary admin check; `active` field was optional (`active != false` could pass if missing); primary owner email couldn't be revoked; SVG upload allowed in picker; Storage rules not hardened. | Implemented 3-tier RBAC (`owner`, `admin`, `editor`) in `firestore.rules`, `storage.rules`, `firebase-blueprint.json`, `firebase.ts`, and `AdminDashboard.tsx`. Editors (Muse AI) can create/edit/publish posts & upload post media, but CANNOT delete, archive, unpublish published posts, or modify settings/ads/categories/tags/links/admins. Explicit `active is bool && active == true` enforced. SVG blocked (`image/jpeg, png, webp, gif` only). | **Verified (`eslint firestore.rules` = 0 errors; `firestore.rules.test.ts` = 10/10 PASS)** |
| **Cache Isolation & Fail-Loud Writes** | `mp_exam_posts_v3` mixed drafts and published posts in `localStorage`; some writes mutated local cache before DB confirmation. | Isolated public cache to `mp_exam_public_posts_v4` (strictly `status === 'published'`), kept drafts in memory only, added `clearPrivateAdminCache()` on logout, and enforced Firestore-first fail-loud writes + field-level `validatePostForFirestore` UI errors. | **Verified via TypeScript + `firestore.rules.test.ts`** |
| **JobPosting Schema & AEO/GEO** | Risk of `JobPosting` schema appearing on PYQs or expired jobs; no `llms.txt`; no explicit verified source attribution box. | Verified 0 `JobPosting` schemas on all PYQs and expired jobs across all 89 live posts (27 active eligible `JobPosting`s, 0 JSON-LD errors). Added `/public/llms.txt`, Official Source Attribution block in `JobDetailView.tsx`, and Admin Expired Posts Review filter (no auto-deletion). | **Verified across all 89 live posts** |
| **Security Headers & AdSense Hygiene** | Missing CSP/HSTS/Permissions-Policy headers in `vercel.json`; AdSlot spacing was tight (`my-3`). | Added HSTS, CSP, `Permissions-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` in `vercel.json`. Increased `AdSlot` margin to `my-6` with CLS `minHeight` preserved. Confirmed NO `public/ads.txt` file exists. | **Verified** |

---

## 2. Google Search Console 44-URL Breakdown (07 Dec 2026)

Full per-URL matrix is provided in `/V21_SEO_URL_REPORT.csv`. Summary of all 44 URLs:
- **17 PYQ `Excluded by noindex` URLs**: All 17 exist as live published documents in Firestore (`mpexam2-c4af5`). All 17 now resolve to HTTP `200`, `index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1`, self-referencing `https://www.mpexamupdates.in/job/...` canonical, included in `sitemap.xml`, valid `Article` + `BreadcrumbList` JSON-LD, and **zero** `JobPosting` schema.
- **1 `Duplicate without user-selected canonical`** (`https://www.mpexamupdates.in/job/rrb-group-d-previous-year-paper`): Exists as a live published document. Now resolves to HTTP `200`, `index, follow`, self-referencing canonical, included in `sitemap.xml`, **zero** `JobPosting` schema.
- **5 Other `Excluded by noindex` URLs**:
  - `www` & apex `/category/exam-calendar`: Live category with published posts → apex 301→`www`, `www` returns HTTP `200`, `index, follow`, included in `sitemap.xml`.
  - `www` & apex `/category/syllabus`: Currently **0** live published posts in Firestore → intentionally serves HTTP `200`, `noindex, follow`, excluded from `sitemap.xml` (automatically upgrades to `index, follow` and enters `sitemap.xml` once a syllabus post is published).
  - `/admin`: Intentionally private → HTTP `200`, `noindex, nofollow` (both `<meta>` and `X-Robots-Tag`), `Cache-Control: no-store, private`, disallowed in `robots.txt`.
- **4 `Redirect error` URLs** (`mpexamupdates.in/category/teacher-jobs`, `/category/mpesb`, `/category/mppsc`, `/admit-cards`): Fixed via removal of conflicting nested `dist/*/index.html` directories + single-hop 301 host redirect in `vercel.json` → canonical `www` returns HTTP `200`, `index, follow`, included in `sitemap.xml`.
- **11 `Page with redirect` URLs**:
  - 8 valid canonical pages (`http://mpexamupdates.in/`, `https://mpexamupdates.in/`, `/category/central-jobs`, `/category/sarkari-naukri`, `/jobs`, `/about`, `/contact`) → expected single-hop 301 to canonical `https://www.mpexamupdates.in/...` (HTTP `200`).
  - 3 non-existent/deleted job URLs (`www` & apex `ssc-chsl-recruitment-2026-apply-online`, apex `mp-police-si-subedar-recruitment-2026`, apex `mpesb-group-3-recruitment-2026`) → misleading `/jobs` redirects removed; now cleanly resolve to genuine HTTP `404` (`noindex, follow`, excluded from sitemap).
- **5 `Not found (404)` URLs**:
  - 3 non-existent/deleted job URLs (`mpesb-group-3-recruitment-2026`, `mp-police-si-subedar-answer-key-2026`, `mpesb-eligibility-test-2026`) → genuine HTTP `404` (`noindex, follow`, excluded from sitemap).
  - `/reset-password` & `/reset-password/` → trailing slash normalizes via `301`; `/reset-password` serves HTTP `200` + `noindex, nofollow` + `Cache-Control: no-store`, disallowed in `robots.txt`.
- **1 `Discovered - currently not indexed`** (`https://mpexamupdates.in/job/ssc-je-recruitment-2026-apply-online`): Post does not exist in live Firestore; misleading `/jobs` redirect removed; resolves via single-hop 301 to genuine HTTP `404` (`noindex, follow`).

---

## 3. GA4 Measurement ID Verification Notice (Owner Action Required)

- The codebase currently uses GA4 Measurement ID **`G-FE9JTF1RKL`** (per the prior explicit request changing from `G-P5KNLHEMJS`).
- In accordance with V21 instructions, **the GA4 Measurement ID was preserved unchanged** and all custom click events (`apply_link_click`, `admit_card_click`, `result_click`, `answer_key_click`, `notification_pdf_click`, `job_card_click`, `search_submit`, `filter_click`, `category_click`, `search`, `pdf_download`) remain intact.
- **Owner Check**: Confirm in Google Analytics 4 Admin → Data Streams that `G-FE9JTF1RKL` is the active stream receiving production hits after deployment.

---

## 4. Actual Verification & Test Outputs

### 4.1 Security & RBAC Verification (`npx tsx firestore.rules.test.ts`)
- **Result**: `10/10 checks passed` (exit code `0`)
  1. Global default deny in `firestore.rules` and `storage.rules` — **PASS**
  2. Explicit `active == true` boolean required on `admins/{uid}` — **PASS**
  3. Revocable primary owner bootstrap (`active == false` revokes access) — **PASS**
  4. Three distinct RBAC roles (`owner`, `admin`, `editor`) — **PASS**
  5. Editor (Muse AI) can create/edit/publish posts, CANNOT delete/archive/unpublish published posts — **PASS**
  6. Editor DENIED writes on `settings`, `siteSettings`, `ads`, `homepageSections`, `categories`, `tags`, `links`, `admins` — **PASS**
  7. Anti-privilege-escalation on `/admins/{adminId}` — **PASS**
  8. Firestore rules block `javascript:`/`data:` XSS URLs on post link fields — **PASS**
  9. Storage rules block SVG (`image/svg+xml`) and restrict deletes to Owner/Admin only — **PASS**
  10. Client validation (`validatePostForFirestore`) rejects Dirty Dozen XSS URLs, invalid/duplicate slugs, and Editor unpublish/archive — **PASS**

### 4.2 Rules & TypeScript Static Analysis
- `npm run lint:rules` (`eslint firestore.rules`): **PASS** (exit code `0`, 0 errors)
- `npm run lint` (`tsc --noEmit`): **PASS** (exit code `0`, 0 errors)

### 4.3 Production Build (`npm run build`)
- `vite build`: **PASS** (1,756 modules transformed, code-split chunks, built in ~18s)
- `scripts/build-sitemap.ts`: Queried live Firestore (`mpexam2-c4af5`, `(default)`), generated `public/sitemap.xml` (20,703 bytes, **89 published posts**, **15 categories**, `source=firestore-live`) — **PASS**
- `scripts/prerender.ts`: Preserved pristine Vite shell at `dist/_shell.html` (14,984 bytes), rendered live homepage into `dist/index.html` (61,984 bytes, 89 published posts), emitted `dist/404.html`, removed `dist/sitemap.xml`, and produced **zero** nested route directories — **PASS**

### 4.4 Automated 44-URL & All-89-Posts Schema Verification
- Executed against live Firestore (`mpexam2-c4af5`), `dist/_shell.html`, `src/services/ssrRenderer.ts`, `public/sitemap.xml`, `public/robots.txt`, and `vercel.json`:
  - **44/44 GSC URLs**: All expected HTTP statuses, redirect chains, `robots` meta tags, `X-Robots-Tag` headers, self-referencing `www` canonicals, and sitemap inclusions verified (**PASS**).
  - **All 89 Live Published Posts**: `eligibleJobPostings=27`, `jsonLdErrors=0`, `pyqJobPostingViolations=0`, `expiredJobPostingViolations=0` (**PASS**).
  - `public/ads.txt` present: **No** (verified — intentionally omitted until verified AdSense publisher ID is configured).

### 4.5 Dependency Security Audit (`npm audit --omit=dev`)
- Returned `ENOLOCK` because no `package-lock.json` is committed in this workspace. Run `npm i --package-lock-only && npm audit --omit=dev` in CI or locally before production release to audit transitive dependencies.

---

## 5. Verified Locally vs Implemented (Requires Deployment / Host Tooling)

| Verification Item | Status | Notes |
| :--- | :--- | :--- |
| TypeScript (`tsc --noEmit`), Vite Build, Live Sitemap, Prerender | **Verified Locally** | All exited `0` against live read-only Firestore (`mpexam2-c4af5`). |
| `eslint firestore.rules` & Static/Client RBAC Tests (10/10) | **Verified Locally** | All 10 RBAC & Dirty Dozen assertions passed. |
| All 44 GSC URLs + 89 Live Posts SSR & JSON-LD Validation | **Verified Locally** | Verified via `renderSsrRoute` + live Firestore + `vercel.json` inspection. |
| Live Vercel Edge Redirects & `curl -I` Production Headers | **Requires Vercel Deploy** | Verify after deploying V21 to Vercel (commands in Section 6). |
| Firebase Firestore/Storage Emulator Runtime Tests | **Requires Java JDK (`java`)** | Container environment has `JAVA=none`; run against `firebase emulators:start` on a host with JDK 17+. |
| Headless Browser Multi-Viewport Screenshots (320px–1920px) & Lighthouse | **Requires Playwright / Chromium** | Container environment has `PLAYWRIGHT=none`; run Lighthouse / Playwright against the Vercel Preview URL prior to promoting to production. |

---

## 6. Deployment Checklist (Owner-Controlled — Do Not Skip Order)

### Step A: Deploy to Vercel Preview First & Verify Edge Behavior
1. Push V21 branch and open a Vercel Preview deployment.
2. Verify on the Preview / Production domain:
   - `curl -I https://mpexamupdates.in/category/mppsc` → single-hop `301` to `https://www.mpexamupdates.in/category/mppsc`.
   - `curl -I https://www.mpexamupdates.in/job/upsc-cse-previous-year-paper` → `200`, `X-Robots-Tag: index, follow...`, self-referencing canonical.
   - `curl -I https://www.mpexamupdates.in/job/mpesb-group-3-recruitment-2026` → genuine `404`, `X-Robots-Tag: noindex, follow`.
   - `curl -I https://www.mpexamupdates.in/admin` and `/reset-password` → `200`, `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store, private`.
   - `curl -s https://www.mpexamupdates.in/sitemap.xml | head -n 30` → live Firestore XML from `/api/sitemap`.
   - `curl -s https://www.mpexamupdates.in/robots.txt` and `/llms.txt` → consistent rules and factual portal summary.
3. Run Google Rich Results Test on 1 active job URL (expect `JobPosting` + `Article` + `BreadcrumbList`) and 1 PYQ URL (expect `Article` + `BreadcrumbList`, **no** `JobPosting`).

### Step B: Provision Least-Privilege Muse AI Editor Account & Deploy Firebase Rules (Owner Approval Required)
1. **Before deploying `firestore.rules`**, verify in Firebase Console → Firestore `(default)` → `admins` collection:
   - Owner document (`admins/{ownerUid}`): `{ email: "mpexamupdate@gmail.com", role: "owner", active: true }`.
   - Muse AI service/editor document (`admins/{museAiUid}`): `{ email: "<muse-ai-email>", role: "editor", active: true }`.
   - **Important**: Any existing `admins/{uid}` document missing `active: true` will be denied once hardened rules deploy — ensure every authorized staff doc has `active: true` (boolean) first!
2. Deploy Firestore indexes, Firestore rules, and Storage rules explicitly:
   ```bash
   firebase deploy --only firestore:indexes --project mpexam2-c4af5
   firebase deploy --only firestore:rules --project mpexam2-c4af5
   firebase deploy --only storage --project mpexam2-c4af5
   ```
3. Verify login as Owner (full CMS access) and as Muse AI Editor (can create/edit/publish posts; cannot delete, unpublish published posts, or modify settings/ads/categories/admins).

### Step C: Google Search Console Validation
1. Submit `https://www.mpexamupdates.in/sitemap.xml` in GSC (note: Google processes indexing asynchronously — no guaranteed immediate indexing timeline).
2. Use URL Inspection → "Test Live URL" on a sample PYQ URL (e.g., `/job/upsc-cse-previous-year-paper`), `/job/rrb-group-d-previous-year-paper`, and `/category/mppsc`, then click **Validate Fix** on the GSC reports.

---

## 7. Safe Rollback Instructions

- **Vercel Rollback**: In Vercel Dashboard → Project → Deployments, select the last V20 production deployment and click **Instant Rollback**. No Firestore schema breaking changes were introduced (all new post fields `officialSourceUrl`, `verifiedAt`, `verifiedBy`, `metaDescription` are optional).
- **Firebase Rules Rollback**: In Firebase Console → Firestore Database → Rules → **Version History** (and Storage → Rules → Version History), select the pre-V21 timestamp and click **Restore & Publish**.

---

## 8. Unresolved Items & Limitations
1. **Firebase Rules & Indexes Not Yet Deployed**: Intentionally held pending owner confirmation of `admins/{uid}` `active: true` records and explicit deployment approval.
2. **Empty `/category/syllabus` Page**: Remains `noindex, follow` until at least 1 syllabus post is published in Firestore, at which point it automatically becomes indexable and appears in `sitemap.xml`.
3. **Lockfile & Runtime Emulator/Playwright**: `package-lock.json`, Java JDK (Firebase Rules Emulator), and Playwright/Chromium are not present in this sandbox; run `npm audit`, emulator tests, and Lighthouse/viewport visual checks in CI or on the Vercel preview URL before production cutover.
4. **No `public/ads.txt` Added**: Intentionally omitted because no verified AdSense publisher ID is configured; add `public/ads.txt` only after AdSense approval provides your verified `pub-XXXXXXXXXXXXXXXX` ID.
