import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  destroyCloudinaryResume,
  getCloudinaryServerConfig,
  isValidCloudinaryResumePublicId,
} from '../_lib/cloudinary';
import { verifyPortfolioOwnerRequest } from '../_lib/serverAuth';

function parseJsonBody(body: unknown): Record<string, unknown> {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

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
    res.status(503).json({
      error: `Cloudinary is not configured on the server. Missing environment variable(s): ${cloudinaryCfg.missing.join(', ')}.`,
    });
    return;
  }

  const body = parseJsonBody(req.body);
  const publicId = body.publicId;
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
  } catch {
    res.status(502).json({
      error: 'Failed to delete resume file from Cloudinary. Please retry.',
    });
  }
}
