import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { botsController } from './api/_mvcs/controllers/botsController.ts';
import { healthController } from './api/_mvcs/controllers/healthController.ts';
import { botMoveController, offerDrawController } from './api/_mvcs/controllers/matchController.ts';
import {
  fullReviewController,
  liveMoveController,
  sandboxAnalysisController,
} from './api/_mvcs/controllers/analysisController.ts';
import { createNodeResponseAdapter } from './api/_mvcs/utils/http.ts';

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
        const adaptedRes = createNodeResponseAdapter(res);
        try {
          if (rawUrl === '/api/health') {
            await healthController(req, adaptedRes);
          } else if (rawUrl === '/api/bots') {
            await botsController(req, adaptedRes);
          } else if (rawUrl === '/api/match/bot-move') {
            await botMoveController(req, adaptedRes);
          } else if (rawUrl === '/api/match/offer-draw') {
            await offerDrawController(req, adaptedRes);
          } else if (rawUrl === '/api/analysis/live-move') {
            await liveMoveController(req, adaptedRes);
          } else if (rawUrl === '/api/analysis/sandbox') {
            await sandboxAnalysisController(req, adaptedRes);
          } else if (rawUrl === '/api/analysis/review') {
            await fullReviewController(req, adaptedRes);
          } else {
            adaptedRes.status(404).json({ error: 'Endpoint không tồn tại', code: 'NOT_FOUND' });
          }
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
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'api/**/*.test.ts'],
  },
});
