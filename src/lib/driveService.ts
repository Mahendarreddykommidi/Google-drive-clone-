import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { deleteStoredBlob, seedSampleFilesOnServer, syncShareGrant } from './api';
import { generateId, generateShareToken } from './utils';
import type {
  ActivityAction,
  ActivityItem,
  FileItem,
  FileShare,
  FolderItem,
  NotificationItem,
  Profile,
  ShareAccessMode,
  ShareLinkDoc,
  SharePermission,
  UserSettings,
} from '../types/drive';

const DEFAULT_QUOTA_BYTES = 15 * 1024 * 1024 * 1024; // 15 GB

export async function ensureUserProfileAndSettings(user: User): Promise<{
  profile: Profile;
  settings: UserSettings;
}> {
  const now = new Date().toISOString();
  const profileRef = doc(db, 'profiles', user.uid);
  const settingsRef = doc(db, 'settings', user.uid);

  let profile: Profile;
  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      profile = snap.data() as Profile;
    } else {
      profile = {
        uid: user.uid,
        fullName: (user.displayName || user.email?.split('@')[0] || 'Drive User').slice(0, 120),
        email: (user.email || 'user@example.com').toLowerCase(),
        avatarUrl: (user.photoURL || '').slice(0, 500),
        storageQuotaBytes: DEFAULT_QUOTA_BYTES,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(profileRef, profile);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `profiles/${user.uid}`);
  }

  let settings: UserSettings;
  try {
    const snap = await getDoc(settingsRef);
    if (snap.exists()) {
      settings = snap.data() as UserSettings;
    } else {
      settings = {
        userId: user.uid,
        theme: 'system',
        defaultView: 'grid',
        compactDensity: false,
        emailNotifications: true,
        updatedAt: now,
      };
      await setDoc(settingsRef, settings);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `settings/${user.uid}`);
  }

  return { profile, settings };
}

export async function updateUserProfile(uid: string, fullName: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      fullName: fullName.trim().slice(0, 120),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function updateUserSettings(
  uid: string,
  patch: Partial<Pick<UserSettings, 'theme' | 'defaultView' | 'compactDensity' | 'emailNotifications'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'settings', uid), {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `settings/${uid}`);
  }
}

export async function fetchOwnedFolders(uid: string): Promise<FolderItem[]> {
  try {
    const q = query(collection(db, 'folders'), where('ownerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FolderItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'folders');
  }
}

export async function fetchOwnedFiles(uid: string): Promise<FileItem[]> {
  try {
    const q = query(collection(db, 'files'), where('ownerId', '==', uid), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FileItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'files');
  }
}

export async function fetchSharesByOwner(uid: string): Promise<FileShare[]> {
  try {
    const q = query(collection(db, 'fileShares'), where('ownerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FileShare, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'fileShares');
  }
}

export async function fetchSharedWithMe(email: string): Promise<FileShare[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  try {
    const q = query(
      collection(db, 'fileShares'),
      where('sharedWithEmail', '==', normalized),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FileShare, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'fileShares');
  }
}

export async function fetchActivities(uid: string): Promise<ActivityItem[]> {
  try {
    const q = query(collection(db, 'activities'), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityItem, 'id'>) }))
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'activities');
  }
}

export async function fetchNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const q = query(collection(db, 'notifications'), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function logActivity(params: {
  userId: string;
  fileId: string;
  itemName: string;
  action: ActivityAction;
  detail: string;
}): Promise<ActivityItem> {
  const id = generateId();
  const entry: Omit<ActivityItem, 'id'> = {
    userId: params.userId,
    fileId: params.fileId.slice(0, 128),
    itemName: params.itemName.slice(0, 255),
    action: params.action,
    detail: params.detail.slice(0, 400),
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'activities', id), entry);
    return { id, ...entry };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `activities/${id}`);
  }
}

