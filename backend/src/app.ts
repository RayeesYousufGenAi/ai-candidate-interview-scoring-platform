import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getConfig } from './config/env.js';
import { SubmissionController } from './controllers/submissionController.js';
import { createApiRouter } from './routes/submissions.js';
import { AppError } from './services/errors.js';
import { ConfigurableLlmAdapter, type LlmAdapter } from './services/llmProvider.js';
import { SubmissionService } from './services/submissionService.js';

export function createApp(customAdapter?: LlmAdapter) {
  const config = getConfig();
  const app = express();

  app.use(
    cors({
      origin: config.frontendOrigin,
      methods: ['GET', 'POST'],
    })
  );

  app.use(express.json({ limit: '256kb' }));

  const adapter = customAdapter ?? new ConfigurableLlmAdapter(config);
  const service = new SubmissionService(adapter);
  const controller = new SubmissionController(service);

  app.use('/api', createApiRouter(controller));

  // Consistent JSON 404 for unknown routes
  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found.',
      },
    });
  });

  // Centralized error handler (never leaks secrets or raw stack traces)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      });
      return;
    }

    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({
        error: {
          code: 'INVALID_INPUT',
          message: 'Malformed JSON request body.',
        },
      });
      return;
    }

    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred.',
      },
    });
  });

  return app;
}
