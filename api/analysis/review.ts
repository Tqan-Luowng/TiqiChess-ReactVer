import { fullReviewController } from '../_mvcs/controllers/analysisController.ts';
import type { ServerlessRequest, ServerlessResponse } from '../_mvcs/utils/http.ts';

export default function handler(req: ServerlessRequest, res: ServerlessResponse) {
  return fullReviewController(req, res);
}
