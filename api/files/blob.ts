import { z } from 'zod';
import {
  deleteBlobAndMeta,
  ensureBlobConfigured,
  getBinaryBlob,
  getQueryParam,
  isSafeStoragePath,
  readBlobMeta,
  readJsonBody,
  requireAuth,
  sanitizeFileName,
  sendJson,
  verifySignature,
  type VercelReq,
  type VercelRes,
} from '../_lib/shared.js';

const deleteBlobSchema = z.object({
  storagePath: z.string().min(1).max(255),
});

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (!ensureBlobConfigured(res)) return;

  if (req.method === 'DELETE') {
    const user = await requireAuth(req, res);
    if (!user) return;
    try {
      const body = await readJsonBody(req);
      const parsed = deleteBlobSchema.safeParse(body);
      if (!parsed.success) {
        sendJson(res, 400, { error: 'Invalid delete request.' });
        return;
      }
      if (!isSafeStoragePath(parsed.data.storagePath)) {
        sendJson(res, 400, { error: 'Invalid storage path.' });
        return;
      }
      const record = await readBlobMeta(parsed.data.storagePath);
      if (record && record.ownerUid !== user.uid) {
        sendJson(res, 403, { error: 'Only the owner can permanently delete this file.' });
        return;
      }
      await deleteBlobAndMeta(parsed.data.storagePath).catch(() => {});
      sendJson(res, 200, { ok: true });
    } catch (err) {
      console.error('Delete blob error:', err);
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to remove file from storage.' });
    }
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    const storagePath = getQueryParam(req, 'p');
    const exp = getQueryParam(req, 'exp');
    const dl = getQueryParam(req, 'dl') || '0';
    const name = sanitizeFileName(getQueryParam(req, 'name') || 'file');
    const sig = getQueryParam(req, 'sig');

    if (!verifySignature(storagePath, exp, dl, name, sig)) {
      sendJson(res, 403, { error: 'Invalid or expired download link.' });
      return;
    }
    if (!isSafeStoragePath(storagePath)) {
      sendJson(res, 400, { error: 'Invalid storage path.' });
      return;
    }

    const [record, blobResult] = await Promise.all([
      readBlobMeta(storagePath),
      getBinaryBlob(storagePath),
    ]);

    if (!blobResult || blobResult.statusCode !== 200 || !blobResult.stream) {
      sendJson(res, 404, { error: 'File not found.' });
      return;
    }

    const mimeType = record?.mimeType || blobResult.blob.contentType || 'application/octet-stream';
    const safeInline =
      dl !== '1' &&
      (mimeType.startsWith('image/jpeg') ||
        mimeType.startsWith('image/png') ||
        mimeType.startsWith('image/webp') ||
        mimeType.startsWith('image/gif') ||
        mimeType === 'application/pdf' ||
        mimeType.startsWith('video/') ||
        mimeType.startsWith('audio/') ||
        mimeType.startsWith('text/plain') ||
        mimeType === 'text/csv' ||
        mimeType === 'application/json');

    res.statusCode = 200;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `${safeInline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(name)}"`
    );

    const reader = blobResult.stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) {
    console.error('Get blob error:', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Failed to stream file from storage.' });
    } else {
      res.end();
    }
  }
}
