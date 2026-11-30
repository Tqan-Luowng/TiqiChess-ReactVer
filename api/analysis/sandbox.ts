import { sandboxAnalysisController } from '../_mvcs/controllers/analysisController.js';
import { withServerlessHandler } from '../_mvcs/utils/http.js';

export default withServerlessHandler(sandboxAnalysisController);
