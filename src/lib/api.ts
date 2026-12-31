import { upload as vercelBlobUpload } from '@vercel/blob/client';
import { auth } from './firebase';
import type { ShareAccessMode, SharePermission } from '../types/drive';

async function getAuthHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to continue.');
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}

async function readJsonResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  const raw = await res.text();
  let parsed: Record<string, unknown> | null = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    const serverError =
      parsed && typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : null;
    if (serverError) {
      throw new Error(serverError);
    }
    const snippet = raw.replace(/\s+/g, ' ').trim().slice(0, 120);
    throw new Error(
      snippet
        ? `${fallbackMessage} (HTTP ${res.status}: ${snippet})`
        : `${fallbackMessage} (HTTP ${res.status})`
    );
  }
  if (parsed === null) {
    throw new Error(`${fallbackMessage} (server returned an invalid non-JSON response).`);
  }
  return parsed as T;
}

interface BackendCapabilities {
  mode: 'vercel-blob' | 'express';
  blobAccess: 'private' | 'public';
}

let capabilitiesPromise: Promise<BackendCapabilities> | null = null;

function getBackendCapabilities(): Promise<BackendCapabilities> {
  if (!capabilitiesPromise) {
    capabilitiesPromise = fetch('/api/health')
      .then(async (res) => {
        if (!res.ok) return { mode: 'express' as const, blobAccess: 'private' as const };
        const data = await res.json().catch(() => null);
        if (data?.storage === 'vercel-blob') {
          return {
            mode: 'vercel-blob' as const,
            blobAccess: data.blobAccess === 'public' ? ('public' as const) : ('private' as const),
          };
        }
        return { mode: 'express' as const, blobAccess: 'private' as const };
      })
      .catch(() => ({ mode: 'express' as const, blobAccess: 'private' as const }));
  }
  return capabilitiesPromise;
}

function sanitizeUidForPath(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '');
}

function extractSafeExtension(fileName: string): string {
  const parts = fileName.split('.');
  const ext = parts.length > 1 ? (parts.pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  return ext || 'bin';
}

export interface UploadedFileResponse {
  name: string;
  storagePath: string;
  mimeType: string;
  fileType: string;
  fileSize: number;
}

function uploadViaExpress(
  file: File,
  token: string,
  onProgress: (percent: number) => void,
  onRegisterAbort: (abortFn: () => void) => void
): Promise<UploadedFileResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('files', file);

    onRegisterAbort(() => xhr.abort());

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      try {
        const raw = xhr.responseText || '';
        let payload: Record<string, unknown> = {};
        try {
          payload = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        } catch {
          reject(
            new Error(
              raw.trim()
                ? `Upload failed (HTTP ${xhr.status}: ${raw.replace(/\s+/g, ' ').trim().slice(0, 120)})`
                : `Upload failed (HTTP ${xhr.status})`
            )
          );
          return;
        }
        const files = payload.files as UploadedFileResponse[] | undefined;
        if (xhr.status >= 200 && xhr.status < 300 && files?.[0]) {
          onProgress(100);
          resolve(files[0]);
        } else {
          reject(
            new Error(
              typeof payload.error === 'string' && payload.error
                ? payload.error
                : `Upload failed (${xhr.status})`
            )
          );
        }
      } catch {
        reject(new Error('Unexpected upload response from server.'));
      }
    });

    xhr.addEventListener('error', () => reject(new Error('Network error during upload.')));
    xhr.addEventListener('abort', () => reject(new Error('Upload cancelled.')));

    xhr.open('POST', '/api/files/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.send(formData);
  });
}

