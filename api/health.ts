import { healthController } from './_mvcs/controllers/healthController.ts';
import type { ServerlessRequest, ServerlessResponse } from './_mvcs/utils/http.ts';

export default function handler(req: ServerlessRequest, res: ServerlessResponse) {
  return healthController(req, res);
}
