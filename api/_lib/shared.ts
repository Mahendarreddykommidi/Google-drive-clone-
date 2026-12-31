import crypto from 'crypto';
import fs from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import path from 'path';
import { get, put, del, head, copy, type BlobAccessType } from '@vercel/blob';

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB per file

export const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
  'png', 'jpg', 'jpeg', 'svg', 'webp', 'gif',
  'mp4', 'mov', 'webm', 'mp3', 'wav', 'ogg',
  'zip', 'rar', 'txt', 'md', 'csv', 'json',
]);

export interface BlobShareGrant {
  token: string;
  email: string;
  permission: 'viewer' | 'commenter' | 'editor';
  accessMode: 'restricted' | 'anyone';
  revoked: boolean;
}

export interface BlobRecord {
  storagePath: string;
  ownerUid: string;
  originalName: string;
  mimeType: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
  shares: BlobShareGrant[];
}

export interface AuthedUser {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
}

export type VercelReq = IncomingMessage & {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  method?: string;
  headers: IncomingMessage['headers'];
};

export type VercelRes = ServerResponse & {
  status?: (code: number) => VercelRes;
  json?: (body: unknown) => void;
};

function readProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
    if (raw.projectId) return raw.projectId;
  } catch {
    // Fall back to known project ID if config file is unavailable in bundle
  }
  return 'automatic-mantis-42bjt';
}

const PROJECT_ID = readProjectId();
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { keys: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.keys;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status}).`);
  }
  const keys = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000;
  cachedCerts = { keys, expiresAt: Date.now() + Math.max(60_000, maxAgeMs) };
  return keys;
}

export function getBlobAccess(): BlobAccessType {
  return process.env.BLOB_ACCESS === 'public' ? 'public' : 'private';
}

export function ensureBlobConfigured(res: VercelRes): boolean {
  const hasToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const hasOidc = Boolean(process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN);
  if (!hasToken && !hasOidc) {
    sendJson(res, 503, {
      error:
        'Vercel Blob storage is not configured. Enable a Private Blob store in Vercel → Storage (sets BLOB_READ_WRITE_TOKEN) and redeploy.',
    });
    return false;
  }
  return true;
}

function getSigningSecret(): string {
  if (process.env.STORAGE_SIGNING_SECRET && process.env.STORAGE_SIGNING_SECRET.length >= 16) {
    return process.env.STORAGE_SIGNING_SECRET;
  }
  const seed = process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID;
  if (seed) {
    return crypto.createHmac('sha256', 'clouddrive-signed-url-v1').update(seed).digest('hex');
  }
  throw new Error('Missing signing secret configuration.');
}

export function sendJson(res: VercelRes, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export async function readJsonBody<T = Record<string, unknown>>(req: VercelReq): Promise<T> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return (req.body ? JSON.parse(req.body) : {}) as T;
    }
    if (Buffer.isBuffer(req.body)) {
      const str = req.body.toString('utf8');
      return (str ? JSON.parse(str) : {}) as T;
    }
    return req.body as T;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return (raw ? JSON.parse(raw) : {}) as T;
}

export function getQueryParam(req: VercelReq, key: string): string {
  if (req.query && req.query[key] !== undefined) {
    const val = req.query[key];
    return Array.isArray(val) ? String(val[0] ?? '') : String(val);
  }
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    return url.searchParams.get(key) || '';
  } catch {
    return '';
  }
}

export function sanitizeUid(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function isSafeStoragePath(storagePath: string): boolean {
  if (!storagePath || storagePath.length > 255) return false;
  if (storagePath.includes('\0') || storagePath.includes('..') || storagePath.startsWith('/')) {
    return false;
  }
  if (storagePath.startsWith('_meta/')) return false;
  return /^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/.test(storagePath);
}

export function sanitizeFileName(raw: string): string {
  const base = path.basename(raw || 'untitled').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
  return base.slice(0, 200) || 'untitled';
}

export function detectFileType(fileName: string, mimeType: string): string {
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

export function getMetaPathname(storagePath: string): string {
  return `_meta/${storagePath}.json`;
}

export async function readBlobMeta(storagePath: string): Promise<BlobRecord | null> {
  if (!isSafeStoragePath(storagePath)) return null;
  try {
    const res = await get(getMetaPathname(storagePath), {
      access: getBlobAccess(),
      useCache: false,
    });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const text = await new Response(res.stream).text();
    return JSON.parse(text) as BlobRecord;
  } catch {
    return null;
  }
}

export async function writeBlobMeta(record: BlobRecord): Promise<void> {
  await put(getMetaPathname(record.storagePath), JSON.stringify(record), {
    access: getBlobAccess(),
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

export async function deleteBlobAndMeta(storagePath: string): Promise<void> {
  await del([storagePath, getMetaPathname(storagePath)]);
}

export async function putBinaryBlob(
  storagePath: string,
  body: Buffer | string,
  contentType: string,
  allowOverwrite = false
) {
  return put(storagePath, body, {
    access: getBlobAccess(),
    contentType,
    addRandomSuffix: false,
    allowOverwrite,
  });
}

export async function copyBinaryBlob(fromPath: string, toPath: string, contentType: string) {
  return copy(fromPath, toPath, {
    access: getBlobAccess(),
    contentType,
    addRandomSuffix: false,
    allowOverwrite: false,
  });
}

export async function headBinaryBlob(storagePath: string) {
  return head(storagePath);
}

export async function getBinaryBlob(storagePath: string) {
  return get(storagePath, {
    access: getBlobAccess(),
    useCache: false,
  });
}

export function createSignedUrl(
  storagePath: string,
  downloadName: string,
  asDownload: boolean
): { url: string; expiresAt: number } {
  const exp = Math.floor(Date.now() / 1000) + 900; // 15 minutes
  const dl = asDownload ? '1' : '0';
  const payload = `${storagePath}|${exp}|${dl}|${downloadName}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  const params = new URLSearchParams({
    p: storagePath,
    exp: String(exp),
    dl,
    name: downloadName,
    sig,
  });
  return { url: `/api/files/blob?${params.toString()}`, expiresAt: exp * 1000 };
}

