import { healthController } from './_mvcs/controllers/healthController.js';
import { withServerlessHandler } from './_mvcs/utils/http.js';

export default withServerlessHandler(healthController);