export async function pushNotification(params: {
  userId: string;
  title: string;
  message: string;
}): Promise<NotificationItem> {
  const id = generateId();
  const entry: Omit<NotificationItem, 'id'> = {
    userId: params.userId,
    title: params.title.slice(0, 120),
    message: params.message.slice(0, 500),
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'notifications', id), entry);
    return { id, ...entry };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function markAllNotificationsRead(items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.isRead);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.slice(0, 50).forEach((n) => {
      batch.update(doc(db, 'notifications', n.id), { isRead: true });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function createFolderRecord(params: {
  ownerId: string;
  ownerName: string;
  parentFolderId: string;
  name: string;
  color: string;
}): Promise<FolderItem> {
  const id = generateId();
  const now = new Date().toISOString();
  const data: Omit<FolderItem, 'id'> = {
    ownerId: params.ownerId,
    ownerName: params.ownerName.slice(0, 120),
    parentFolderId: params.parentFolderId || '',
    name: params.name.trim().slice(0, 255),
    color: params.color || '#5F6368',
    isStarred: false,
    isTrashed: false,
    isSpam: false,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'folders', id), data);
    await logActivity({
      userId: params.ownerId,
      fileId: id,
      itemName: data.name,
      action: 'create_folder',
      detail: 'Created folder',
    });
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `folders/${id}`);
  }
}

export async function createFileRecord(params: {
  ownerId: string;
  ownerName: string;
  folderId: string;
  name: string;
  fileType: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  description?: string;
  isStarred?: boolean;
}): Promise<FileItem> {
  const id = generateId();
  const now = new Date().toISOString();
  const data: Omit<FileItem, 'id'> = {
    ownerId: params.ownerId,
    ownerName: params.ownerName.slice(0, 120),
    folderId: params.folderId || '',
    name: params.name.trim().slice(0, 255),
    fileType: params.fileType.slice(0, 32),
    mimeType: params.mimeType.slice(0, 160),
    fileSize: Math.max(0, Math.round(params.fileSize)),
    storagePath: params.storagePath.slice(0, 255),
    description: (params.description || '').slice(0, 1000),
    isStarred: Boolean(params.isStarred),
    isTrashed: false,
    isSpam: false,
    isShared: false,
    lastAccessedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'files', id), data);
    await logActivity({
      userId: params.ownerId,
      fileId: id,
      itemName: data.name,
      action: 'upload',
      detail: `Uploaded ${data.fileType.toUpperCase()} file`,
    });
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `files/${id}`);
  }
}

export async function updateFolderRecord(
  folderId: string,
  patch: Partial<Pick<FolderItem, 'name' | 'color' | 'parentFolderId' | 'isStarred' | 'isTrashed' | 'isSpam' | 'deletedAt'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'folders', folderId), {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `folders/${folderId}`);
  }
}

export async function updateFileRecord(
  fileId: string,
  patch: Partial<
    Pick<
      FileItem,
      | 'name'
      | 'folderId'
      | 'description'
      | 'isStarred'
      | 'isTrashed'
      | 'isSpam'
      | 'isShared'
      | 'deletedAt'
      | 'fileSize'
      | 'lastAccessedAt'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'files', fileId), {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `files/${fileId}`);
  }
}

