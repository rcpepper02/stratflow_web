import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openStrategyStore } from './strategy-store.js';

const serveClient = process.argv.includes('--serve-client');
const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3001);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer from 1 to 65535.');
}

if (serveClient) {
  try {
    await access(new URL('../dist/index.html', import.meta.url));
  } catch (error) {
    throw new Error('Run npm run build before npm start.', { cause: error });
  }
}

const databasePath = process.env.DATABASE_PATH ?? fileURLToPath(new URL('../data/stratflow.sqlite', import.meta.url));
const strategyStore = openStrategyStore(databasePath);

const server = createApp({ strategyStore, serveClient }).listen(port, host, (error) => {
  if (error) {
    strategyStore.close();
    throw error;
  }

  console.log(`Stratflow ${serveClient ? 'app' : 'API'} listening at http://${host}:${port}`);
});

server.once('close', () => strategyStore.close());
process.once('SIGINT', () => server.close());
process.once('SIGTERM', () => server.close());
