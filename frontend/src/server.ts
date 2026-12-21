import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '../public');

const app = express();
const port = Number(process.env.FRONTEND_PORT ?? 3000);
const backendOrigin = (process.env.BACKEND_ORIGIN ?? 'http://127.0.0.1:4000').replace(/\/+$/, '');

// Proxy Rasviyo Connect discovery manifest & standard connector endpoints to the Khana Khajana backend
// so entering http://localhost:3000 (the website URL) auto-discovers the compatible multi-tenant connector.
async function proxyToBackend(req: express.Request, res: express.Response) {
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const rawBody = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) {
      if (k.toLowerCase() === 'host' || k.toLowerCase() === 'content-length') continue;
      if (typeof v === 'string') headers[k] = v;
      else if (Array.isArray(v)) headers[k] = v.join(', ');
    }
    headers['x-forwarded-host'] = req.get('host') ?? `localhost:${port}`;
    const upstream = await fetch(`${backendOrigin}${req.originalUrl}`, {
      method: req.method,
      headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : rawBody,
    });
    const text = await upstream.text();
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('content-type', contentType);
    res.status(upstream.status).send(text);
  } catch (err) {
    res.status(502).json({ error: 'BACKEND_UNREACHABLE', message: (err as Error).message });
  }
}

app.all('/.well-known/rasviyo-connect.json', proxyToBackend);
app.all('/api/rasviyo-connect*', proxyToBackend);

app.use(
  express.static(publicDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.js') || filePath.endsWith('.css') || filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store');
      }
    },
  })
);

app.get('*', (_req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.listen(port, () => {
  console.log(`Rasviyo Web Frontend listening on http://localhost:${port}`);
});
