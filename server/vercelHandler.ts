import { withServerlessHandler } from './mvcs/utils/http.js';
import { apiRouter } from './router.js';

export default withServerlessHandler(apiRouter);
