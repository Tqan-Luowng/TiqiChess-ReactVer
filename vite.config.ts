import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function serverlessMvcsDevPlugin(): Plugin {
  return {
    name: 'tiqichess-serverless-mvcs-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url?.split('?')[0];
        if (!rawUrl || !rawUrl.startsWith('/api/')) {
          next();
          return;
        }
        const [{ apiRouter }, { createNodeResponseAdapter }] = await Promise.all([
          import('./server/router.js'),
          import('./server/mvcs/utils/http.js'),
        ]);
        const adaptedRes = createNodeResponseAdapter(res);
        try {
          await apiRouter(req, adaptedRes);
        } catch (err) {
          adaptedRes.status(500).json({
            error: err instanceof Error ? err.message : 'Internal Server Error',
            code: 'INTERNAL_ERROR',
          });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serverlessMvcsDevPlugin()],
});
