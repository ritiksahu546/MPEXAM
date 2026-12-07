/**
 * Separate Non-Destructive Content Migration Tool for MP Exam Update (Target: mpexam2-c4af5)
 *
 * Safely migrates existing real content (posts, categories, tags, ads, links, settings, homepageSections)
 * WITHOUT modifying or deleting any data in the source Firebase project, and WITHOUT hardcoding any old
 * Firebase project credentials in the codebase.
 *
 * Supported Modes:
 *
 * 1. Export from old project to local JSON backup (READ-ONLY on old project):
 *    OLD_FIREBASE_API_KEY="..." OLD_FIREBASE_PROJECT_ID="..." OLD_FIREBASE_APP_ID="..." \
 *    OLD_FIREBASE_DATABASE_ID="..." \
 *    npm run firebase:migrate -- --export-to=./migration-backup.json
 *
 * 2. Import from local JSON backup into new project (mpexam2-c4af5):
 *    FIREBASE_ADMIN_EMAIL="..." FIREBASE_ADMIN_PASSWORD="..." \
 *    npm run firebase:migrate -- --from-file=./migration-backup.json --dry-run
 *
 *    Remove `--dry-run` to execute the import. Pass `--overwrite` to overwrite existing IDs.
 *
 * 3. Direct read-only copy from old project into new project (mpexam2-c4af5):
 *    OLD_FIREBASE_API_KEY="..." OLD_FIREBASE_PROJECT_ID="..." OLD_FIREBASE_APP_ID="..." \
 *    OLD_FIREBASE_DATABASE_ID="..." \
 *    FIREBASE_ADMIN_EMAIL="..." FIREBASE_ADMIN_PASSWORD="..." \
 *    npm run firebase:migrate -- --direct
 */

import fs from 'fs';
import path from 'path';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  terminate
} from 'firebase/firestore';
import { firebaseConfig, getSharedFirebaseApp, getSharedFirestore } from '../src/lib/firebaseConfig';
import { sanitizeForFirestore } from '../src/services/storage';

interface MigrationBundle {
  exportedAt: string;
  sourceProjectId: string;
  collections: {
    posts: Record<string, any>[];
    categories: Record<string, any>[];
    tags: Record<string, any>[];
    ads: Record<string, any>[];
    links: Record<string, any>[];
    siteSettings: Record<string, any>[];
    settings: Record<string, any>[];
    homepageSections: Record<string, any>[];
  };
}

