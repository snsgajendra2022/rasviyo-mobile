import cors from 'cors';
import express from 'express';
import { isMysqlEnabled, persistAllToMysql } from './db/mysql.js';
import { attachOptionalAuth, correlationMiddleware, fail, ok } from './middleware/core.js';
import { customerRouter } from './routes/customer.js';
import { diningRouter } from './routes/dining.js';
import { khanaKhajanaConnectMiddleware } from './routes/khanaKhajanaConnect.js';
import { marketplaceRouter } from './routes/marketplace.js';
import { openapiRouter } from './routes/openapi.js';
import { opsRouter } from './routes/ops.js';
import { partnerRouter } from './routes/partner.js';
import { platformAdminRouter } from './routes/platformAdmin.js';
import { publicRouter } from './routes/public.js';
import { rasviyoConnectRouter } from './routes/rasviyoConnect.js';
import { riderRouter } from './routes/rider.js';
import { deliveryRouter } from './routes/delivery.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(correlationMiddleware);
  app.use(attachOptionalAuth);
  app.use(khanaKhajanaConnectMiddleware);

  // Automatic MySQL write-through persistence on every mutating request
  app.use((req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 400 && isMysqlEnabled()) {
          persistAllToMysql().catch((err) => console.error('MySQL persist error:', err.message));
        }
      });
    }
    next();
  });

  app.get('/health', (req, res) =>
    ok(req, res, {
      ok: true,
      service: 'rasviyo-api',
      version: '1.1.0',
      database: isMysqlEnabled() ? 'mysql' : 'memory',
      timestamp: new Date().toISOString(),
    })
  );

  // Mount full blueprint API + Universal Platform Integration API under /api/v1
  const v1 = express.Router();
  v1.use(publicRouter);
  v1.use(customerRouter);
  v1.use(diningRouter);
  v1.use(partnerRouter);
  v1.use(riderRouter);
  v1.use(deliveryRouter);
  v1.use(opsRouter);
  v1.use(platformAdminRouter);
  v1.use(marketplaceRouter);
  v1.use(rasviyoConnectRouter);

  app.use('/api/v1', v1);
  app.use('/v1', v1);
  app.use('/api', openapiRouter);

  app.use((req, res) => fail(req, res, 404, 'ROUTE_NOT_FOUND', `No route matches ${req.method} ${req.path}`));
  return app;
}
