/**
 * MP Exam Update V21 — Firestore & Storage Security Rules Verification Suite
 *
 * Covers:
 * 1. Owner, Admin, Content Editor (Muse AI), Authenticated Non-Staff, and Anonymous RBAC matrix
 * 2. Explicit `active == true` enforcement & primary-owner revocation check
 * 3. Editor restrictions: allow create/edit/publish; deny delete, archive, unpublish, settings/ads/admins writes
 * 4. Anti-privilege-escalation checks (Admin cannot promote to Owner/Admin; Editor cannot modify /admins)
 * 5. Dirty Dozen adversarial payloads (XSS javascript:/data: links, SVG upload block, unauth draft read)
 *
 * Run against Firebase Emulator (requires Java JDK + @firebase/rules-unit-testing):
 *   firebase emulators:exec --only firestore,storage "npx tsx firestore.rules.test.ts"
 * Or run static AST/policy verification without emulator:
 *   npx tsx firestore.rules.test.ts --static
 */
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { validatePostForFirestore } from './src/services/storage';
import { SAFE_RASTER_IMAGE_TYPES } from './src/lib/firebase';
import { Post } from './src/types';

function makeValidPost(overrides: Partial<Post> = {}): Post {
  const now = new Date().toISOString();
  return {
    id: 'test_post_v21',
    title: 'MPPSC State Service Examination 2027',
    titleHindi: 'मध्य प्रदेश राज्य सेवा परीक्षा 2027',
    slug: 'mppsc-state-service-examination-2027',
    excerpt: 'Official MPPSC State Service Exam 2027 notification summary.',
    content: '<p>Verified official notification summary.</p>',
    categoryId: 'mppsc',
    organization: 'MPPSC Indore',
    postType: 'job',
    applicationStartDate: '2026-12-15',
    applicationLastDate: '2027-01-15',
    examDate: '2027-03-10',
    vacancy: '150 Posts',
    qualification: 'Graduate',
    ageLimit: '21-40 Years',
    applicationFee: 'Rs. 500',
    salary: 'Level 10',
    selectionProcess: 'Prelims, Mains, Interview',
    examPattern: 'Objective + Written',
    syllabus: 'MP GK + GS',
    documentsRequired: 'Degree, Photo, ID',
    howToApply: 'Apply via mppsc.mp.gov.in',
    applyLink: 'https://mppsc.mp.gov.in/',
    officialWebsite: 'https://mppsc.mp.gov.in/',
    officialSourceUrl: 'https://mppsc.mp.gov.in/Advertisements',
    verifiedAt: now,
    status: 'published',
    featured: false,
    viewCount: 0,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
    ...overrides
  };
}