async function uploadViaVercelBlob(
  file: File,
  uid: string,
  token: string,
  blobAccess: 'private' | 'public',
  onProgress: (percent: number) => void,
  onRegisterAbort: (abortFn: () => void) => void
): Promise<UploadedFileResponse> {
  const controller = new AbortController();
  onRegisterAbort(() => controller.abort());

  const safeUid = sanitizeUidForPath(uid);
  const ext = extractSafeExtension(file.name);
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const storagePath = `${safeUid}/${id}.${ext}`;

  try {
    await vercelBlobUpload(storagePath, file, {
      access: blobAccess,
      handleUploadUrl: '/api/files/upload-token',
      headers: { Authorization: `Bearer ${token}` },
      contentType: file.type || undefined,
      multipart: file.size > 4 * 1024 * 1024,
      abortSignal: controller.signal,
      onUploadProgress: (progress) => {
        onProgress(Math.round(progress.percentage));
      },
    });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error('Upload cancelled.');
    }
    throw err;
  }

  const registerRes = await fetch('/api/files/register', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      storagePath,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
    }),
  });
  onProgress(100);
  return readJsonResponse<UploadedFileResponse>(registerRes, 'Failed to finalize uploaded file.');
}

export function uploadFileWithProgress(
  file: File,
  onProgress: (percent: number) => void,
  onRegisterAbort: (abortFn: () => void) => void
): Promise<UploadedFileResponse> {
  const user = auth.currentUser;
  if (!user) {
    return Promise.reject(new Error('Please sign in to upload files.'));
  }

  return Promise.all([user.getIdToken(), getBackendCapabilities()]).then(
    ([token, caps]) => {
      if (caps.mode === 'vercel-blob') {
        return uploadViaVercelBlob(file, user.uid, token, caps.blobAccess, onProgress, onRegisterAbort);
      }
      return uploadViaExpress(file, token, onProgress, onRegisterAbort);
    }
  );
}

export async function createEditableDoc(
  name: string,
  kind: 'doc' | 'sheet' | 'slide',
  content?: string
): Promise<UploadedFileResponse> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/files/create-doc', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name, kind, content }),
  });
  return readJsonResponse<UploadedFileResponse>(res, 'Failed to create document.');
}

export async function updateFileContent(
  storagePath: string,
  content: string
): Promise<{ fileSize: number }> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/files/content', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ storagePath, content }),
  });
  return readJsonResponse<{ fileSize: number }>(res, 'Failed to save changes.');
}

export async function copyStoredBlob(
  storagePath: string,
  newName: string,
  shareToken?: string
): Promise<UploadedFileResponse> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/files/copy', {
    method: 'POST',
    headers,
    body: JSON.stringify({ storagePath, newName, shareToken }),
  });
  return readJsonResponse<UploadedFileResponse>(res, 'Failed to copy file.');
}

export async function signFileUrl(params: {
  storagePath: string;
  downloadName?: string;
  download?: boolean;
  shareToken?: string;
}): Promise<{ url: string; expiresAt: number; mimeType: string; fileSize: number }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth.currentUser) {
    headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
  }
  const res = await fetch('/api/files/sign', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return readJsonResponse<{ url: string; expiresAt: number; mimeType: string; fileSize: number }>(
    res,
    'Could not generate file access link.'
  );
}

export async function syncShareGrant(params: {
  storagePath: string;
  token: string;
  email: string;
  permission: SharePermission;
  accessMode: ShareAccessMode;
  revoked: boolean;
}): Promise<void> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/shares/sync', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    await readJsonResponse(res, 'Failed to update share access.');
  }
}

export async function deleteStoredBlob(storagePath: string): Promise<void> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/files/blob', {
    method: 'DELETE',
    headers,
    body: JSON.stringify({ storagePath }),
  });
  if (!res.ok) {
    await readJsonResponse(res, 'Failed to remove file from storage.');
  }
}

export interface SampleFileSeed extends UploadedFileResponse {
  folderKey: string;
  description: string;
  isStarred: boolean;
}

export async function seedSampleFilesOnServer(): Promise<SampleFileSeed[]> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/files/seed-samples', {
    method: 'POST',
    headers,
  });
  const data = await readJsonResponse<{ files: SampleFileSeed[] }>(
    res,
    'Failed to seed sample workspace.'
  );
  return data.files;
}
