/**
 * Secure Firebase Initialization Script for MP Exam Update (Project: mpexam2-c4af5)
 *
 * Initializes ONLY required structural collections and default website settings:
 * - test/connection
 * - categories (default portal categories)
 * - tags (default portal tags)
 * - ads (disabled default ad slots)
 * - links (official MP government portal directory links)
 * - siteSettings/general & settings/general (preserving GA4 ID G-P5KNLHEMJS)
 * - homepageSections/config
 *
 * IMPORTANT:
 * - Creates ZERO posts and ZERO fake vacancies/recruitment notices.
 * - Uses Firebase Auth Email/Password + deployed Firestore security rules (Spark-plan compatible, no service account key required).
 * - Idempotent by default: skips existing documents unless `--force` is passed.
 *
 * Usage:
 *   FIREBASE_ADMIN_EMAIL="you@example.com" FIREBASE_ADMIN_PASSWORD="your-password" npm run firebase:init
 *   FIREBASE_ADMIN_EMAIL="you@example.com" FIREBASE_ADMIN_PASSWORD="your-password" npm run firebase:init -- --dry-run
 *   FIREBASE_ADMIN_EMAIL="you@example.com" FIREBASE_ADMIN_PASSWORD="your-password" npm run firebase:init -- --force
 */

import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { firebaseConfig, getSharedFirebaseApp, getSharedFirestore } from '../src/lib/firebaseConfig';
import {
  INITIAL_CATEGORIES,
  INITIAL_AD_SLOTS,
  INITIAL_IMPORTANT_LINKS,
  INITIAL_SITE_SETTINGS
} from '../src/data/initialData';
import {
  INITIAL_TAGS,
  INITIAL_HOMEPAGE_SECTIONS,
  sanitizeForFirestore
} from '../src/services/storage';

const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');
const isForce = args.has('--force');

async function upsertDoc(
  db: NonNullable<ReturnType<typeof getSharedFirestore>>,
  collectionName: string,
  docId: string,
  payload: Record<string, any>
): Promise<'created' | 'updated' | 'skipped' | 'dry-run'> {
  const ref = doc(db, collectionName, docId);
  const existing = await getDoc(ref);

  if (existing.exists() && !isForce) {
    return 'skipped';
  }

  if (isDryRun) {
    return 'dry-run';
  }

  await setDoc(ref, sanitizeForFirestore(payload), { merge: false });
  return existing.exists() ? 'updated' : 'created';
}

