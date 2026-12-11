import fs from 'fs';
import path from 'path';
import { getLiveSitemapResult } from '../src/services/sitemapFetcher';
import { closeSharedFirestore } from '../src/lib/firebaseConfig';

export async function generateAndWriteSitemap(): Promise<void> {
  try {
    console.log('[Sitemap] Fetching live published posts from Firestore to generate sitemap.xml...');
    const result = await getLiveSitemapResult();

    const publicPath = path.resolve(process.cwd(), 'public', 'sitemap.xml');
    fs.writeFileSync(publicPath, result.xml, 'utf-8');
    console.log(
      `[Sitemap] Updated ${publicPath} (${result.xml.length} bytes, posts=${result.postsCount}, categories=${result.categoriesCount}, source=${result.source})`
    );
  } catch (error) {
    console.error('[Sitemap] Build-time sitemap generation failed due to Firestore error:', error);
    throw error;
  }
}

// Auto-run if executed directly via CLI
if (process.argv[1] && process.argv[1].endsWith('build-sitemap.ts')) {
  generateAndWriteSitemap()
    .then(async () => {
      await closeSharedFirestore();
      console.log('[Sitemap] Sitemap build completed successfully.');
      process.exit(0);
    })
    .catch(async (err) => {
      await closeSharedFirestore();
      console.error('[Sitemap] FATAL: Build-time sitemap failed:', err);
      process.exit(1);
    });
}
