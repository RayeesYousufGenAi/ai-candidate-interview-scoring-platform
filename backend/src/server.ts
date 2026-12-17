import mongoose from 'mongoose';
import { createApp } from './app.js';
import { getConfig } from './config/env.js';

async function start(): Promise<void> {
  const config = getConfig();

  try {
    await mongoose.connect(config.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log('Connected to MongoDB');
  } catch (err) {
    console.error('MongoDB connection failed:', err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(config.port, '127.0.0.1', () => {
    console.log(`Backend listening on http://127.0.0.1:${config.port}`);
  });

  const shutdown = async () => {
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
