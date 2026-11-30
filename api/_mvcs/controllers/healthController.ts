import type { IncomingMessage } from 'node:http';
import { stockfishRunner } from '../services/stockfishRunner.ts';
import { handleCorsAndMethod, type ServerlessRequest, type ServerlessResponse } from '../utils/http.ts';

export async function healthController(
  req: IncomingMessage | ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (!handleCorsAndMethod(req, res, 'GET')) return;
  const status = await stockfishRunner.getStatus();
  res.status(200).json({
    status: status.available ? 'ok' : 'degraded',
    stockfishAvailable: status.available,
    engineName: status.engineName,
    message: status.available
      ? `Sẵn sàng: ${status.engineName}`
      : 'Stockfish WASM chưa sẵn sàng — dùng bộ ước lượng dự phòng',
  });
}
