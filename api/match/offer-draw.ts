import { offerDrawController } from '../_mvcs/controllers/matchController.ts';
import type { ServerlessRequest, ServerlessResponse } from '../_mvcs/utils/http.ts';

export default function handler(req: ServerlessRequest, res: ServerlessResponse) {
  return offerDrawController(req, res);
}