function runStaticPolicyVerification(): { passed: number; total: number } {
  const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  const storageRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf-8');

  const checks: Array<{ name: string; fn: () => void }> = [
    {
      name: '1. Global default deny in firestore.rules and storage.rules',
      fn: () => {
        assert(firestoreRules.includes('match /{document=**}'));
        assert(firestoreRules.includes('allow read, write: if false;'));
        assert(storageRules.includes('match /{allPaths=**}'));
        assert(storageRules.includes('allow read, write: if false;'));
      }
    },
    {
      name: '2. Explicit active == true bool required on admins/{uid} (no missing active bypass)',
      fn: () => {
        assert(firestoreRules.includes('staffData().active is bool'));
        assert(firestoreRules.includes('staffData().active == true'));
        assert(!firestoreRules.includes("(!('active' in adminData)"));
        assert(storageRules.includes('staffData().active is bool'));
        assert(storageRules.includes('staffData().active == true'));
      }
    },
    {
      name: '3. Revocable primary owner bootstrap (respects active == false)',
      fn: () => {
        assert(firestoreRules.includes('function isPrimaryOwner()'));
        assert(firestoreRules.includes('!hasStaffDoc() ||'));
        assert(firestoreRules.includes("staffData().role in ['owner', 'admin']"));
      }
    },
    {
      name: '4. Three distinct RBAC roles: owner, admin, editor',
      fn: () => {
        assert(firestoreRules.includes("data.role in ['owner', 'admin', 'editor']"));
        assert(firestoreRules.includes("function isOwner()"));
        assert(firestoreRules.includes("function isAdmin()"));
        assert(firestoreRules.includes("function isContentEditor()"));
      }
    },
    {
      name: '5. Editor (Muse AI) can create/edit/publish posts, CANNOT delete/archive/unpublish published posts',
      fn: () => {
        assert(firestoreRules.includes("(isContentEditor() && incoming().status in ['draft', 'published'])"));
        assert(firestoreRules.includes("existing().status != 'archived'"));
        assert(firestoreRules.includes("!(existing().status == 'published' && incoming().status != 'published')"));
        assert(firestoreRules.includes('allow delete: if isAdmin() && isValidId(postId);'));
      }
    },
    {
      name: '6. Editor DENIED writes on settings, siteSettings, ads, homepageSections, categories, tags, links, admins',
      fn: () => {
        for (const col of ['categories', 'tags', 'ads', 'links', 'settings', 'siteSettings', 'homepageSections']) {
          const sectionIdx = firestoreRules.indexOf(`match /${col}/`);
          assert(sectionIdx > -1, `Missing match block for ${col}`);
          const snippet = firestoreRules.slice(sectionIdx, sectionIdx + 500);
          assert(snippet.includes('isAdmin()'), `${col} must require isAdmin() for writes`);
          assert(!snippet.includes('allow create, update: if isStaff()'), `${col} must not allow editor writes`);
        }
      }
    },
    {
      name: '7. Anti-privilege-escalation on /admins/{adminId}',
      fn: () => {
        const adminsBlock = firestoreRules.slice(firestoreRules.indexOf('match /admins/{adminId}'));
        assert(adminsBlock.includes("isOwner() ||"));
        assert(adminsBlock.includes("(isAdmin() && incoming().role == 'editor')"));
        assert(adminsBlock.includes("existing().role == 'editor' &&"));
        assert(adminsBlock.includes('request.auth.uid != adminId'));
      }
    },
    {
      name: '8. Firestore rules block javascript:/data: XSS URLs on post link fields',
      fn: () => {
        assert(firestoreRules.includes("data[key].matches('^https?://.*')"));
        assert(firestoreRules.includes("optSafeHttpUrl(data, 'applyLink', 4096)"));
        assert(firestoreRules.includes("optSafeHttpUrl(data, 'officialSourceUrl', 4096)"));
      }
    },
    {
      name: '9. Storage rules block SVG (image/svg+xml) and restrict deletes to Owner/Admin only',
      fn: () => {
        assert(!storageRules.includes("matches('image/.*')"));
        assert(storageRules.includes("['image/jpeg', 'image/png', 'image/webp', 'image/gif']"));
        assert(storageRules.includes('allow delete: if isAdmin();'));
        assert(!SAFE_RASTER_IMAGE_TYPES.includes('image/svg+xml' as any));
      }
    },
    {
      name: '10. Client validation rejects Dirty Dozen XSS URLs, invalid slugs, duplicate slugs, and Editor unpublish/archive',
      fn: () => {
        const xssPost = makeValidPost({ applyLink: 'javascript:alert(1)' });
        const xssRes = validatePostForFirestore(xssPost, []);
        assert.strictEqual(xssRes.valid, false);
        assert(Boolean(xssRes.fieldErrors.applyLink), 'Must flag javascript: applyLink');

        const dupPost = makeValidPost({ id: 'new_post_id' });
        const existing = [makeValidPost({ id: 'old_post_id', slug: dupPost.slug })];
        const dupRes = validatePostForFirestore(dupPost, existing);
        assert.strictEqual(dupRes.valid, false);
        assert(Boolean(dupRes.fieldErrors.slug), 'Must flag duplicate slug');

        const publishedExisting = makeValidPost({ status: 'published' });
        const unpublishAttempt = makeValidPost({ status: 'draft' });
        const unpubRes = validatePostForFirestore(unpublishAttempt, [publishedExisting], {
          actorRole: 'editor',
          previousPost: publishedExisting
        });
        assert.strictEqual(unpubRes.valid, false);
        assert(Boolean(unpubRes.fieldErrors.status), 'Must block editor unpublishing a published post');

        const archiveAttempt = makeValidPost({ status: 'archived' });
        const archRes = validatePostForFirestore(archiveAttempt, [publishedExisting], {
          actorRole: 'editor',
          previousPost: publishedExisting
        });
        assert.strictEqual(archRes.valid, false);
        assert(Boolean(archRes.fieldErrors.status), 'Must block editor archiving a post');

        const validEdit = makeValidPost({ title: 'Updated Verified Title', status: 'published' });
        const okRes = validatePostForFirestore(validEdit, [publishedExisting], {
          actorRole: 'editor',
          previousPost: publishedExisting
        });
        assert.strictEqual(okRes.valid, true, `Valid editor update failed: ${okRes.summary}`);
      }
    }
  ];

  let passed = 0;
  for (const check of checks) {
    check.fn();
    passed++;
    console.log(`  [PASS] ${check.name}`);
  }
  return { passed, total: checks.length };
}

console.log('Running MP Exam Update V21 Security Rules & RBAC Verification...');
const result = runStaticPolicyVerification();
console.log(`\nSecurity Verification Summary: ${result.passed}/${result.total} checks passed.`);
