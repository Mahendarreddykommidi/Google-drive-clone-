import crypto from 'crypto';
import { z } from 'zod';
import {
  ensureBlobConfigured,
  putBinaryBlob,
  readJsonBody,
  requireAuth,
  sanitizeFileName,
  sanitizeUid,
  sendJson,
  writeBlobMeta,
  type VercelReq,
  type VercelRes,
} from '../_lib/shared.js';

const createDocSchema = z.object({
  name: z.string().min(1).max(200),
  kind: z.enum(['doc', 'sheet', 'slide']),
  content: z.string().max(2_000_000).optional(),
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
    const parsed = createDocSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Invalid document parameters.' });
      return;
    }

    const safeUid = sanitizeUid(user.uid);
    const { kind } = parsed.data;
    const ext = kind === 'sheet' ? 'csv' : kind === 'slide' ? 'json' : 'txt';
    const mimeType =
      kind === 'sheet' ? 'text/csv' : kind === 'slide' ? 'application/json' : 'text/plain';
    const baseName = sanitizeFileName(parsed.data.name).replace(/\.(txt|csv|json|md)$/i, '');
    const finalName = `${baseName}.${ext}`;

    const defaultContent =
      parsed.data.content ??
      (kind === 'sheet'
        ? 'Metric,Q1,Q2,Q3,Q4\nRevenue ($k),120,148,176,214\nOperating Cost ($k),78,84,92,101\nActive Teams,42,56,74,98\n'
        : kind === 'slide'
          ? JSON.stringify(
              {
                title: baseName,
                slides: [
                  { heading: baseName, body: 'Key objectives, product milestones, and launch timeline.' },
                  { heading: 'Priorities', body: '1. Simplify onboarding\n2. Improve sharing speed\n3. Expand storage analytics' },
                  { heading: 'Next Steps', body: 'Confirm design review sign-off by Friday.' },
                ],
              },
              null,
              2
            )
          : `${baseName}\n${'='.repeat(Math.min(baseName.length, 48))}\n\nSummary\nOutline your notes, decisions, and action items here.\n`);

    const storagePath = `${safeUid}/${crypto.randomUUID()}.${ext}`;
    const size = Buffer.byteLength(defaultContent, 'utf8');

    await putBinaryBlob(storagePath, defaultContent, mimeType, false);
    await writeBlobMeta({
      storagePath,
      ownerUid: user.uid,
      originalName: finalName,
      mimeType,
      fileType: ext,
      fileSize: size,
      createdAt: new Date().toISOString(),
      shares: [],
    });

    sendJson(res, 201, { name: finalName, storagePath, mimeType, fileType: ext, fileSize: size });
  } catch (err) {
    console.error('Create doc error:', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to create document.' });
  }
}