export async function deleteFilePermanently(file: FileItem): Promise<void> {
  try {
    await deleteStoredBlob(file.storagePath).catch(() => {
      // Proceed to remove metadata even if binary was already cleaned up
    });
    await deleteDoc(doc(db, 'files', file.id));
    await logActivity({
      userId: file.ownerId,
      fileId: file.id,
      itemName: file.name,
      action: 'delete_permanent',
      detail: 'Permanently deleted file and removed stored binary',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `files/${file.id}`);
  }
}

export async function deleteFolderPermanently(
  folder: FolderItem,
  allFolders: FolderItem[],
  allFiles: FileItem[]
): Promise<void> {
  const folderIdsToRemove = new Set<string>([folder.id]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const f of allFolders) {
      if (folderIdsToRemove.has(f.parentFolderId) && !folderIdsToRemove.has(f.id)) {
        folderIdsToRemove.add(f.id);
        expanded = true;
      }
    }
  }
  const nestedFiles = allFiles.filter((file) => folderIdsToRemove.has(file.folderId));
  for (const file of nestedFiles) {
    await deleteStoredBlob(file.storagePath).catch(() => {});
  }
  try {
    const batch = writeBatch(db);
    nestedFiles.forEach((f) => batch.delete(doc(db, 'files', f.id)));
    folderIdsToRemove.forEach((id) => batch.delete(doc(db, 'folders', id)));
    await batch.commit();
    await logActivity({
      userId: folder.ownerId,
      fileId: folder.id,
      itemName: folder.name,
      action: 'delete_permanent',
      detail: 'Permanently deleted folder and contents',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `folders/${folder.id}`);
  }
}

export async function createOrUpdateShare(params: {
  owner: Profile;
  itemType: 'file' | 'folder';
  itemId: string;
  itemName: string;
  itemFileType: string;
  itemMimeType: string;
  itemFileSize: number;
  storagePath: string;
  sharedWithEmail: string;
  permission: SharePermission;
  accessMode: ShareAccessMode;
}): Promise<{ share: FileShare; link: ShareLinkDoc }> {
  const shareId = generateId();
  const token = generateShareToken();
  const now = new Date().toISOString();
  const normalizedEmail = params.sharedWithEmail.trim().toLowerCase();

  const shareData: Omit<FileShare, 'id'> = {
    ownerId: params.owner.uid,
    ownerName: params.owner.fullName.slice(0, 120),
    ownerEmail: params.owner.email.toLowerCase(),
    itemType: params.itemType,
    itemId: params.itemId,
    itemName: params.itemName.slice(0, 255),
    itemFileType: params.itemFileType.slice(0, 32),
    itemMimeType: params.itemMimeType.slice(0, 160),
    itemFileSize: Math.max(0, Math.round(params.itemFileSize)),
    storagePath: params.storagePath.slice(0, 255),
    sharedWithEmail: normalizedEmail,
    sharedWithUserId: '',
    permission: params.permission,
    shareToken: token,
    accessMode: params.accessMode,
    createdAt: now,
    updatedAt: now,
  };

  const linkData: Omit<ShareLinkDoc, 'token'> = {
    ownerId: params.owner.uid,
    ownerName: params.owner.fullName.slice(0, 120),
    itemType: params.itemType,
    itemId: params.itemId,
    itemName: params.itemName.slice(0, 255),
    fileType: params.itemFileType.slice(0, 32),
    mimeType: params.itemMimeType.slice(0, 160),
    fileSize: Math.max(0, Math.round(params.itemFileSize)),
    storagePath: params.storagePath.slice(0, 255),
    permission: params.permission,
    accessMode: params.accessMode,
    isRevoked: false,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'fileShares', shareId), shareData);
    await setDoc(doc(db, 'shareLinks', token), linkData);
    if (params.itemType === 'file') {
      await updateDoc(doc(db, 'files', params.itemId), { isShared: true, updatedAt: now });
      await syncShareGrant({
        storagePath: params.storagePath,
        token,
        email: normalizedEmail,
        permission: params.permission,
        accessMode: params.accessMode,
        revoked: false,
      });
    }
    await logActivity({
      userId: params.owner.uid,
      fileId: params.itemId,
      itemName: params.itemName,
      action: 'share',
      detail: `Shared with ${normalizedEmail} as ${params.permission}`,
    });
    await pushNotification({
      userId: params.owner.uid,
      title: 'Item shared',
      message: `You shared "${params.itemName}" with ${normalizedEmail} (${params.permission}).`,
    });
    return { share: { id: shareId, ...shareData }, link: { token, ...linkData } };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `fileShares/${shareId}`);
  }
}