function getArgValue(prefix: string): string | undefined {
  const match = process.argv.slice(2).find(a => a.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

const args = new Set(process.argv.slice(2));
const exportTo = getArgValue('--export-to=');
const fromFile = getArgValue('--from-file=');
const isDirect = args.has('--direct');
const isDryRun = args.has('--dry-run');
const isOverwrite = args.has('--overwrite');

function assertSafeLocalFilePath(rawFile: string): string {
  const baseDir = path.resolve(process.cwd());
  const resolved = path.resolve(baseDir, rawFile);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error(`Invalid file path outside workspace directory: ${rawFile}`);
  }
  return resolved;
}

async function readFromOldProject(): Promise<MigrationBundle> {
  const oldApiKey = (process.env.OLD_FIREBASE_API_KEY || '').trim();
  const oldProjectId = (process.env.OLD_FIREBASE_PROJECT_ID || '').trim();
  const oldAppId = (process.env.OLD_FIREBASE_APP_ID || '').trim();
  const oldDbId = (process.env.OLD_FIREBASE_DATABASE_ID || '').trim();

  if (!oldApiKey || !oldProjectId || !oldAppId) {
    throw new Error(
      'Missing OLD_FIREBASE_API_KEY, OLD_FIREBASE_PROJECT_ID, or OLD_FIREBASE_APP_ID environment variables.'
    );
  }

  if (oldProjectId === firebaseConfig.projectId) {
    throw new Error('Source OLD_FIREBASE_PROJECT_ID matches target projectId. Aborting to prevent self-copy.');
  }

  console.log(`[Migrate] Reading (READ-ONLY) from source project: ${oldProjectId}...`);
  const sourceApp = initializeApp(
    { apiKey: oldApiKey, projectId: oldProjectId, appId: oldAppId },
    'migration-source-readonly'
  );
  const sourceDb = oldDbId && oldDbId !== '(default)'
    ? getFirestore(sourceApp, oldDbId)
    : getFirestore(sourceApp);

  try {
    // Publicly readable published posts (or all posts if source admin auth env vars are provided)
    const oldAdminEmail = (process.env.OLD_FIREBASE_ADMIN_EMAIL || '').trim();
    const oldAdminPassword = process.env.OLD_FIREBASE_ADMIN_PASSWORD || '';
    let readAllPosts = false;
    if (oldAdminEmail && oldAdminPassword) {
      const oldAuth = getAuth(sourceApp);
      await signInWithEmailAndPassword(oldAuth, oldAdminEmail, oldAdminPassword);
      readAllPosts = true;
    }

    const postsSnap = readAllPosts
      ? await getDocs(collection(sourceDb, 'posts'))
      : await getDocs(query(collection(sourceDb, 'posts'), where('status', '==', 'published')));

    const readCollection = async (name: string) => {
      try {
        const snap = await getDocs(collection(sourceDb, name));
        return snap.docs.map(d => ({ ...d.data(), __docId: d.id }));
      } catch (err) {
        console.warn(`[Migrate] Notice reading ${name} from source:`, err instanceof Error ? err.message : err);
        return [];
      }
    };

    const readSingle = async (col: string, id: string) => {
      try {
        const snap = await getDoc(doc(sourceDb, col, id));
        return snap.exists() ? [{ ...snap.data(), __docId: snap.id }] : [];
      } catch {
        return [];
      }
    };

    const bundle: MigrationBundle = {
      exportedAt: new Date().toISOString(),
      sourceProjectId: oldProjectId,
      collections: {
        posts: postsSnap.docs.map(d => ({ ...d.data(), __docId: d.id })),
        categories: await readCollection('categories'),
        tags: await readCollection('tags'),
        ads: await readCollection('ads'),
        links: await readCollection('links'),
        siteSettings: await readSingle('siteSettings', 'general'),
        settings: await readSingle('settings', 'general'),
        homepageSections: await readSingle('homepageSections', 'config')
      }
    };

    console.log(
      `[Migrate] Read summary: ${bundle.collections.posts.length} posts, ` +
      `${bundle.collections.categories.length} categories, ${bundle.collections.tags.length} tags, ` +
      `${bundle.collections.ads.length} ads, ${bundle.collections.links.length} links.`
    );

    return bundle;
  } finally {
    await terminate(sourceDb).catch(() => {});
    await deleteApp(sourceApp).catch(() => {});
  }
}

async function importIntoNewProject(bundle: MigrationBundle): Promise<void> {
  const app = getSharedFirebaseApp();
  const db = getSharedFirestore({ forceLongPolling: false });
  if (!app || !db) {
    throw new Error('Target Firebase project (mpexam2-c4af5) is not configured.');
  }

  const adminEmail = (process.env.FIREBASE_ADMIN_EMAIL || '').trim();
  const adminPassword = process.env.FIREBASE_ADMIN_PASSWORD || '';
  if (!adminEmail || !adminPassword) {
    throw new Error('Missing FIREBASE_ADMIN_EMAIL or FIREBASE_ADMIN_PASSWORD for target project authentication.');
  }

  const auth = getAuth(app);
  console.log(`[Migrate] Authenticating to target project ${firebaseConfig.projectId} as ${adminEmail}...`);
  await signInWithEmailAndPassword(auth, adminEmail, adminPassword);

  const stats = { written: 0, skipped: 0, dryRun: 0 };

  const writeList = async (colName: string, records: Record<string, any>[]) => {
    for (const raw of records) {
      const { __docId, ...payload } = raw;
      const docId = String(__docId || payload.id || '').trim();
      if (!docId) continue;

      // Preserve website Google Analytics ID G-FE9JTF1RKL during settings migration
      if ((colName === 'siteSettings' || colName === 'settings') && docId === 'general') {
        payload.googleAnalyticsId = 'G-FE9JTF1RKL';
      }

      const targetRef = doc(db, colName, docId);
      const existsSnap = await getDoc(targetRef);
      if (existsSnap.exists() && !isOverwrite) {
        stats.skipped++;
        continue;
      }

      if (isDryRun) {
        stats.dryRun++;
        continue;
      }

      await setDoc(targetRef, sanitizeForFirestore(payload));
      stats.written++;
    }
  };

  await writeList('categories', bundle.collections.categories || []);
  await writeList('tags', bundle.collections.tags || []);
  await writeList('ads', bundle.collections.ads || []);
  await writeList('links', bundle.collections.links || []);
  await writeList('siteSettings', bundle.collections.siteSettings || []);
  await writeList('settings', bundle.collections.settings || []);
  await writeList('homepageSections', bundle.collections.homepageSections || []);
  await writeList('posts', bundle.collections.posts || []);

  await signOut(auth);

  console.log(`\n[Migrate] Import into ${firebaseConfig.projectId} finished:`);
  console.log(`  - Written: ${stats.written}`);
  console.log(`  - Skipped (existing): ${stats.skipped}`);
  if (isDryRun) {
    console.log(`  - Dry-run pending writes: ${stats.dryRun}`);
  }
}

async function main() {
  if (!exportTo && !fromFile && !isDirect) {
    console.log(
      'Usage:\n' +
      '  Export only:  npm run firebase:migrate -- --export-to=./migration-backup.json\n' +
      '  Import file:  npm run firebase:migrate -- --from-file=./migration-backup.json [--dry-run] [--overwrite]\n' +
      '  Direct copy:  npm run firebase:migrate -- --direct [--dry-run] [--overwrite]\n'
    );
    process.exit(0);
  }

  if (exportTo) {
    const outPath = assertSafeLocalFilePath(exportTo);
    const bundle = await readFromOldProject();
    fs.writeFileSync(outPath, JSON.stringify(bundle, null, 2), 'utf-8');
    console.log(`[Migrate] Backup exported to ${outPath} (source database was NOT modified).`);
    return;
  }

  if (fromFile) {
    const inPath = assertSafeLocalFilePath(fromFile);
    if (!fs.existsSync(inPath)) {
      throw new Error(`Backup file not found: ${inPath}`);
    }
    const bundle = JSON.parse(fs.readFileSync(inPath, 'utf-8')) as MigrationBundle;
    await importIntoNewProject(bundle);
    return;
  }

  if (isDirect) {
    const bundle = await readFromOldProject();
    await importIntoNewProject(bundle);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[Migrate] ERROR:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
