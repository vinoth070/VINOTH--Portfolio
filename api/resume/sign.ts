import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  createSignedResumeUploadParams,
  getCloudinaryServerConfig,
  validateServerResumeUploadMeta,
} from '../_lib/cloudinary.js';
import { verifyPortfolioOwnerRequest } from '../_lib/serverAuth.js';

function readJsonBodySafely(
  req: VercelRequest
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  let rawBody: unknown;
  try {
    rawBody = req.body;
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON request body. Expected application/json payload.',
    };
  }

  if (!rawBody) return { ok: true, data: {} };
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      return {
        ok: true,
        data:
          parsed && typeof parsed === 'object'
            ? (parsed as Record<string, unknown>)
            : {},
      };
    } catch {
      return {
        ok: false,
        error: 'Malformed JSON request body. Please retry.',
      };
    }
  }
  if (typeof rawBody === 'object') {
    return { ok: true, data: rawBody as Record<string, unknown> };
  }
  return { ok: true, data: {} };
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method not allowed. Use POST.' });
      return;
    }

    const authResult = await verifyPortfolioOwnerRequest(
      req.headers.authorization
    );
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }

    const cloudinaryCfg = getCloudinaryServerConfig();
    if (!cloudinaryCfg.ok) {
      res.status(503).json({ error: cloudinaryCfg.error });
      return;
    }

    const parsedBody = readJsonBodySafely(req);
    if (!parsedBody.ok) {
      res.status(400).json({ error: parsedBody.error });
      return;
    }

    const body = parsedBody.data;
    const validation = validateServerResumeUploadMeta({
      fileName: body.fileName,
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
    });
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const signed = createSignedResumeUploadParams(cloudinaryCfg.config);
    res.status(200).json(signed);
  } catch (err) {
    console.error(
      '[api/resume/sign] Unexpected server error:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    if (!res.headersSent) {
      res.status(500).json({
        error:
          'Resume upload authorization encountered an unexpected server error. Check Vercel Function logs and server environment variables.',
      });
    }
  }
}
