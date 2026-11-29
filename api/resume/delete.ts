import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  destroyCloudinaryResume,
  getCloudinaryServerConfig,
  isValidCloudinaryResumePublicId,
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
    if (req.method !== 'POST' && req.method !== 'DELETE') {
      res.setHeader('Allow', 'POST, DELETE');
      res.status(405).json({ error: 'Method not allowed. Use POST or DELETE.' });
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

    const publicId = parsedBody.data.publicId;
    if (!isValidCloudinaryResumePublicId(publicId)) {
      res.status(400).json({
        error:
          'Invalid or unauthorized Cloudinary resume publicId. Only portfolio resume PDFs can be deleted.',
      });
      return;
    }

    try {
      const destroyed = await destroyCloudinaryResume(publicId);
      res.status(200).json({
        deleted: destroyed.result === 'ok' || destroyed.result === 'not found',
        result: destroyed.result,
      });
    } catch (err) {
      console.error(
        '[api/resume/delete] Cloudinary deletion failed:',
        err instanceof Error ? err.message : 'Unknown error'
      );
      res.status(502).json({
        error: 'Failed to delete resume file from Cloudinary. Please retry.',
      });
    }
  } catch (err) {
    console.error(
      '[api/resume/delete] Unexpected server error:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    if (!res.headersSent) {
      res.status(500).json({
        error:
          'Resume deletion encountered an unexpected server error. Check Vercel Function logs and server environment variables.',
      });
    }
  }
}
