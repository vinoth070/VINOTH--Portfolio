import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  createSignedResumeUploadParams,
  getCloudinaryServerConfig,
  validateServerResumeUploadMeta,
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
    res.status(503).json({
      error: `Cloudinary is not configured on the server. Missing environment variable(s): ${cloudinaryCfg.missing.join(', ')}.`,
    });
    return;
  }

  const body = parseJsonBody(req.body);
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
}
