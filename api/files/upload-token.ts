import path from 'path';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import {
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
  ensureBlobConfigured,
  isSafeStoragePath,
  readJsonBody,
  requireAuth,
  sanitizeUid,
  sendJson,
  type VercelReq,
  type VercelRes,
} from '../_lib/shared.js';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  if (!ensureBlobConfigured(res)) return;

  try {
    const body = await readJsonBody<HandleUploadBody>(req);
    if (body?.type === 'blob.generate-client-token') {
      const user = await requireAuth(req, res);
      if (!user) return;
      const safeUid = sanitizeUid(user.uid);
      const requestedPath = body.payload?.pathname || '';
      if (!isSafeStoragePath(requestedPath) || !requestedPath.startsWith(`${safeUid}/`)) {
        sendJson(res, 403, { error: 'Invalid upload destination path.' });
        return;
      }
      const ext = path.extname(requestedPath).replace('.', '').toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        sendJson(res, 400, { error: `Unsupported file extension ".${ext || 'unknown'}".` });
        return;
      }

      const jsonResponse = await handleUpload({
        body,
        request: req,
        onBeforeGenerateToken: async () => ({
          maximumSizeInBytes: MAX_FILE_SIZE_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
        }),
      });
      sendJson(res, 200, jsonResponse);
      return;
    }

    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async () => {
        throw new Error('Unauthorized upload request.');
      },
    });
    sendJson(res, 200, jsonResponse);
  } catch (err) {
    console.error('Upload token error:', err);
    sendJson(res, 400, { error: err instanceof Error ? err.message : 'Could not authorize upload.' });
  }
}
