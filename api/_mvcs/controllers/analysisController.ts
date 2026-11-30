import type { IncomingMessage } from 'node:http';
import {
  FullReviewRequestSchema,
  LiveMoveRequestSchema,
  SandboxAnalysisRequestSchema,
} from '../models/schemas.ts';
import {
  analyzeFullReview,
  analyzeSandboxPosition,
  evaluateLiveMove,
} from '../services/analysisService.ts';
import {
  handleCorsAndMethod,
  parseValidatedBody,
  sendError,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../utils/http.ts';

export async function liveMoveController(
  req: IncomingMessage | ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (!handleCorsAndMethod(req, res, 'POST')) return;
  const body = await parseValidatedBody(req, res, LiveMoveRequestSchema);
  if (!body) return;

  try {
    const result = await evaluateLiveMove(body);
    res.status(200).json(result);
  } catch (err) {
    sendError(
      res,
      400,
      'LIVE_MOVE_ERROR',
      err instanceof Error ? err.message : 'Không chấm điểm được nước đi',
    );
  }
}

export async function sandboxAnalysisController(
  req: IncomingMessage | ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (!handleCorsAndMethod(req, res, 'POST')) return;
  const body = await parseValidatedBody(req, res, SandboxAnalysisRequestSchema);
  if (!body) return;

  try {
    const result = await analyzeSandboxPosition(body);
    res.status(200).json(result);
  } catch (err) {
    sendError(
      res,
      400,
      'SANDBOX_ERROR',
      err instanceof Error ? err.message : 'Không phân tích được thế cờ thử biến',
    );
  }
}

export async function fullReviewController(
  req: IncomingMessage | ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (!handleCorsAndMethod(req, res, 'POST')) return;
  const body = await parseValidatedBody(req, res, FullReviewRequestSchema);
  if (!body) return;

  try {
    const result = await analyzeFullReview(body);
    res.status(200).json(result);
  } catch (err) {
    sendError(
      res,
      400,
      'REVIEW_ERROR',
      err instanceof Error ? err.message : 'Không phân tích được toàn ván',
    );
  }
}
