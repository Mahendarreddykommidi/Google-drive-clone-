import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_ROOT = path.resolve(__dirname, 'uploads');
const REGISTRY_PATH = path.resolve(UPLOAD_ROOT, '_registry.json');
const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB per file

const SIGNING_SECRET =
  process.env.STORAGE_SIGNING_SECRET && process.env.STORAGE_SIGNING_SECRET.length >= 16
    ? process.env.STORAGE_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

if (!fs.existsSync(UPLOAD_ROOT)) {
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
}

// Initialize Firebase Admin strictly with projectId for zero-IAM verifyIdToken()
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
  'png', 'jpg', 'jpeg', 'svg', 'webp', 'gif',
  'mp4', 'mov', 'webm', 'mp3', 'wav', 'ogg',
  'zip', 'rar', 'txt', 'md', 'csv', 'json',
]);

interface BlobShareGrant {
  token: string;
  email: string;
  permission: 'viewer' | 'commenter' | 'editor';
  accessMode: 'restricted' | 'anyone';
  revoked: boolean;
}

interface BlobRecord {
  storagePath: string;
  ownerUid: string;
  originalName: string;
  mimeType: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
  shares: BlobShareGrant[];
}

interface RegistryData {
  blobs: Record<string, BlobRecord>;
}

function readRegistry(): RegistryData {
  try {
    if (!fs.existsSync(REGISTRY_PATH)) return { blobs: {} };
    const raw = fs.readFileSync(REGISTRY_PATH, 'utf8');
    const parsed = JSON.parse(raw) as RegistryData;
    return parsed && typeof parsed.blobs === 'object' ? parsed : { blobs: {} };
  } catch {
    return { blobs: {} };
  }
}

function writeRegistry(registry: RegistryData): void {
  const tempPath = `${REGISTRY_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(registry, null, 2), 'utf8');
  fs.renameSync(tempPath, REGISTRY_PATH);
}

function safeResolveBlob(storagePath: string): string | null {
  if (!storagePath || storagePath.includes('\0') || storagePath.includes('..')) return null;
  const resolved = path.resolve(UPLOAD_ROOT, storagePath);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) return null;
  return resolved;
}

function detectFileType(fileName: string, mimeType: string): string {
  const ext = path.extname(fileName).replace('.', '').toLowerCase();
  if (ext === 'jpeg') return 'jpg';
  if (ALLOWED_EXTENSIONS.has(ext)) return ext;
  if (mimeType.includes('pdf')) return 'pdf';
  if (mimeType.startsWith('image/')) return 'png';
  if (mimeType.startsWith('video/')) return 'mp4';
  if (mimeType.startsWith('audio/')) return 'mp3';
  if (mimeType.includes('json')) return 'json';
  if (mimeType.includes('csv')) return 'csv';
  if (mimeType.includes('text')) return 'txt';
  return 'txt';
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(raw || 'untitled').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
  return base.slice(0, 200) || 'untitled';
}

function createSignedUrl(storagePath: string, downloadName: string, asDownload: boolean): { url: string; expiresAt: number } {
  const exp = Math.floor(Date.now() / 1000) + 900; // 15 minutes
  const dl = asDownload ? '1' : '0';
  const payload = `${storagePath}|${exp}|${dl}|${downloadName}`;
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('hex');
  const params = new URLSearchParams({
    p: storagePath,
    exp: String(exp),
    dl,
    name: downloadName,
    sig,
  });
  return { url: `/api/files/blob?${params.toString()}`, expiresAt: exp * 1000 };
}

function verifySignature(storagePath: string, expStr: string, dl: string, name: string, sig: string): boolean {
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  if (!sig || !/^[a-f0-9]{64}$/.test(sig)) return false;
  const payload = `${storagePath}|${exp}|${dl}|${name}`;
  const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

interface AuthedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    emailVerified?: boolean;
    name?: string;
  };
}

async function verifyBearerToken(req: Request): Promise<AuthedRequest['user'] | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified,
      name: decoded.name,
    };
  } catch {
    return null;
  }
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const user = await verifyBearerToken(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  req.user = user;
  next();
}

function ensureUserDir(uid: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
  const dir = path.resolve(UPLOAD_ROOT, safeUid);
  if (!dir.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Invalid storage namespace.');
  }
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const authed = req as AuthedRequest;
    if (!authed.user?.uid) {
      cb(new Error('Unauthorized'), '');
      return;
    }
    try {
      cb(null, ensureUserDir(authed.user.uid));
    } catch (err) {
      cb(err as Error, '');
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace('.', '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : 'bin';
    cb(null, `${crypto.randomUUID()}.${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 10 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace('.', '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error(`Unsupported file extension ".${ext || 'unknown'}".`));
      return;
    }
    cb(null, true);
  },
});

