import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  buildSamplePdfBuffer,
  ensureBlobConfigured,
  putBinaryBlob,
  requireAuth,
  sanitizeUid,
  sendJson,
  writeBlobMeta,
  type VercelReq,
  type VercelRes,
} from '../_lib/shared.js';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  if (!ensureBlobConfigured(res)) return;
  const user = await requireAuth(req, res);
  if (!user) return;

  try {
    const safeUid = sanitizeUid(user.uid);
    const now = new Date().toISOString();

    const saveBuffer = async (
      name: string,
      ext: string,
      mimeType: string,
      buf: Buffer,
      folderKey: string,
      description: string,
      isStarred: boolean
    ) => {
      const storagePath = `${safeUid}/${crypto.randomUUID()}.${ext}`;
      await putBinaryBlob(storagePath, buf, mimeType, false);
      await writeBlobMeta({
        storagePath,
        ownerUid: user.uid,
        originalName: name,
        mimeType,
        fileType: ext,
        fileSize: buf.byteLength,
        createdAt: now,
        shares: [],
      });
      return {
        name,
        fileType: ext,
        mimeType,
        fileSize: buf.byteLength,
        storagePath,
        folderKey,
        description,
        isStarred,
      };
    };

    const samplePdf = buildSamplePdfBuffer(
      'CloudDrive Product Brief — Q1 2027',
      'Prepared by Product Design & Platform Engineering',
      [
        '1. Objective: Deliver unified file management with granular link sharing.',
        '2. Security: Short-lived signed URLs ensure zero public exposure of private blobs.',
        '3. Storage Analytics: Real-time category breakdown across documents, media, and archives.',
        '4. Milestones: Beta rollout in January, full workspace migration in February.',
      ]
    );

    const sampleCsv = Buffer.from(
      'Department,Category,Budget ($),Actual ($),Variance (%)\nEngineering,Cloud Infrastructure,48000,45200,-5.8\nDesign,Prototyping & Media,18000,17450,-3.1\nOperations,Security Audits,24000,22900,-4.6\nMarketing,Launch Campaign,35000,36800,5.1\nProduct,User Research,14000,12600,-10.0\n',
      'utf8'
    );

    const sampleTxt = Buffer.from(
      'Release Checklist — CloudDrive v1.4\n===================================\n\n- Verify single-click preview for PDF, images, audio, video, CSV, JSON, and TXT.\n- Confirm Trash soft-delete, restore, and permanent storage cleanup.\n- Test granular sharing permissions (Viewer, Commenter, Editor) and link revocation.\n- Audit responsive navigation across desktop, tablet, and mobile viewports.\n',
      'utf8'
    );

    const sampleJson = Buffer.from(
      JSON.stringify(
        {
          workspace: 'CloudDrive',
          version: '1.4.0',
          storageQuotaGB: 15,
          supportedFormats: ['pdf', 'docx', 'xlsx', 'pptx', 'png', 'jpg', 'svg', 'mp4', 'mp3', 'zip', 'txt', 'csv', 'json'],
          features: { signedUrls: true, granularSharing: true, trashRecoveryDays: 30 },
        },
        null,
        2
      ),
      'utf8'
    );

    const sampleSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
  <rect width="800" height="450" fill="#F8FAFD"/>
  <rect x="40" y="40" width="720" height="370" rx="16" fill="#FFFFFF" stroke="#DADCE0" stroke-width="2"/>
  <text x="80" y="96" font-family="sans-serif" font-size="22" font-weight="600" fill="#1F1F1F">CloudDrive System Architecture</text>
  <rect x="80" y="140" width="180" height="100" rx="12" fill="#E8F0FE" stroke="#1A73E8" stroke-width="2"/>
  <text x="170" y="185" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="600" fill="#0B57D0">Web Client</text>
  <text x="170" y="206" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#444746">React + Zustand</text>
  <line x1="260" y1="190" x2="310" y2="190" stroke="#5F6368" stroke-width="2"/>
  <rect x="310" y="140" width="180" height="100" rx="12" fill="#E6F4EA" stroke="#1E8E3E" stroke-width="2"/>
  <text x="400" y="185" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="600" fill="#137333">Auth & Metadata</text>
  <text x="400" y="206" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#444746">Firebase Firestore</text>
  <line x1="490" y1="190" x2="540" y2="190" stroke="#5F6368" stroke-width="2"/>
  <rect x="540" y="140" width="180" height="100" rx="12" fill="#FEF7E0" stroke="#F9AB00" stroke-width="2"/>
  <text x="630" y="185" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="600" fill="#B06000">Signed Storage</text>
  <text x="630" y="206" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#444746">HMAC Short-Lived URLs</text>
  <text x="80" y="330" font-family="sans-serif" font-size="13" fill="#5F6368">Zero public buckets · Strict ownership rules · 15-minute signed blob access</text>
</svg>`,
      'utf8'
    );

    const tasks = [
      saveBuffer('Q1_Product_Brief.pdf', 'pdf', 'application/pdf', samplePdf, 'root', 'Executive product brief and roadmap summary.', true),
      saveBuffer('Department_Budget_2027.csv', 'csv', 'text/csv', sampleCsv, 'finance', 'Quarterly budget vs actual spend by department.', false),
      saveBuffer('Release_Checklist.txt', 'txt', 'text/plain', sampleTxt, 'docs', 'Pre-launch verification checklist for v1.4.', false),
      saveBuffer('Workspace_Config.json', 'json', 'application/json', sampleJson, 'docs', 'API format configuration and quota defaults.', false),
      saveBuffer('System_Architecture.svg', 'svg', 'image/svg+xml', sampleSvg, 'design', 'High-level cloud storage and security flow.', true),
    ];

    const archImgPath = path.resolve(process.cwd(), 'src/assets/images/drive_sample_architecture_1798614372902.jpg');
    if (fs.existsSync(archImgPath)) {
      tasks.push(
        saveBuffer(
          'Harbor_Pavilion_Concept.jpg',
          'jpg',
          'image/jpeg',
          fs.readFileSync(archImgPath),
          'design',
          'Architectural concept photography for landing hero.',
          true
        )
      );
    }

    const prodImgPath = path.resolve(process.cwd(), 'src/assets/images/drive_sample_product_1798614373999.jpg');
    if (fs.existsSync(prodImgPath)) {
      tasks.push(
        saveBuffer(
          'Audio_Hardware_Study.jpg',
          'jpg',
          'image/jpeg',
          fs.readFileSync(prodImgPath),
          'design',
          'Industrial design studio photograph for launch deck.',
          false
        )
      );
    }

    const results = await Promise.all(tasks);
    sendJson(res, 201, { files: results });
  } catch (err) {
    console.error('Seed samples error:', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to seed sample workspace.' });
  }
}
