import { fileURLToPath } from 'node:url';
import express from 'express';
import { createApi } from './api.js';

export function createApp({ strategyStore, serveClient = false } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use('/api', createApi(strategyStore));

  if (serveClient) {
    const dist = fileURLToPath(new URL('../dist/', import.meta.url));
    app.use(express.static(dist));
    app.get('/strategies/:id', (_request, response) => response.sendFile('index.html', { root: dist }));
  }

  return app;
}