export async function updateSharePermission(
  share: FileShare,
  permission: SharePermission,
  accessMode: ShareAccessMode
): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'fileShares', share.id), { permission, accessMode, updatedAt: now });
    await updateDoc(doc(db, 'shareLinks', share.shareToken), {
      permission,
      accessMode,
      updatedAt: now,
    }).catch(() => {});
    if (share.itemType === 'file' && share.storagePath) {
      await syncShareGrant({
        storagePath: share.storagePath,
        token: share.shareToken,
        email: share.sharedWithEmail,
        permission,
        accessMode,
        revoked: false,
      });
    }
    await logActivity({
      userId: share.ownerId,
      fileId: share.itemId,
      itemName: share.itemName,
      action: 'permission_change',
      detail: `Changed ${share.sharedWithEmail} to ${permission} (${accessMode})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `fileShares/${share.id}`);
  }
}

export async function revokeShare(share: FileShare, remainingCountForItem: number): Promise<void> {
  const now = new Date().toISOString();
  try {
    await deleteDoc(doc(db, 'fileShares', share.id));
    await updateDoc(doc(db, 'shareLinks', share.shareToken), {
      isRevoked: true,
      updatedAt: now,
    }).catch(() => {});
    if (share.itemType === 'file' && share.storagePath) {
      await syncShareGrant({
        storagePath: share.storagePath,
        token: share.shareToken,
        email: share.sharedWithEmail,
        permission: share.permission,
        accessMode: share.accessMode,
        revoked: true,
      }).catch(() => {});
      if (remainingCountForItem <= 0) {
        await updateDoc(doc(db, 'files', share.itemId), { isShared: false, updatedAt: now });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `fileShares/${share.id}`);
  }
}

export async function fetchShareLinkByToken(token: string): Promise<ShareLinkDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'shareLinks', token));
    if (!snap.exists()) return null;
    return { token: snap.id, ...(snap.data() as Omit<ShareLinkDoc, 'token'>) };
  } catch {
    return null;
  }
}

export async function hasUserSeeded(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'seedState', uid));
    return snap.exists() && Boolean(snap.data()?.seeded);
  } catch {
    return false;
  }
}

export async function seedSampleWorkspace(profile: Profile): Promise<{
  folders: FolderItem[];
  files: FileItem[];
}> {
  const already = await hasUserSeeded(profile.uid);
  if (already) {
    return { folders: [], files: [] };
  }
  const now = new Date().toISOString();
  const sampleFiles = await seedSampleFilesOnServer();

  const docsFolderId = generateId();
  const designFolderId = generateId();
  const financeFolderId = generateId();

  const folders: FolderItem[] = [
    {
      id: docsFolderId,
      ownerId: profile.uid,
      ownerName: profile.fullName,
      parentFolderId: '',
      name: 'Product & Engineering',
      color: '#1A73E8',
      isStarred: true,
      isTrashed: false,
      isSpam: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: designFolderId,
      ownerId: profile.uid,
      ownerName: profile.fullName,
      parentFolderId: '',
      name: 'Design Assets',
      color: '#007B83',
      isStarred: false,
      isTrashed: false,
      isSpam: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: financeFolderId,
      ownerId: profile.uid,
      ownerName: profile.fullName,
      parentFolderId: '',
      name: 'Finance & Reports',
      color: '#1E8E3E',
      isStarred: false,
      isTrashed: false,
      isSpam: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const folderLookup: Record<string, string> = {
    root: '',
    docs: docsFolderId,
    design: designFolderId,
    finance: financeFolderId,
  };

  const files: FileItem[] = sampleFiles.map((sf) => ({
    id: generateId(),
    ownerId: profile.uid,
    ownerName: profile.fullName,
    folderId: folderLookup[sf.folderKey] ?? '',
    name: sf.name,
    fileType: sf.fileType,
    mimeType: sf.mimeType,
    fileSize: sf.fileSize,
    storagePath: sf.storagePath,
    description: sf.description,
    isStarred: sf.isStarred,
    isTrashed: false,
    isSpam: false,
    isShared: false,
    lastAccessedAt: now,
    createdAt: now,
    updatedAt: now,
  }));

  try {
    const batch = writeBatch(db);
    folders.forEach((f) => {
      const { id, ...rest } = f;
      batch.set(doc(db, 'folders', id), rest);
    });
    files.forEach((f) => {
      const { id, ...rest } = f;
      batch.set(doc(db, 'files', id), rest);
    });
    batch.set(doc(db, 'seedState', profile.uid), {
      userId: profile.uid,
      seeded: true,
      createdAt: now,
    });
    await batch.commit();

    await pushNotification({
      userId: profile.uid,
      title: 'Workspace ready',
      message: `Loaded ${folders.length} folders and ${files.length} sample files ready to preview, download, and share.`,
    });
    return { folders, files };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedState');
  }
}
