export type DriveSection =
  | 'drive'
  | 'shared'
  | 'recent'
  | 'starred'
  | 'spam'
  | 'trash'
  | 'storage'
  | 'settings';

export type SharePermission = 'viewer' | 'commenter' | 'editor';
export type ShareAccessMode = 'restricted' | 'anyone';
export type ThemeMode = 'light' | 'dark' | 'system';
export type ViewMode = 'grid' | 'list';
export type SortField = 'name' | 'ownerName' | 'updatedAt' | 'fileSize';
export type SortDirection = 'asc' | 'desc';

export type FileCategory =
  | 'all'
  | 'folder'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'pdf'
  | 'image'
  | 'video'
  | 'audio'
  | 'archive'
  | 'code';

export type ActivityAction =
  | 'upload'
  | 'create_folder'
  | 'download'
  | 'rename'
  | 'move'
  | 'copy'
  | 'share'
  | 'permission_change'
  | 'star'
  | 'unstar'
  | 'trash'
  | 'restore'
  | 'delete_permanent'
  | 'spam'
  | 'preview';

export interface Profile {
  uid: string;
  fullName: string;
  email: string;
  avatarUrl: string;
  storageQuotaBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface FolderItem {
  id: string;
  ownerId: string;
  ownerName: string;
  parentFolderId: string;
  name: string;
  color: string;
  isStarred: boolean;
  isTrashed: boolean;
  isSpam: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FileItem {
  id: string;
  ownerId: string;
  ownerName: string;
  folderId: string;
  name: string;
  fileType: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  description: string;
  isStarred: boolean;
  isTrashed: boolean;
  isSpam: boolean;
  isShared: boolean;
  deletedAt?: string;
  lastAccessedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface FileShare {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  itemType: 'file' | 'folder';
  itemId: string;
  itemName: string;
  itemFileType: string;
  itemMimeType: string;
  itemFileSize: number;
  storagePath: string;
  sharedWithEmail: string;
  sharedWithUserId: string;
  permission: SharePermission;
  shareToken: string;
  accessMode: ShareAccessMode;
  createdAt: string;
  updatedAt: string;
}

export interface ShareLinkDoc {
  token: string;
  ownerId: string;
  ownerName: string;
  itemType: 'file' | 'folder';
  itemId: string;
  itemName: string;
  fileType: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  permission: SharePermission;
  accessMode: ShareAccessMode;
  isRevoked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityItem {
  id: string;
  userId: string;
  fileId: string;
  itemName: string;
  action: ActivityAction;
  detail: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface UserSettings {
  userId: string;
  theme: ThemeMode;
  defaultView: ViewMode;
  compactDensity: boolean;
  emailNotifications: boolean;
  updatedAt: string;
}

export interface UploadQueueItem {
  id: string;
  file: File;
  folderId: string;
  displayName: string;
  progress: number;
  status: 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';
  error?: string;
  abort?: () => void;
}

export type SelectedItemRef =
  | { type: 'file'; id: string }
  | { type: 'folder'; id: string };

export interface SearchFilters {
  type: FileCategory;
  owner: string;
  modifiedAfter: 'any' | 'today' | '7d' | '30d' | 'year';
  starredOnly: boolean;
  sharedOnly: boolean;
}
