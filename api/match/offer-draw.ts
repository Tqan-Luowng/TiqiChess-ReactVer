import { offerDrawController } from '../_mvcs/controllers/matchController.js';
import { withServerlessHandler } from '../_mvcs/utils/http.js';

export default withServerlessHandler(offerDrawController);
