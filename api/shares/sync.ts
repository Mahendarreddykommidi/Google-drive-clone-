import { z } from 'zod';
import {
  ensureBlobConfigured,
  isSafeStoragePath,
  readBlobMeta,
  readJsonBody,
  requireAuth,
  sendJson,
  writeBlobMeta,
  type BlobShareGrant,
  type VercelReq,
  type VercelRes,
} from '../_lib/shared.js';

const syncShareSchema = z.object({
  storagePath: z.string().min(1).max(255),
  token: z.string().min(8).max(128),
  email: z.string().email().max(254),
  permission: z.enum(['viewer', 'commenter', 'editor']),
  accessMode: z.enum(['restricted', 'anyone']),
  revoked: z.boolean(),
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
    const parsed = syncShareSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Invalid share payload.' });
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
    if (record.ownerUid !== user.uid) {
      sendJson(res, 403, { error: 'Only the file owner can manage shares.' });
      return;
    }

    const grant: BlobShareGrant = {
      token: parsed.data.token,
      email: parsed.data.email.toLowerCase(),
      permission: parsed.data.permission,
      accessMode: parsed.data.accessMode,
      revoked: parsed.data.revoked,
    };

    const existingIdx = record.shares.findIndex((s) => s.token === parsed.data.token);
    if (existingIdx >= 0) {
      record.shares[existingIdx] = grant;
    } else {
      record.shares.push(grant);
    }

    await writeBlobMeta(record);
    sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('Share sync error:', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to update share access.' });
  }
}
