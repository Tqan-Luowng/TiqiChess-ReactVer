import type { IncomingMessage } from 'node:http';
import { BotMoveRequestSchema, OfferDrawRequestSchema } from '../models/schemas.ts';
import { evaluateDrawOffer } from '../services/analysisService.ts';
import { computeBotMove } from '../services/botEngineService.ts';
import {
  handleCorsAndMethod,
  parseValidatedBody,
  sendError,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../utils/http.ts';

export async function botMoveController(
  req: IncomingMessage | ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (!handleCorsAndMethod(req, res, 'POST')) return;
  const body = await parseValidatedBody(req, res, BotMoveRequestSchema);
  if (!body) return;

  try {
    const result = await computeBotMove(body);
    res.status(200).json(result);
  } catch (err) {
    sendError(
      res,
      400,
      'BOT_MOVE_ERROR',
      err instanceof Error ? err.message : 'Không tính được nước đi của Bot',
    );
  }
}

export async function offerDrawController(
  req: IncomingMessage | ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (!handleCorsAndMethod(req, res, 'POST')) return;
  const body = await parseValidatedBody(req, res, OfferDrawRequestSchema);
  if (!body) return;

  try {
    const result = await evaluateDrawOffer(body.fen, body.movesCount);
    res.status(200).json(result);
  } catch (err) {
    sendError(
      res,
      400,
      'OFFER_DRAW_ERROR',
      err instanceof Error ? err.message : 'Không đánh giá được đề nghị hòa',
    );
  }
}
