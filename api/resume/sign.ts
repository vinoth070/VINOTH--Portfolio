import type { VercelRequest, VercelResponse } from '@vercel/node';

import {
  createSignedResumeUploadParams,
  getCloudinaryServerConfig,
  validateServerResumeUploadMeta,
} from '../_lib/cloudinary.js';

import { verifyPortfolioOwnerRequest } from '../_lib/serverAuth.js';

function readJsonBodySafely(
  req: VercelRequest
): {
  ok: true;
  data: Record<string, unknown>;
} | {
  ok: false;
  error: string;
} {
  const rawBody: unknown = req.body;

  if (!rawBody) {
    return { ok: true, data: {} };
  }

  if (typeof rawBody === 'string') {
    try {
      const parsed: unknown = JSON.parse(rawBody);

      if (
        parsed === null ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed)
      ) {
        return {
          ok: false,
          error: 'Invalid JSON object received.',
        };
      }

      return {
        ok: true,
        data: parsed as Record<string, unknown>,
      };
    } catch {
      return {
        ok: false,
        error: 'Malformed JSON request body.',
      };
    }
  }

  if (
    typeof rawBody === 'object' &&
    !Array.isArray(rawBody)
  ) {
    return {
      ok: true,
      data: rawBody as Record<string, unknown>,
    };
  }

  return {
    ok: false,
    error: 'Invalid request body.',
  };
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader(
    'Content-Type',
    'application/json; charset=utf-8'
  );

  let currentStage = 'request-start';

  try {
    // STEP 1: Request method validation

    currentStage = 'method-validation';

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');

      res.status(405).json({
        error: 'Method not allowed. Use POST.',
      });

      return;
    }

    // STEP 2: Verify Firebase owner authentication

    currentStage = 'firebase-owner-authentication';

    const authResult = await verifyPortfolioOwnerRequest(
      req.headers.authorization
    );

    if (!authResult.ok) {
      res.status(authResult.status).json({
        error: authResult.error,
      });

      return;
    }

    // STEP 3: Validate Cloudinary server configuration

    currentStage = 'cloudinary-configuration';

    const cloudinaryCfg = getCloudinaryServerConfig();

    if (!cloudinaryCfg.ok) {
      console.error(
        '[resume-sign] Cloudinary configuration failed:',
        cloudinaryCfg.missing
      );

      res.status(503).json({
        error: cloudinaryCfg.error,
      });

      return;
    }

    // STEP 4: Parse request body

    currentStage = 'request-body-parsing';

    const parsedBody = readJsonBodySafely(req);

    if (!parsedBody.ok) {
      res.status(400).json({
        error: parsedBody.error,
      });

      return;
    }

    const body = parsedBody.data;

    // STEP 5: Validate PDF metadata

    currentStage = 'pdf-metadata-validation';

    const validation = validateServerResumeUploadMeta({
      fileName: body.fileName,
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
    });

    if (!validation.valid) {
      res.status(400).json({
        error: validation.error,
      });

      return;
    }

    // STEP 6: Generate Cloudinary signed upload parameters

    currentStage = 'cloudinary-signature-generation';

    const signed = createSignedResumeUploadParams(
      cloudinaryCfg.config
    );

    // STEP 7: Send successful response

    currentStage = 'response-generation';

    res.status(200).json(signed);

    console.info('[resume-sign] Upload authorization successful.');

    return;

  } catch (err) {
    const errorName =
      err instanceof Error ? err.name : 'UnknownError';

    const errorMessage =
      err instanceof Error ? err.message : String(err);

    const errorStack =
      err instanceof Error ? err.stack : undefined;

    // Detailed information stays in Vercel server logs.
    // Never log authorization tokens or Cloudinary secrets.

    console.error('[resume-sign] SERVER ERROR', {
      stage: currentStage,
      errorName,
      errorMessage,
      errorStack,
    });

    if (!res.headersSent) {
      res.status(500).json({
        error:
          'Resume upload authorization failed on the server.',
        stage: currentStage,
      });
    }
  }
}
