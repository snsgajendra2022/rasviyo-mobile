import 'dotenv/config';
import { createApp } from './app.js';
import { initMysqlAndHydrate } from './db/mysql.js';
import { enterpriseStore } from './domain/enterpriseConnectEngine.js';
import { startAutomaticCatalogSyncScheduler } from './domain/rasviyoConnect.js';
import { orderSyncStore } from './domain/orderSyncEngine.js';

const port = Number(process.env.PORT ?? 4000);

async function start() {
  await initMysqlAndHydrate();
  enterpriseStore.startScheduler(30_000);
  startAutomaticCatalogSyncScheduler(15 * 60 * 1000);
  orderSyncStore.startWorker(5_000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Rasviyo API v1.1 listening on http://localhost:${port}`);
  });
}

start();
