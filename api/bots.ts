import { botsController } from './_mvcs/controllers/botsController.js';
import { withServerlessHandler } from './_mvcs/utils/http.js';

export default withServerlessHandler(botsController);
