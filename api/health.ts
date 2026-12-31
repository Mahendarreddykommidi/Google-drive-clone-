import { getBlobAccess, sendJson, type VercelReq, type VercelRes } from './_lib/shared.js';

export default function handler(_req: VercelReq, res: VercelRes): void {
  const configured = Boolean(
    process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN)
  );
  sendJson(res, 200, {
    status: 'ok',
    storage: 'vercel-blob',
    blobConfigured: configured,
    blobAccess: getBlobAccess(),
  });
}
