import { z } from 'zod';
import {
  canEditBlob,
  ensureBlobConfigured,
  isSafeStoragePath,
  putBinaryBlob,
  readBlobMeta,
  readJsonBody,
  requireAuth,
  sendJson,
  writeBlobMeta,
  type VercelReq,
  type VercelRes,
} from '../_lib/shared.js';

const updateContentSchema = z.object({
  storagePath: z.string().min(1).max(255),
  content: z.string().max(2_000_000),
});

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'PUT') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  if (!ensureBlobConfigured(res)) return;
  const user = await requireAuth(req, res);
  if (!user) return;

  try {
    const body = await readJsonBody(req);
    const parsed = updateContentSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Invalid content payload.' });
      return;
    }

    if (!isSafeStoragePath(parsed.data.storagePath)) {
      sendJson(res, 400, { error: 'Invalid storage path.' });
      return;
    }

    const record = await readBlobMeta(parsed.data.storagePath);
    if (!record) {
      sendJson(res, 404, { error: 'File not found.' });
      return;
    }
    if (!canEditBlob(record, user)) {
      sendJson(res, 403, { error: 'You do not have permission to edit this file.' });
      return;
    }
    if (!['txt', 'md', 'csv', 'json', 'svg'].includes(record.fileType)) {
      sendJson(res, 400, { error: 'Only text-based files can be edited inline.' });
      return;
    }

    await putBinaryBlob(record.storagePath, parsed.data.content, record.mimeType, true);
    const newSize = Buffer.byteLength(parsed.data.content, 'utf8');
    record.fileSize = newSize;
    await writeBlobMeta(record);

    sendJson(res, 200, { fileSize: newSize });
  } catch (err) {
    console.error('Update content error:', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to save changes.' });
  }
}
