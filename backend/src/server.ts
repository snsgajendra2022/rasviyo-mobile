import 'dotenv/config';
import { createApp } from './app.js';
import { initMysqlAndHydrate } from './db/mysql.js';

const port = Number(process.env.PORT ?? 4000);

async function start() {
  await initMysqlAndHydrate();
  const app = createApp();
  app.listen(port, () => {
    console.log(`Khana Khajana API v1.1 listening on http://localhost:${port}`);
  });
}

start();
