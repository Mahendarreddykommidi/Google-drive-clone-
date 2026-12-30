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

export interface UploadedFileResponse {
  name: string;
  storagePath: string;
  mimeType: string;
  fileType: string;
  fileSize: number;
}

export function uploadFileWithProgress(
  file: File,
  onProgress: (percent: number) => void,
  onRegisterAbort: (abortFn: () => void) => void
): Promise<UploadedFileResponse> {
  return new Promise((resolve, reject) => {
    const user = auth.currentUser;
    if (!user) {
      reject(new Error('Please sign in to upload files.'));
      return;
    }

    user
      .getIdToken()
      .then((token) => {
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
            const payload = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300 && payload.files?.[0]) {
              onProgress(100);
              resolve(payload.files[0] as UploadedFileResponse);
            } else {
              reject(new Error(payload.error || `Upload failed (${xhr.status})`));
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
      })
      .catch(reject);
  });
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
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create document.');
  return data as UploadedFileResponse;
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
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to save changes.');
  return data as { fileSize: number };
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
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to copy file.');
  return data as UploadedFileResponse;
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
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not generate file access link.');
  return data;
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
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to update share access.');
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
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to remove file from storage.');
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
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to seed sample workspace.');
  return data.files as SampleFileSeed[];
}
