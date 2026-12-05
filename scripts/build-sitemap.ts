import fs from 'fs';
import path from 'path';
import { getLiveSitemapResult } from '../src/services/sitemapFetcher';
import { closeSharedFirestore } from '../src/lib/firebaseConfig';

export async function generateAndWriteSitemap(): Promise<void> {
  try {
    console.log('[Sitemap] Fetching published posts and generating sitemap.xml...');
    const result = await getLiveSitemapResult();

    const publicPath = path.resolve(process.cwd(), 'public', 'sitemap.xml');
    const distDir = path.resolve(process.cwd(), 'dist');

    // During initial migration (when the new Firebase project has no published posts or rules not yet deployed),
    // preserve any existing public/sitemap.xml so indexed URLs are not accidentally removed.
    let xmlToWrite = result.xml;
    if (result.source === 'migration-fallback' && fs.existsSync(publicPath)) {
      const existingXml = fs
        .readFileSync(publicPath, 'utf-8')
        .replace(/https?:\/\/(www\.)?mpexamupdates\.in/gi, 'https://www.mpexamupdates.in');
      if (existingXml.includes('<urlset') && existingXml.includes('<loc>')) {
        console.warn('[Sitemap] Preserving existing public/sitemap.xml during migration until live Firestore posts are available.');
        xmlToWrite = existingXml;
        fs.writeFileSync(publicPath, xmlToWrite, 'utf-8');
      } else {
        fs.writeFileSync(publicPath, xmlToWrite, 'utf-8');
      }
    } else {
      fs.writeFileSync(publicPath, xmlToWrite, 'utf-8');
      console.log(`[Sitemap] Successfully updated ${publicPath} (${xmlToWrite.length} bytes, source=${result.source})`);
    }

    if (fs.existsSync(distDir)) {
      const distPath = path.resolve(distDir, 'sitemap.xml');
      fs.writeFileSync(distPath, xmlToWrite, 'utf-8');
      console.log(`[Sitemap] Successfully updated ${distPath} (${xmlToWrite.length} bytes, source=${result.source})`);
    }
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
