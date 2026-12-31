import crypto from 'crypto';
import path from 'path';
import { z } from 'zod';
import {
  canReadBlob,
  copyBinaryBlob,
  ensureBlobConfigured,
  isSafeStoragePath,
  readBlobMeta,
  readJsonBody,
  requireAuth,
  sanitizeFileName,
  sanitizeUid,
  sendJson,
  writeBlobMeta,
  type VercelReq,
  type VercelRes,
} from '../_lib/shared.js';

const copySchema = z.object({
  storagePath: z.string().min(1).max(255),
  newName: z.string().min(1).max(255),
  shareToken: z.string().optional(),
});

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  if (!ensureBlobConfigured(res)) return;
  const user = await requireAuth(req, res);
  if (!user) return;

  try {
    const body = await readJsonBody(req);
    const parsed = copySchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Invalid copy request.' });
      return;
    }

    if (!isSafeStoragePath(parsed.data.storagePath)) {
      sendJson(res, 400, { error: 'Invalid storage path.' });
      return;
    }

    const source = await readBlobMeta(parsed.data.storagePath);
    if (!source) {
      sendJson(res, 404, { error: 'Source file not found.' });
      return;
    }
    if (!canReadBlob(source, user, parsed.data.shareToken)) {
      sendJson(res, 403, { error: 'Access denied.' });
      return;
    }

    const safeUid = sanitizeUid(user.uid);
    const ext = path.extname(source.storagePath).replace('.', '').toLowerCase() || 'bin';
    const destStoragePath = `${safeUid}/${crypto.randomUUID()}.${ext}`;
    const cleanName = sanitizeFileName(parsed.data.newName);

    await copyBinaryBlob(source.storagePath, destStoragePath, source.mimeType);
    await writeBlobMeta({
      storagePath: destStoragePath,
      ownerUid: user.uid,
      originalName: cleanName,
      mimeType: source.mimeType,
      fileType: source.fileType,
      fileSize: source.fileSize,
      createdAt: new Date().toISOString(),
      shares: [],
    });

    sendJson(res, 201, {
      storagePath: destStoragePath,
      name: cleanName,
      mimeType: source.mimeType,
      fileType: source.fileType,
      fileSize: source.fileSize,
    });
  } catch (err) {
    console.error('Copy file error:', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to copy file.' });
  }
}
