import type { IncomingMessage, ServerResponse } from 'http';

export default async function handler(_req: IncomingMessage, res: ServerResponse): Promise<void> {
  const configured = Boolean(
    process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN)
  );
  const blobAccess = process.env.BLOB_ACCESS === 'public' ? 'public' : 'private';

  let sharedStatus: 'ok' | 'error' = 'ok';
  let sharedError: string | undefined;
  try {
    await import('./_lib/shared.js');
  } catch (err) {
    sharedStatus = 'error';
    sharedError =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(
    JSON.stringify({
      status: sharedStatus === 'ok' ? 'ok' : 'degraded',
      storage: 'vercel-blob',
      blobConfigured: configured,
      blobAccess,
      nodeVersion: process.version,
      sharedStatus,
      ...(sharedError ? { sharedError } : {}),
    })
  );
}
