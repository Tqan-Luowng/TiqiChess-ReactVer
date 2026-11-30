import { botsController } from './_mvcs/controllers/botsController.ts';
import type { ServerlessRequest, ServerlessResponse } from './_mvcs/utils/http.ts';

export default function handler(req: ServerlessRequest, res: ServerlessResponse) {
  return botsController(req, res);
}
