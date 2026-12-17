import { Router } from 'express';
import type { SubmissionController } from '../controllers/submissionController.js';

export function createApiRouter(controller: SubmissionController): Router {
  const router = Router();

  router.get('/health', controller.health);
  router.post('/submissions', controller.create);
  router.get('/submissions', controller.list);
  router.get('/submissions/:id', controller.getById);

  return router;
}
