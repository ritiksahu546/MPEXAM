import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';

function loadTargetFirebaseConfig(mode: string) {
  const appletConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const appletConfig = JSON.parse(fs.readFileSync(appletConfigPath, 'utf-8'));
  const env = loadEnv(mode, process.cwd(), 'VITE_');

  // Only accept VITE_FIREBASE_* overrides when VITE_FIREBASE_PROJECT_ID explicitly matches the
  // active target project (`mpexam2-c4af5`). This guarantees stale legacy env vars from preview
  // hosts or uncleaned deployments can never leak into the production bundle or reconnect old projects.
  const envProjectId = (env.VITE_FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const useEnvOverrides = Boolean(envProjectId && envProjectId === appletConfig.projectId);

  const pick = (envKey: string, fallbackVal?: string): string => {
    if (useEnvOverrides) {
      const val = (env[envKey] || process.env[envKey] || '').trim();
      if (val) return val;
    }
    return (fallbackVal || '').trim();
  };

  return {
    apiKey: pick('VITE_FIREBASE_API_KEY', appletConfig.apiKey),
    authDomain: pick('VITE_FIREBASE_AUTH_DOMAIN', appletConfig.authDomain),
    projectId: appletConfig.projectId,
    storageBucket: pick('VITE_FIREBASE_STORAGE_BUCKET', appletConfig.storageBucket),
    messagingSenderId: pick('VITE_FIREBASE_MESSAGING_SENDER_ID', appletConfig.messagingSenderId),
    appId: pick('VITE_FIREBASE_APP_ID', appletConfig.appId),
    firestoreDatabaseId:
      !appletConfig.firestoreDatabaseId ||
      appletConfig.firestoreDatabaseId === 'ai-studio-mpexamupdate-c809543d-0e47-4e0b-9dcb-d61e111aad1b'
        ? '(default)'
        : appletConfig.firestoreDatabaseId,
  };
}

function sitemapDevPlugin(): Plugin {
  return {
    name: 'sitemap-dev-plugin',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url === '/sitemap.xml') {
          try {
            const { getLiveSitemapXml } = await import('./src/services/sitemapFetcher');
            const xml = await getLiveSitemapXml();
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(xml);
            return;
          } catch (e) {
            console.error('Error serving dynamic dev sitemap:', e);
          }
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const resolvedFirebaseConfig = loadTargetFirebaseConfig(mode);

  return {
    plugins: [react(), tailwindcss(), sitemapDevPlugin()],
    define: {
      __MPEXAM_FIREBASE_CONFIG__: JSON.stringify(resolvedFirebaseConfig),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
