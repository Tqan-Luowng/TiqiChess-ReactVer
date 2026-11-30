import type { IncomingMessage } from 'node:http';
import {
  fullReviewController,
  liveMoveController,
  sandboxAnalysisController,
} from './mvcs/controllers/analysisController.js';
import { botsController } from './mvcs/controllers/botsController.js';
import { healthController } from './mvcs/controllers/healthController.js';
import { botMoveController, offerDrawController } from './mvcs/controllers/matchController.js';
import {
  sendError,
  type ServerlessRequest,
  type ServerlessResponse,
} from './mvcs/utils/http.js';

function resolveApiRoute(req: IncomingMessage | ServerlessRequest): string {
  const rawUrl = req.url ?? '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  const rewritten = parsed.searchParams.get('__route');
  if (rewritten) {
    const clean = rewritten.replace(/^\/+|\/+$/g, '');
    return `/api/${clean}`;
  }
  return parsed.pathname.replace(/\/+$/, '') || '/';
}

export async function apiRouter(
  req: IncomingMessage | ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  const route = resolveApiRoute(req);

  switch (route) {
    case '/api/health':
      await healthController(req, res);
      return;
    case '/api/bots':
      await botsController(req, res);
      return;
    case '/api/match/bot-move':
      await botMoveController(req, res);
      return;
    case '/api/match/offer-draw':
      await offerDrawController(req, res);
      return;
    case '/api/analysis/live-move':
      await liveMoveController(req, res);
      return;
    case '/api/analysis/sandbox':
      await sandboxAnalysisController(req, res);
      return;
    case '/api/analysis/review':
      await fullReviewController(req, res);
      return;
    default:
      sendError(res, 404, 'NOT_FOUND', `Endpoint không tồn tại: ${route}`);
  }
}