export function verifySignature(
  storagePath: string,
  expStr: string,
  dl: string,
  name: string,
  sig: string
): boolean {
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  if (!sig || !/^[a-f0-9]{64}$/.test(sig)) return false;
  let secret: string;
  try {
    secret = getSigningSecret();
  } catch {
    return false;
  }
  const payload = `${storagePath}|${exp}|${dl}|${name}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

interface FirebaseJwtHeader {
  alg?: string;
  kid?: string;
}

interface FirebaseJwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

export async function verifyBearerToken(req: VercelReq): Promise<AuthedUser | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [encodedHeader, encodedPayload, encodedSig] = parts;
    const jwtHeader = JSON.parse(
      Buffer.from(encodedHeader, 'base64url').toString('utf8')
    ) as FirebaseJwtHeader;
    if (jwtHeader.alg !== 'RS256' || typeof jwtHeader.kid !== 'string' || !jwtHeader.kid) {
      return null;
    }

    const certs = await getFirebasePublicCerts();
    const cert = certs[jwtHeader.kid];
    if (!cert) return null;

    const signedData = Buffer.from(`${encodedHeader}.${encodedPayload}`, 'utf8');
    const signature = Buffer.from(encodedSig, 'base64url');
    const validSig = crypto.verify('RSA-SHA256', signedData, cert, signature);
    if (!validSig) return null;

    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as FirebaseJwtPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      (payload.auth_time !== undefined &&
        (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300)) ||
      payload.aud !== PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${PROJECT_ID}` ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      payload.sub.length > 128
    ) {
      return null;
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      emailVerified: Boolean(payload.email_verified),
      name: typeof payload.name === 'string' ? payload.name : undefined,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(req: VercelReq, res: VercelRes): Promise<AuthedUser | null> {
  const user = await verifyBearerToken(req);
  if (!user) {
    sendJson(res, 401, { error: 'Authentication required.' });
    return null;
  }
  return user;
}

export function canReadBlob(
  record: BlobRecord,
  user: AuthedUser | null,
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

export function canEditBlob(record: BlobRecord, user: AuthedUser): boolean {
  if (record.ownerUid === user.uid) return true;
  if (user.email && user.emailVerified) {
    const emailLower = user.email.toLowerCase();
    return record.shares.some(
      (s) => !s.revoked && s.email.toLowerCase() === emailLower && s.permission === 'editor'
    );
  }
  return false;
}

export function buildSamplePdfBuffer(title: string, subtitle: string, lines: string[]): Buffer {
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
