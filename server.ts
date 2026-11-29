import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import signResumeHandler from './api/resume/sign.js';
import deleteResumeHandler from './api/resume/delete.js';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Mount the exact same Vercel API route handlers locally for dev/preview parity
  app.all('/api/resume/sign', async (req, res) => {
    await signResumeHandler(
      req as unknown as VercelRequest,
      res as unknown as VercelResponse
    );
  });

  app.all('/api/resume/delete', async (req, res) => {
    await deleteResumeHandler(
      req as unknown as VercelRequest,
      res as unknown as VercelResponse
    );
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