function buildSamplePdfBuffer(title: string, subtitle: string, lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const textOps: string[] = [
    'BT',
    '/F1 20 Tf',
    '54 740 Td',
    `(${esc(title)}) Tj`,
    '/F1 11 Tf',
    '0 -26 Td',
    `(${esc(subtitle)}) Tj`,
    '0 -30 Td',
  ];
  for (const line of lines) {
    textOps.push(`(${esc(line)}) Tj`);
    textOps.push('0 -18 Td');
  }
  textOps.push('ET');
  const stream = textOps.join('\n');

  const objects: string[] = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj\n',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
    `5 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function canReadBlob(
  record: BlobRecord,
  user: AuthedRequest['user'] | null,
  shareToken?: string
): boolean {
  if (user && record.ownerUid === user.uid) return true;
  if (user && user.email && user.emailVerified) {
    const emailLower = user.email.toLowerCase();
    if (record.shares.some((s) => !s.revoked && s.email.toLowerCase() === emailLower)) {
      return true;
    }
  }
  if (shareToken) {
    const match = record.shares.find((s) => !s.revoked && s.token === shareToken);
    if (match && match.accessMode === 'anyone') return true;
  }
  return false;
}

function canEditBlob(record: BlobRecord, user: NonNullable<AuthedRequest['user']>): boolean {
  if (record.ownerUid === user.uid) return true;
  if (user.email && user.emailVerified) {
    const emailLower = user.email.toLowerCase();
    return record.shares.some(
      (s) => !s.revoked && s.email.toLowerCase() === emailLower && s.permission === 'editor'
    );
  }
  return false;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Disable leaking server info
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Upload real binary files
  app.post('/api/files/upload', requireAuth, (req: AuthedRequest, res: Response) => {
    upload.array('files', 10)(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'File upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No files provided.' });
        return;
      }
      const uid = req.user!.uid;
      const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
      const registry = readRegistry();
      const uploaded = files.map((file) => {
        const storagePath = `${safeUid}/${file.filename}`;
        const cleanName = sanitizeFileName(file.originalname);
        const fileType = detectFileType(cleanName, file.mimetype);
        const now = new Date().toISOString();
        registry.blobs[storagePath] = {
          storagePath,
          ownerUid: uid,
          originalName: cleanName,
          mimeType: file.mimetype || 'application/octet-stream',
          fileType,
          fileSize: file.size,
          createdAt: now,
          shares: [],
        };
        return {
          name: cleanName,
          storagePath,
          mimeType: file.mimetype || 'application/octet-stream',
          fileType,
          fileSize: file.size,
        };
      });
      writeRegistry(registry);
      res.status(201).json({ files: uploaded });
    });
  });

  // Create real editable Docs / Sheets / Slides files on disk
  const createDocSchema = z.object({
    name: z.string().min(1).max(200),
    kind: z.enum(['doc', 'sheet', 'slide']),
    content: z.string().max(2_000_000).optional(),
  });

  app.post('/api/files/create-doc', requireAuth, (req: AuthedRequest, res: Response) => {
    const parsed = createDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document parameters.' });
      return;
    }
    const uid = req.user!.uid;
    const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
    const userDir = ensureUserDir(uid);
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

    const storedFile = `${crypto.randomUUID()}.${ext}`;
    const fullPath = path.resolve(userDir, storedFile);
    fs.writeFileSync(fullPath, defaultContent, 'utf8');
    const size = Buffer.byteLength(defaultContent, 'utf8');
    const storagePath = `${safeUid}/${storedFile}`;
    const registry = readRegistry();
    registry.blobs[storagePath] = {
      storagePath,
      ownerUid: uid,
      originalName: finalName,
      mimeType,
      fileType: ext,
      fileSize: size,
      createdAt: new Date().toISOString(),
      shares: [],
    };
    writeRegistry(registry);

    res.status(201).json({ name: finalName, storagePath, mimeType, fileType: ext, fileSize: size });
  });

  // Update text/csv/json content for editable files
  const updateContentSchema = z.object({
    storagePath: z.string().min(1).max(255),
    content: z.string().max(2_000_000),
  });

  app.put('/api/files/content', requireAuth, (req: AuthedRequest, res: Response) => {
    const parsed = updateContentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid content payload.' });
      return;
    }
    const registry = readRegistry();
    const record = registry.blobs[parsed.data.storagePath];
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    if (!canEditBlob(record, req.user!)) {
      res.status(403).json({ error: 'You do not have permission to edit this file.' });
      return;
    }
    if (!['txt', 'md', 'csv', 'json', 'svg'].includes(record.fileType)) {
      res.status(400).json({ error: 'Only text-based files can be edited inline.' });
      return;
    }
    const resolved = safeResolveBlob(parsed.data.storagePath);
    if (!resolved) {
      res.status(400).json({ error: 'Invalid storage path.' });
      return;
    }
    fs.writeFileSync(resolved, parsed.data.content, 'utf8');
    const newSize = Buffer.byteLength(parsed.data.content, 'utf8');
    record.fileSize = newSize;
    writeRegistry(registry);
    res.json({ fileSize: newSize });
  });

  // Copy blob safely to caller's namespace
  const copySchema = z.object({
    storagePath: z.string().min(1).max(255),
    newName: z.string().min(1).max(255),
    shareToken: z.string().optional(),
  });

  app.post('/api/files/copy', requireAuth, (req: AuthedRequest, res: Response) => {
    const parsed = copySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid copy request.' });
      return;
    }
    const registry = readRegistry();
    const source = registry.blobs[parsed.data.storagePath];
    if (!source) {
      res.status(404).json({ error: 'Source file not found.' });
      return;
    }
    if (!canReadBlob(source, req.user!, parsed.data.shareToken)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const sourceAbs = safeResolveBlob(source.storagePath);
    if (!sourceAbs || !fs.existsSync(sourceAbs)) {
      res.status(404).json({ error: 'Source binary missing.' });
      return;
    }
    const uid = req.user!.uid;
    const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
    const ext = path.extname(source.storagePath).replace('.', '').toLowerCase() || 'bin';
    const destName = `${crypto.randomUUID()}.${ext}`;
    const destAbs = path.resolve(ensureUserDir(uid), destName);
    fs.copyFileSync(sourceAbs, destAbs);
    const destStoragePath = `${safeUid}/${destName}`;
    const cleanName = sanitizeFileName(parsed.data.newName);
    registry.blobs[destStoragePath] = {
      storagePath: destStoragePath,
      ownerUid: uid,
      originalName: cleanName,
      mimeType: source.mimeType,
      fileType: source.fileType,
      fileSize: source.fileSize,
      createdAt: new Date().toISOString(),
      shares: [],
    };
    writeRegistry(registry);
    res.status(201).json({
      storagePath: destStoragePath,
      name: cleanName,
      mimeType: source.mimeType,
      fileType: source.fileType,
      fileSize: source.fileSize,
    });
  });

  // Issue short-lived signed preview/download URL (never exposes private files via static path)
  const signSchema = z.object({
    storagePath: z.string().min(1).max(255),
    downloadName: z.string().min(1).max(255).optional(),
    download: z.boolean().optional(),
    shareToken: z.string().max(128).optional(),
  });

  app.post('/api/files/sign', async (req: Request, res: Response) => {
    const parsed = signSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid sign request.' });
      return;
    }
    const user = await verifyBearerToken(req);
    const registry = readRegistry();
    const record = registry.blobs[parsed.data.storagePath];
    if (!record) {
      res.status(404).json({ error: 'File not found in storage.' });
      return;
    }
    if (!canReadBlob(record, user, parsed.data.shareToken)) {
      res.status(403).json({ error: 'Access denied for this file.' });
      return;
    }
    const resolved = safeResolveBlob(record.storagePath);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Stored file binary unavailable.' });
      return;
    }
    const name = sanitizeFileName(parsed.data.downloadName || record.originalName);
    const signed = createSignedUrl(record.storagePath, name, Boolean(parsed.data.download));
    res.json({
      url: signed.url,
      expiresAt: signed.expiresAt,
      mimeType: record.mimeType,
      fileSize: record.fileSize,
    });
  });

  // Serve private file strictly via HMAC-verified short-lived URL
  app.get('/api/files/blob', (req: Request, res: Response) => {
    const storagePath = String(req.query.p || '');
    const exp = String(req.query.exp || '');
    const dl = String(req.query.dl || '0');
    const name = sanitizeFileName(String(req.query.name || 'file'));
    const sig = String(req.query.sig || '');

    if (!verifySignature(storagePath, exp, dl, name, sig)) {
      res.status(403).json({ error: 'Invalid or expired download link.' });
      return;
    }
    const resolved = safeResolveBlob(storagePath);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const registry = readRegistry();
    const record = registry.blobs[storagePath];
    const mimeType = record?.mimeType || 'application/octet-stream';

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    // Force attachment for SVG/HTML-capable inline downloads to avoid active content execution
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

    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `${safeInline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(name)}"`
    );
    fs.createReadStream(resolved).pipe(res);
  });

  // Sync sharing grants from owner so signed URLs honor access control & revocation
  const syncShareSchema = z.object({
    storagePath: z.string().min(1).max(255),
    token: z.string().min(8).max(128),
    email: z.string().email().max(254),
    permission: z.enum(['viewer', 'commenter', 'editor']),
    accessMode: z.enum(['restricted', 'anyone']),
    revoked: z.boolean(),
  });

  app.post('/api/shares/sync', requireAuth, (req: AuthedRequest, res: Response) => {
    const parsed = syncShareSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid share payload.' });
      return;
    }
    const registry = readRegistry();
    const record = registry.blobs[parsed.data.storagePath];
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    if (record.ownerUid !== req.user!.uid) {
      res.status(403).json({ error: 'Only the file owner can manage shares.' });
      return;
    }
    const existingIdx = record.shares.findIndex((s) => s.token === parsed.data.token);
    const grant: BlobShareGrant = {
      token: parsed.data.token,
      email: parsed.data.email.toLowerCase(),
      permission: parsed.data.permission,
      accessMode: parsed.data.accessMode,
      revoked: parsed.data.revoked,
    };
    if (existingIdx >= 0) {
      record.shares[existingIdx] = grant;
    } else {
      record.shares.push(grant);
    }
    writeRegistry(registry);
    res.json({ ok: true });
  });

  // Permanently delete blob from disk (owner only)
  const deleteBlobSchema = z.object({
    storagePath: z.string().min(1).max(255),
  });

  app.delete('/api/files/blob', requireAuth, (req: AuthedRequest, res: Response) => {
    const parsed = deleteBlobSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid delete request.' });
      return;
    }
    const registry = readRegistry();
    const record = registry.blobs[parsed.data.storagePath];
    if (record && record.ownerUid !== req.user!.uid) {
      res.status(403).json({ error: 'Only the owner can permanently delete this file.' });
      return;
    }
    const resolved = safeResolveBlob(parsed.data.storagePath);
    if (resolved && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    if (record) {
      delete registry.blobs[parsed.data.storagePath];
      writeRegistry(registry);
    }
    res.json({ ok: true });
  });

  // Seed realistic sample files with real binaries for preview/download/storage testing
  app.post('/api/files/seed-samples', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.uid;
    const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
    const userDir = ensureUserDir(uid);
    const registry = readRegistry();
    const now = new Date().toISOString();

    const saveBuffer = (name: string, ext: string, mimeType: string, buf: Buffer, folderKey: string, description: string, starred: boolean) => {
      const filename = `${crypto.randomUUID()}.${ext}`;
      fs.writeFileSync(path.resolve(userDir, filename), buf);
      const storagePath = `${safeUid}/${filename}`;
      registry.blobs[storagePath] = {
        storagePath,
        ownerUid: uid,
        originalName: name,
        mimeType,
        fileType: ext,
        fileSize: buf.byteLength,
        createdAt: now,
        shares: [],
      };
      return { name, fileType: ext, mimeType, fileSize: buf.byteLength, storagePath, folderKey, description, isStarred: starred };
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

    const results = [
      saveBuffer('Q1_Product_Brief.pdf', 'pdf', 'application/pdf', samplePdf, 'root', 'Executive product brief and roadmap summary.', true),
      saveBuffer('Department_Budget_2027.csv', 'csv', 'text/csv', sampleCsv, 'finance', 'Quarterly budget vs actual spend by department.', false),
      saveBuffer('Release_Checklist.txt', 'txt', 'text/plain', sampleTxt, 'docs', 'Pre-launch verification checklist for v1.4.', false),
      saveBuffer('Workspace_Config.json', 'json', 'application/json', sampleJson, 'docs', 'API format configuration and quota defaults.', false),
      saveBuffer('System_Architecture.svg', 'svg', 'image/svg+xml', sampleSvg, 'design', 'High-level cloud storage and security flow.', true),
    ];

    const archImgPath = path.resolve(__dirname, 'src/assets/images/drive_sample_architecture_1798614372902.jpg');
    if (fs.existsSync(archImgPath)) {
      results.push(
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

    const prodImgPath = path.resolve(__dirname, 'src/assets/images/drive_sample_product_1798614373999.jpg');
    if (fs.existsSync(prodImgPath)) {
      results.push(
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

    writeRegistry(registry);
    res.status(201).json({ files: results });
  });

  // Error handler for API routes
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API Error:', err);
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  // Serve Vite dev server or static production dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CloudDrive server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
