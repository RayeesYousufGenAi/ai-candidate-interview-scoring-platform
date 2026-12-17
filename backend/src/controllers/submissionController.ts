import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { getConfig } from '../config/env.js';
import type { SubmissionService } from '../services/submissionService.js';

export class SubmissionController {
  private readonly service: SubmissionService;

  constructor(service: SubmissionService) {
    this.service = service;
  }

  health = (_req: Request, res: Response): void => {
    const cfg = getConfig();
    const dbReady = mongoose.connection.readyState === 1;
    const llmConfigured =
      cfg.llmProvider === 'ollama' ||
      Boolean(cfg.llmApiKey && cfg.llmApiKey !== 'your-api-key-here');

    res.status(dbReady ? 200 : 503).json({
      status: dbReady ? 'ok' : 'degraded',
      database: dbReady ? 'connected' : 'disconnected',
      llmProvider: cfg.llmProvider,
      llmModel: cfg.llmModel,
      llmConfigured,
    });
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.createSubmission(req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };

  list = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const items = await this.service.listSubmissions();
      res.status(200).json({ submissions: items });
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id ?? '');
      const item = await this.service.getSubmissionById(id);
      res.status(200).json(item);
    } catch (err) {
      next(err);
    }
  };
}
