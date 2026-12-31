import { z } from 'zod';
import {
  detectFileType,
  ensureBlobConfigured,
  headBinaryBlob,
  isSafeStoragePath,
  readJsonBody,
  requireAuth,
  sanitizeFileName,
  sanitizeUid,
  sendJson,
  writeBlobMeta,
  type VercelReq,
  type VercelRes,
} from '../_lib/shared.js';

const registerSchema = z.object({
  storagePath: z.string().min(1).max(255),
  name: z.string().min(1).max(255),
  mimeType: z.string().max(160).optional(),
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
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Invalid file registration payload.' });
      return;
    }

    const safeUid = sanitizeUid(user.uid);
    const { storagePath } = parsed.data;
    if (!isSafeStoragePath(storagePath) || !storagePath.startsWith(`${safeUid}/`)) {
      sendJson(res, 403, { error: 'Invalid storage path ownership.' });
      return;
    }

    const info = await headBinaryBlob(storagePath);
    const cleanName = sanitizeFileName(parsed.data.name);
    const mimeType = info.contentType || parsed.data.mimeType || 'application/octet-stream';
    const fileType = detectFileType(cleanName, mimeType);
    const fileSize = info.size;

    await writeBlobMeta({
      storagePath,
      ownerUid: user.uid,
      originalName: cleanName,
      mimeType,
      fileType,
      fileSize,
      createdAt: new Date().toISOString(),
      shares: [],
    });

    sendJson(res, 201, {
      name: cleanName,
      storagePath,
      mimeType,
      fileType,
      fileSize,
    });
  } catch (err) {
    console.error('Register file error:', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to register uploaded file.' });
  }
}
