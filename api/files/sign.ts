import { z } from 'zod';
import {
  canReadBlob,
  createSignedUrl,
  ensureBlobConfigured,
  headBinaryBlob,
  isSafeStoragePath,
  readBlobMeta,
  readJsonBody,
  sanitizeFileName,
  sendJson,
  verifyBearerToken,
  type VercelReq,
  type VercelRes,
} from '../_lib/shared.js';

const signSchema = z.object({
  storagePath: z.string().min(1).max(255),
  downloadName: z.string().min(1).max(255).optional(),
  download: z.boolean().optional(),
  shareToken: z.string().max(128).optional(),
});

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  if (!ensureBlobConfigured(res)) return;

  try {
    const body = await readJsonBody(req);
    const parsed = signSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Invalid sign request.' });
      return;
    }

    if (!isSafeStoragePath(parsed.data.storagePath)) {
      sendJson(res, 400, { error: 'Invalid storage path.' });
      return;
    }

    const user = await verifyBearerToken(req);
    const record = await readBlobMeta(parsed.data.storagePath);
    if (!record) {
      sendJson(res, 404, { error: 'File not found in storage.' });
      return;
    }
    if (!canReadBlob(record, user, parsed.data.shareToken)) {
      sendJson(res, 403, { error: 'Access denied for this file.' });
      return;
    }

    try {
      await headBinaryBlob(record.storagePath);
    } catch {
      sendJson(res, 404, { error: 'Stored file binary unavailable.' });
      return;
    }

    const name = sanitizeFileName(parsed.data.downloadName || record.originalName);
    const signed = createSignedUrl(record.storagePath, name, Boolean(parsed.data.download));
    sendJson(res, 200, {
      url: signed.url,
      expiresAt: signed.expiresAt,
      mimeType: record.mimeType,
      fileSize: record.fileSize,
    });
  } catch (err) {
    console.error('Sign file URL error:', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Could not generate file access link.' });
  }
}