async function run() {
  console.log(`\n[Firebase Init] Target project: ${firebaseConfig.projectId}`);
  console.log(`[Firebase Init] Target database: ${firebaseConfig.firestoreDatabaseId || '(default)'}`);
  console.log(`[Firebase Init] Mode: ${isDryRun ? 'DRY RUN (no writes)' : isForce ? 'FORCE UPSERT' : 'SAFE IDEMPOTENT'}\n`);

  const app = getSharedFirebaseApp();
  const db = getSharedFirestore({ forceLongPolling: false });
  if (!app || !db) {
    throw new Error('Firebase configuration is incomplete. Check firebase-applet-config.json or VITE_FIREBASE_* env vars.');
  }

  const adminEmail = (process.env.FIREBASE_ADMIN_EMAIL || '').trim();
  const adminPassword = process.env.FIREBASE_ADMIN_PASSWORD || '';

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'Missing FIREBASE_ADMIN_EMAIL or FIREBASE_ADMIN_PASSWORD environment variables.\n' +
      'Create your first admin user in Firebase Console -> Authentication -> Users and add admins/{uid} in Firestore, then run:\n' +
      'FIREBASE_ADMIN_EMAIL="admin@..." FIREBASE_ADMIN_PASSWORD="..." npm run firebase:init'
    );
  }

  const auth = getAuth(app);
  console.log(`[Firebase Init] Signing in as ${adminEmail}...`);
  const cred = await signInWithEmailAndPassword(auth, adminEmail, adminPassword);
  console.log(`[Firebase Init] Authenticated UID: ${cred.user.uid}`);

  const PRIMARY_ADMIN_UID = '41vHkySDajYAO8HAjhfNVHRJTfH2';
  const PRIMARY_ADMIN_EMAIL = 'gig.ritik546@gmail.com';
  const isPrimaryAdmin =
    cred.user.uid === PRIMARY_ADMIN_UID &&
    (cred.user.email || '').toLowerCase().trim() === PRIMARY_ADMIN_EMAIL;

  // Verify or bootstrap admin document in `admins/{uid}`
  const adminRef = doc(db, 'admins', cred.user.uid);
  const adminSnap = await getDoc(adminRef);
  if (!adminSnap.exists()) {
    if (isPrimaryAdmin) {
      if (!isDryRun) {
        const now = new Date().toISOString();
        await setDoc(adminRef, {
          uid: cred.user.uid,
          email: PRIMARY_ADMIN_EMAIL,
          role: 'admin',
          active: true,
          displayName: cred.user.displayName || 'MP Exam Update Admin',
          createdAt: now,
          updatedAt: now
        });
        console.log(`[Firebase Init] Created primary admin record: admins/${cred.user.uid}`);
      } else {
        console.log(`[Firebase Init] [dry-run] Would create primary admin record: admins/${cred.user.uid}`);
      }
    } else {
      await signOut(auth);
      throw new Error(
        `Signed-in user ${cred.user.uid} is not authorized as an administrator.\n` +
        `Create an active admins/${cred.user.uid} document (role: "admin", active: true) or sign in with the primary admin account.`
      );
    }
  } else if (adminSnap.data()?.role !== 'admin' || adminSnap.data()?.active !== true) {
    await signOut(auth);
    throw new Error(
      `Signed-in user ${cred.user.uid} does not have an active admin role in admins/${cred.user.uid}.`
    );
  }

  const summary = { created: 0, updated: 0, skipped: 0, dryRun: 0 };
  const record = (res: 'created' | 'updated' | 'skipped' | 'dry-run') => {
    if (res === 'dry-run') summary.dryRun++;
    else summary[res]++;
  };

  // 1. Health-check document
  record(
    await upsertDoc(db, 'test', 'connection', {
      status: 'ok',
      projectId: firebaseConfig.projectId,
      initializedAt: new Date().toISOString()
    })
  );

  // 2. Categories
  for (const category of INITIAL_CATEGORIES) {
    record(await upsertDoc(db, 'categories', category.id, category));
  }

  // 3. Tags
  for (const tag of INITIAL_TAGS) {
    record(await upsertDoc(db, 'tags', tag.id, tag));
  }

  // 4. Default Ad Slots (disabled by default)
  for (const ad of INITIAL_AD_SLOTS) {
    const id = ad.id || ad.slotKey || 'ad_slot';
    record(await upsertDoc(db, 'ads', id, { ...ad, id }));
  }

  // 5. Official Government Portal Directory Links
  for (const link of INITIAL_IMPORTANT_LINKS) {
    record(await upsertDoc(db, 'links', link.id, link));
  }

  // 6. Default Website Settings (explicitly preserving GA4 G-P5KNLHEMJS)
  const defaultSettings = {
    ...INITIAL_SITE_SETTINGS,
    googleAnalyticsId: 'G-P5KNLHEMJS',
    announcement: {
      text: 'MP Exam Update में आपका स्वागत है — मध्य प्रदेश व केंद्र सरकार की नवीनतम भर्तियों के आधिकारिक अपडेट।',
      link: '/jobs',
      enabled: true
    }
  };
  record(await upsertDoc(db, 'siteSettings', 'general', defaultSettings));
  record(await upsertDoc(db, 'settings', 'general', defaultSettings));

  // 7. Homepage Layout Section Toggles
  record(await upsertDoc(db, 'homepageSections', 'config', INITIAL_HOMEPAGE_SECTIONS));

  await signOut(auth);

  console.log('\n[Firebase Init] Completed successfully (0 fake posts/vacancies created):');
  console.log(`  - Created: ${summary.created}`);
  console.log(`  - Updated: ${summary.updated}`);
  console.log(`  - Skipped (already existed): ${summary.skipped}`);
  if (isDryRun) {
    console.log(`  - Dry-run pending writes: ${summary.dryRun}`);
  }
  console.log('\nNext: Sign in to https://mpexamupdates.in/admin to publish real verified vacancies or run scripts/migrate-firebase-data.ts to import existing content.\n');
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n[Firebase Init] ERROR:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
