import type { IncomingMessage } from 'node:http';
import { listAvailableBots } from '../services/botEngineService.ts';
import { handleCorsAndMethod, type ServerlessRequest, type ServerlessResponse } from '../utils/http.ts';

export async function botsController(
  req: IncomingMessage | ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (!handleCorsAndMethod(req, res, 'GET')) return;
  const result = await listAvailableBots();
  res.status(200).json(result);
}
