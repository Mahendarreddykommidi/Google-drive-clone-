/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { auth } from './lib/firebase';
import {
  copyStoredBlob,
  createEditableDoc,
  signFileUrl,
  uploadFileWithProgress,
} from './lib/api';
import {
  createFileRecord,
  createFolderRecord,
  createOrUpdateShare,
  deleteFilePermanently,
  deleteFolderPermanently,
  ensureUserProfileAndSettings,
  fetchActivities,
  fetchNotifications,
  fetchOwnedFiles,
  fetchOwnedFolders,
  fetchSharedWithMe,
  fetchSharesByOwner,
  hasUserSeeded,
  logActivity,
  markAllNotificationsRead,
  markNotificationRead,
  pushNotification,
  revokeShare,
  seedSampleWorkspace,
  updateFileRecord,
  updateFolderRecord,
  updateSharePermission,
  updateUserProfile,
  updateUserSettings,
} from './lib/driveService';
import { generateId, getFileCategory, resolveDuplicateName } from './lib/utils';
import { validateUploadFile } from './schemas/drive';
import { useDriveStore } from './stores/useDriveStore';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { AuthPage } from './components/auth/AuthPage';
import { DriveHeader } from './components/layout/DriveHeader';
import { DriveSidebar } from './components/layout/DriveSidebar';
import { DriveBrowser } from './components/files/DriveBrowser';
import { FileDetailsPanel } from './components/files/FileDetailsPanel';
import { FilePreviewModal } from './components/files/FilePreviewModal';
import { UploadQueuePanel } from './components/files/UploadQueuePanel';
import {
  AdvancedSearchModal,
  HelpModal,
  MoveModal,
  NewDocModal,
  NewFolderModal,
  RenameModal,
} from './components/files/ActionModals';
import { ShareModal } from './components/sharing/ShareModal';
import { SharedWithMeView } from './components/sharing/SharedWithMeView';
import { PublicSharePage } from './components/sharing/PublicSharePage';
import { StorageDashboard } from './components/dashboard/StorageDashboard';
import { SettingsView } from './components/dashboard/SettingsView';
import type {
  ActivityItem,
  DriveSection,
  FileItem,
  FileShare,
  FolderItem,
  NotificationItem,
  Profile,
  SelectedItemRef,
  ShareAccessMode,
  SharePermission,
  ThemeMode,
  UploadQueueItem,
} from './types/drive';

const queryClient = new QueryClient();

function parseLocation(): {
  publicShareToken: string | null;
  section: DriveSection;
  folderId: string;
  authMode: 'login' | 'signup' | 'forgot';
} {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const shareMatch = path.match(/^\/shared\/([a-zA-Z0-9_-]{8,})$/);
  if (shareMatch) {
    return { publicShareToken: shareMatch[1], section: 'drive', folderId: '', authMode: 'login' };
  }
  const folderMatch = path.match(/^\/drive\/folder\/([a-zA-Z0-9_-]+)$/);
  if (folderMatch) {
    return { publicShareToken: null, section: 'drive', folderId: folderMatch[1], authMode: 'login' };
  }
  if (path === '/signup') return { publicShareToken: null, section: 'drive', folderId: '', authMode: 'signup' };
  if (path === '/forgot-password') return { publicShareToken: null, section: 'drive', folderId: '', authMode: 'forgot' };
  if (path === '/shared') return { publicShareToken: null, section: 'shared', folderId: '', authMode: 'login' };
  if (path === '/recent') return { publicShareToken: null, section: 'recent', folderId: '', authMode: 'login' };
  if (path === '/starred') return { publicShareToken: null, section: 'starred', folderId: '', authMode: 'login' };
  if (path === '/spam') return { publicShareToken: null, section: 'spam', folderId: '', authMode: 'login' };
  if (path === '/trash') return { publicShareToken: null, section: 'trash', folderId: '', authMode: 'login' };
  if (path === '/storage') return { publicShareToken: null, section: 'storage', folderId: '', authMode: 'login' };
  if (path === '/settings') return { publicShareToken: null, section: 'settings', folderId: '', authMode: 'login' };
  return { publicShareToken: null, section: 'drive', folderId: '', authMode: 'login' };
}

function pushRoute(section: DriveSection, folderId = '') {
  let target = '/drive';
  if (section === 'drive') {
    target = folderId ? `/drive/folder/${folderId}` : '/drive';
  } else {
    target = `/${section}`;
  }
  if (window.location.pathname !== target) {
    window.history.pushState({}, '', target);
  }
}

function CloudDriveApp() {
  const store = useDriveStore();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [publicShareToken, setPublicShareToken] = useState<string | null>(() => parseLocation().publicShareToken);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot'>(() => parseLocation().authMode);

  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [ownedShares, setOwnedShares] = useState<FileShare[]>([]);
  const [sharedWithMe, setSharedWithMe] = useState<FileShare[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [canSeedSamples, setCanSeedSamples] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [resolvedDark, setResolvedDark] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    action: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Apply light/dark/system theme cleanly to <html>
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = store.theme === 'dark' || (store.theme === 'system' && mq.matches);
      setResolvedDark(dark);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [store.theme]);

  // Sync browser back/forward navigation
  useEffect(() => {
    const initial = parseLocation();
    store.setSection(initial.section);
    store.setCurrentFolderId(initial.folderId);
    const onPop = () => {
      const next = parseLocation();
      setPublicShareToken(next.publicShareToken);
      setAuthMode(next.authMode);
      store.setSection(next.section);
      store.setCurrentFolderId(next.folderId);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setFolders([]);
        setFiles([]);
        setOwnedShares([]);
        setSharedWithMe([]);
        setActivities([]);
        setNotifications([]);
        return;
      }
      setDataLoading(true);
      try {
        const [{ profile: loadedProfile, settings }, flds, fls, myShares, incoming, acts, notifs, seeded] =
          await Promise.all([
            ensureUserProfileAndSettings(nextUser),
            fetchOwnedFolders(nextUser.uid),
            fetchOwnedFiles(nextUser.uid),
            fetchSharesByOwner(nextUser.uid),
            fetchSharedWithMe(nextUser.email || ''),
            fetchActivities(nextUser.uid),
            fetchNotifications(nextUser.uid),
            hasUserSeeded(nextUser.uid),
          ]);
        setProfile(loadedProfile);
        setFolders(flds);
        setFiles(fls);
        setOwnedShares(myShares);
        setSharedWithMe(incoming);
        setActivities(acts);
        setNotifications(notifs);
        setCanSeedSamples(!seeded);
        setEmailNotifications(settings.emailNotifications);
        store.setTheme(settings.theme);
        store.setViewMode(settings.defaultView);
        store.setCompactDensity(settings.compactDensity);
        if (window.location.pathname === '/login' || window.location.pathname === '/signup' || window.location.pathname === '/') {
          pushRoute('drive', '');
        }
      } catch (err) {
        toast.error('Failed to load workspace data.');
        console.error(err);
      } finally {
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  const refreshActivities = useCallback(async () => {
    if (!user) return;
    const [acts, notifs] = await Promise.all([
      fetchActivities(user.uid),
      fetchNotifications(user.uid),
    ]);
    setActivities(acts);
    setNotifications(notifs);
  }, [user]);

  const handleNavigateSection = (section: DriveSection) => {
    store.setSection(section);
    if (section === 'drive') {
      store.setCurrentFolderId('');
      pushRoute('drive', '');
    } else {
      pushRoute(section);
    }
  };

  const handleOpenFolder = (folderId: string) => {
    store.setSection('drive');
    store.setCurrentFolderId(folderId);
    pushRoute('drive', folderId);
  };

  const handleToggleTheme = () => {
    const next: ThemeMode = resolvedDark ? 'light' : 'dark';
    store.setTheme(next);
    if (user) {
      updateUserSettings(user.uid, { theme: next }).catch(() => {});
    }
  };

  // Upload runner with progress, cancel, duplicate resolution, and retry
  const runSingleUpload = useCallback(
    async (item: UploadQueueItem, currentExistingNames: string[]) => {
      if (!profile) return;
      store.updateUpload(item.id, { status: 'uploading', progress: 0, error: undefined });
      try {
        const res = await uploadFileWithProgress(
          item.file,
          (pct) => store.updateUpload(item.id, { progress: pct }),
          (abortFn) => store.updateUpload(item.id, { abort: abortFn })
        );
        const safeName = resolveDuplicateName(item.displayName, currentExistingNames);
        const created = await createFileRecord({
          ownerId: profile.uid,
          ownerName: profile.fullName,
          folderId: item.folderId,
          name: safeName,
          fileType: res.fileType,
          mimeType: res.mimeType,
          fileSize: res.fileSize,
          storagePath: res.storagePath,
        });
        setFiles((prev) => [created, ...prev]);
        store.updateUpload(item.id, { status: 'done', progress: 100 });
        if (emailNotifications) {
          const notif = await pushNotification({
            userId: profile.uid,
            title: 'Upload complete',
            message: `"${safeName}" is now available in your Drive.`,
          });
          setNotifications((prev) => [notif, ...prev]);
        }
        toast.success(`Uploaded "${safeName}"`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        store.updateUpload(item.id, {
          status: msg.toLowerCase().includes('cancel') ? 'cancelled' : 'error',
          error: msg,
        });
        if (!msg.toLowerCase().includes('cancel')) {
          toast.error(`Failed to upload "${item.displayName}": ${msg}`);
        }
      }
    },
    [profile, emailNotifications]
  );

  const handleUploadFiles = useCallback(
    (fileList: FileList | File[]) => {
      if (!profile) return;
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      const existingInFolder = files
        .filter((f) => !f.isTrashed && f.folderId === store.currentFolderId)
        .map((f) => f.name);
      const validQueue: UploadQueueItem[] = [];

      for (const file of incoming) {
        const validationError = validateUploadFile(file);
        if (validationError) {
          toast.error(validationError);
          continue;
        }
        const uniqueName = resolveDuplicateName(file.name, existingInFolder);
        existingInFolder.push(uniqueName);
        validQueue.push({
          id: generateId(),
          file,
          folderId: store.currentFolderId,
          displayName: uniqueName,
          progress: 0,
          status: 'queued',
        });
      }

      if (validQueue.length === 0) return;
      store.enqueueUploads(validQueue);

      validQueue.forEach((item) => {
        void runSingleUpload(item, []);
      });
    },
    [profile, files, store.currentFolderId, runSingleUpload]
  );

  const handleSeedSamples = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      const seeded = await seedSampleWorkspace(profile);
      setFolders((prev) => [...seeded.folders, ...prev]);
      setFiles((prev) => [...seeded.files, ...prev]);
      setCanSeedSamples(false);
      await refreshActivities();
      toast.success('Sample workspace loaded with real files ready to preview.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load samples.');
    } finally {
      setSeeding(false);
    }
  };

  const handleDownloadFile = async (file: FileItem, shareToken?: string | null) => {
    try {
      const signed = await signFileUrl({
        storagePath: file.storagePath,
        downloadName: file.name,
        download: true,
        shareToken: shareToken || undefined,
      });
      const a = document.createElement('a');
      a.href = signed.url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (user) {
        await logActivity({
          userId: user.uid,
          fileId: file.id,
          itemName: file.name,
          action: 'download',
          detail: 'Downloaded file',
        });
        await refreshActivities();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleCreateFolder = async (name: string, color: string) => {
    if (!profile) return;
    const uniqueName = resolveDuplicateName(
      name,
      folders.filter((f) => !f.isTrashed && f.parentFolderId === store.currentFolderId).map((f) => f.name)
    );
    const created = await createFolderRecord({
      ownerId: profile.uid,
      ownerName: profile.fullName,
      parentFolderId: store.currentFolderId,
      name: uniqueName,
      color,
    });
    setFolders((prev) => [created, ...prev]);
    toast.success(`Folder "${uniqueName}" created.`);
    void refreshActivities();
  };

  const handleCreateDoc = async (name: string, kind: 'doc' | 'sheet' | 'slide') => {
    if (!profile) return;
    const createdBlob = await createEditableDoc(name, kind);
    const createdFile = await createFileRecord({
      ownerId: profile.uid,
      ownerName: profile.fullName,
      folderId: store.currentFolderId,
      name: createdBlob.name,
      fileType: createdBlob.fileType,
      mimeType: createdBlob.mimeType,
      fileSize: createdBlob.fileSize,
      storagePath: createdBlob.storagePath,
      description: `Created with CloudDrive ${kind === 'sheet' ? 'Sheets' : kind === 'slide' ? 'Slides' : 'Docs'}.`,
    });
    setFiles((prev) => [createdFile, ...prev]);
    store.openPreview(createdFile.id);
    toast.success(`Created "${createdFile.name}"`);
    void refreshActivities();
  };

  const handleToggleStarFile = async (file: FileItem) => {
    const next = !file.isStarred;
    setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, isStarred: next } : f)));
    try {
      await updateFileRecord(file.id, { isStarred: next });
      toast.success(next ? 'Added to Starred' : 'Removed from Starred');
    } catch {
      setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, isStarred: !next } : f)));
      toast.error('Could not update star status.');
    }
  };

  const handleToggleStarFolder = async (folder: FolderItem) => {
    const next = !folder.isStarred;
    setFolders((prev) => prev.map((f) => (f.id === folder.id ? { ...f, isStarred: next } : f)));
    try {
      await updateFolderRecord(folder.id, { isStarred: next });
      toast.success(next ? 'Added to Starred' : 'Removed from Starred');
    } catch {
      setFolders((prev) => prev.map((f) => (f.id === folder.id ? { ...f, isStarred: !next } : f)));
      toast.error('Could not update star status.');
    }
  };

  const handleCopyFile = async (file: FileItem) => {
    if (!profile) return;
    const copyName = resolveDuplicateName(
      `Copy of ${file.name}`,
      files.filter((f) => f.folderId === file.folderId && !f.isTrashed).map((f) => f.name)
    );
    try {
      const copied = await copyStoredBlob(file.storagePath, copyName);
      const record = await createFileRecord({
        ownerId: profile.uid,
        ownerName: profile.fullName,
        folderId: file.folderId,
        name: copied.name,
        fileType: copied.fileType,
        mimeType: copied.mimeType,
        fileSize: copied.fileSize,
        storagePath: copied.storagePath,
        description: file.description,
      });
      setFiles((prev) => [record, ...prev]);
      toast.success(`Created "${copyName}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to copy file.');
    }
  };

  const handleTrashItems = async (items: SelectedItemRef[]) => {
    const deletedAt = new Date().toISOString();
    for (const item of items) {
      if (item.type === 'file') {
        await updateFileRecord(item.id, { isTrashed: true, deletedAt });
        setFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, isTrashed: true, deletedAt } : f)));
      } else {
        await updateFolderRecord(item.id, { isTrashed: true, deletedAt });
        setFolders((prev) => prev.map((f) => (f.id === item.id ? { ...f, isTrashed: true, deletedAt } : f)));
      }
    }
    store.clearSelection();
    toast.success(`Moved ${items.length} item${items.length > 1 ? 's' : ''} to Trash.`);
    void refreshActivities();
  };

  const handleRestoreItems = async (items: SelectedItemRef[]) => {
    for (const item of items) {
      if (item.type === 'file') {
        await updateFileRecord(item.id, { isTrashed: false, isSpam: false, deletedAt: '' });
        setFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, isTrashed: false, isSpam: false, deletedAt: '' } : f)));
      } else {
        await updateFolderRecord(item.id, { isTrashed: false, isSpam: false, deletedAt: '' });
        setFolders((prev) => prev.map((f) => (f.id === item.id ? { ...f, isTrashed: false, isSpam: false, deletedAt: '' } : f)));
      }
    }
    store.clearSelection();
    toast.success(`Restored ${items.length} item${items.length > 1 ? 's' : ''}.`);
  };

  const handleToggleSpamItems = async (items: SelectedItemRef[], isSpam: boolean) => {
    for (const item of items) {
      if (item.type === 'file') {
        await updateFileRecord(item.id, { isSpam });
        setFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, isSpam } : f)));
      } else {
        await updateFolderRecord(item.id, { isSpam });
        setFolders((prev) => prev.map((f) => (f.id === item.id ? { ...f, isSpam } : f)));
      }
    }
    store.clearSelection();
    toast.success(isSpam ? 'Moved to Spam.' : 'Marked as not spam.');
  };

  const promptDeleteForever = (items: SelectedItemRef[]) => {
    setConfirmState({
      open: true,
      title: `Delete ${items.length} item${items.length > 1 ? 's' : ''} forever?`,
      description:
        'This action cannot be undone. Selected files and their stored binaries will be permanently removed.',
      confirmLabel: 'Delete forever',
      destructive: true,
      action: async () => {
        for (const item of items) {
          if (item.type === 'file') {
            const target = files.find((f) => f.id === item.id);
            if (target) {
              await deleteFilePermanently(target);
              setFiles((prev) => prev.filter((f) => f.id !== target.id));
            }
          } else {
            const target = folders.find((f) => f.id === item.id);
            if (target) {
              await deleteFolderPermanently(target, folders, files);
              setFolders((prev) => prev.filter((f) => f.id !== target.id));
              setFiles((prev) => prev.filter((f) => f.folderId !== target.id));
            }
          }
        }
        store.clearSelection();
        toast.success('Permanently deleted.');
        void refreshActivities();
      },
    });
  };

  const promptEmptyTrash = () => {
    const trashedFiles = files.filter((f) => f.isTrashed);
    const trashedFolders = folders.filter((f) => f.isTrashed);
    setConfirmState({
      open: true,
      title: 'Empty trash permanently?',
      description: `All ${trashedFiles.length + trashedFolders.length} trashed item(s) and their stored binaries will be permanently deleted.`,
      confirmLabel: 'Empty trash',
      destructive: true,
      action: async () => {
        for (const f of trashedFiles) await deleteFilePermanently(f);
        for (const d of trashedFolders) await deleteFolderPermanently(d, folders, files);
        setFiles((prev) => prev.filter((f) => !f.isTrashed));
        setFolders((prev) => prev.filter((d) => !d.isTrashed));
        store.clearSelection();
        toast.success('Trash emptied.');
        void refreshActivities();
      },
    });
  };

  // Global keyboard shortcuts
  useEffect(() => {
    if (!user) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'v' || e.key === 'V') {
        store.setViewMode(store.viewMode === 'grid' ? 'list' : 'grid');
      } else if (e.key === 'd' || e.key === 'D') {
        store.setDetailsOpen(!store.detailsOpen);
      } else if (e.key === 'Delete' && store.selected.length > 0 && store.section !== 'trash') {
        void handleTrashItems(store.selected);
      } else if (e.key === 'Escape') {
        store.clearSelection();
        store.setNewFolderOpen(false);
        store.setNewDocKind(null);
        store.setRenameTarget(null);
        store.setMoveTargets(null);
        store.setShareTarget(null);
        store.setAdvancedSearchOpen(false);
        store.setHelpModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user, store.viewMode, store.detailsOpen, store.selected, store.section]);

  // Compute breadcrumbs
  const breadcrumbs = useMemo(() => {
    const chain: FolderItem[] = [];
    let cursor = store.currentFolderId;
    const safety = new Set<string>();
    while (cursor && !safety.has(cursor)) {
      safety.add(cursor);
      const match = folders.find((f) => f.id === cursor);
      if (!match) break;
      chain.unshift(match);
      cursor = match.parentFolderId;
    }
    return chain;
  }, [folders, store.currentFolderId]);

  // Compute filtered & sorted visible items
  const { visibleFolders, visibleFiles, totalUsedBytes } = useMemo(() => {
    const used = files.reduce((acc, f) => acc + f.fileSize, 0);
    const q = store.searchQuery.trim().toLowerCase();
    const hasSearch = q.length > 0 || store.filters.type !== 'all' || store.filters.modifiedAfter !== 'any' || store.filters.starredOnly || store.filters.sharedOnly;

    const matchModified = (iso: string) => {
      if (store.filters.modifiedAfter === 'any') return true;
      const ms = Date.now() - new Date(iso).getTime();
      if (store.filters.modifiedAfter === 'today') return ms <= 86400_000;
      if (store.filters.modifiedAfter === '7d') return ms <= 86400_000 * 7;
      if (store.filters.modifiedAfter === '30d') return ms <= 86400_000 * 30;
      return ms <= 86400_000 * 365;
    };

    let flds = folders.filter((f) => {
      if (store.section === 'trash') return f.isTrashed;
      if (f.isTrashed) return false;
      if (store.section === 'spam') return f.isSpam;
      if (f.isSpam) return false;
      if (store.section === 'starred') return f.isStarred;
      if (store.section === 'recent') return false;
      if (hasSearch) {
        if (store.filters.type !== 'all') return false;
        if (store.filters.starredOnly && !f.isStarred) return false;
        if (q && !f.name.toLowerCase().includes(q) && !f.ownerName.toLowerCase().includes(q)) return false;
        return matchModified(f.updatedAt);
      }
      return f.parentFolderId === store.currentFolderId;
    });

    let fls = files.filter((f) => {
      if (store.section === 'trash') return f.isTrashed;
      if (f.isTrashed) return false;
      if (store.section === 'spam') return f.isSpam;
      if (f.isSpam) return false;
      if (store.section === 'starred' && !f.isStarred) return false;
      if (store.filters.starredOnly && !f.isStarred) return false;
      if (store.filters.sharedOnly && !f.isShared) return false;
      if (store.filters.type !== 'all' && getFileCategory(f.fileType, f.mimeType) !== store.filters.type) return false;
      if (!matchModified(f.updatedAt)) return false;
      if (q) {
        const hit =
          f.name.toLowerCase().includes(q) ||
          f.fileType.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q) ||
          f.ownerName.toLowerCase().includes(q);
        if (!hit) return false;
      } else if (store.section === 'drive' && !hasSearch) {
        if (f.folderId !== store.currentFolderId) return false;
      }
      return true;
    });

    const dir = store.sortDirection === 'asc' ? 1 : -1;
    flds = [...flds].sort((a, b) => {
      if (store.sortField === 'updatedAt') return a.updatedAt.localeCompare(b.updatedAt) * dir;
      if (store.sortField === 'ownerName') return a.ownerName.localeCompare(b.ownerName) * dir;
      return a.name.localeCompare(b.name) * dir;
    });

    fls = [...fls].sort((a, b) => {
      if (store.section === 'recent' && !q) {
        return b.lastAccessedAt.localeCompare(a.lastAccessedAt);
      }
      if (store.sortField === 'fileSize') return (a.fileSize - b.fileSize) * dir;
      if (store.sortField === 'updatedAt') return a.updatedAt.localeCompare(b.updatedAt) * dir;
      if (store.sortField === 'ownerName') return a.ownerName.localeCompare(b.ownerName) * dir;
      return a.name.localeCompare(b.name) * dir;
    });

    return { visibleFolders: flds, visibleFiles: fls, totalUsedBytes: used };
  }, [folders, files, store.section, store.currentFolderId, store.searchQuery, store.filters, store.sortField, store.sortDirection]);

  // Public shared link page (/shared/:token) works whether signed in or not
  if (publicShareToken) {
    return (
      <PublicSharePage
        token={publicShareToken}
        onGoHome={() => {
          setPublicShareToken(null);
          pushRoute('drive', '');
        }}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFD] dark:bg-[#131314]">
        <Loader2 className="h-7 w-7 animate-spin text-[#0B57D0] dark:text-[#A8C7FA]" />
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <AuthPage
        initialMode={authMode}
        onModeChange={(mode) => {
          setAuthMode(mode);
          window.history.pushState({}, '', mode === 'signup' ? '/signup' : mode === 'forgot' ? '/forgot-password' : '/login');
        }}
      />
    );
  }

  const selectedRef = store.selected.length === 1 ? store.selected[0] : null;
  const selectedFile = selectedRef?.type === 'file' ? files.find((f) => f.id === selectedRef.id) || null : null;
  const selectedFolder = selectedRef?.type === 'folder' ? folders.find((f) => f.id === selectedRef.id) || null : null;
  const previewFile =
    store.previewFileId
      ? files.find((f) => f.id === store.previewFileId) ||
        (() => {
          const sharedMatch = sharedWithMe.find((s) => s.itemId === store.previewFileId);
          if (!sharedMatch) return null;
          return {
            id: sharedMatch.itemId,
            ownerId: sharedMatch.ownerId,
            ownerName: sharedMatch.ownerName,
            folderId: '',
            name: sharedMatch.itemName,
            fileType: sharedMatch.itemFileType,
            mimeType: sharedMatch.itemMimeType,
            fileSize: sharedMatch.itemFileSize,
            storagePath: sharedMatch.storagePath,
            description: '',
            isStarred: false,
            isTrashed: false,
            isSpam: false,
            isShared: true,
            lastAccessedAt: sharedMatch.updatedAt,
            createdAt: sharedMatch.createdAt,
            updatedAt: sharedMatch.updatedAt,
          } as FileItem;
        })()
      : null;

  const shareModalItem =
    store.shareTarget?.type === 'file'
      ? (() => {
          const f = files.find((x) => x.id === store.shareTarget?.id);
          return f ? ({ type: 'file', data: f } as const) : null;
        })()
      : store.shareTarget?.type === 'folder'
        ? (() => {
            const d = folders.find((x) => x.id === store.shareTarget?.id);
            return d ? ({ type: 'folder', data: d } as const) : null;
          })()
        : null;

  const renameInitialName =
    store.renameTarget?.type === 'file'
      ? files.find((f) => f.id === store.renameTarget?.id)?.name || ''
      : store.renameTarget?.type === 'folder'
        ? folders.find((f) => f.id === store.renameTarget?.id)?.name || ''
        : '';

  const sectionTitle =
    store.section === 'starred'
      ? 'Starred'
      : store.section === 'recent'
        ? 'Recent'
        : store.section === 'spam'
          ? 'Spam'
          : store.section === 'trash'
            ? 'Trash'
            : 'My Drive';

  const locationName = selectedFile?.folderId
    ? folders.find((f) => f.id === selectedFile.folderId)?.name || 'My Drive'
    : selectedFolder?.parentFolderId
      ? folders.find((f) => f.id === selectedFolder.parentFolderId)?.name || 'My Drive'
      : 'My Drive';

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F8FAFD] text-[#1F1F1F] dark:bg-[#131314] dark:text-[#E3E3E3]">
      {/* Hidden real file & folder upload inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) handleUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files) handleUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <DriveHeader
        profile={profile}
        files={files}
        folders={folders}
        notifications={notifications}
        resolvedDark={resolvedDark}
        onToggleTheme={handleToggleTheme}
        onOpenFolder={handleOpenFolder}
        onSignOut={async () => {
          await signOut(auth);
          toast.success('Signed out.');
        }}
        onMarkAllRead={async () => {
          await markAllNotificationsRead(notifications);
          setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        }}
        onMarkOneRead={async (id) => {
          await markNotificationRead(id);
          setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
        }}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <DriveSidebar
          usedBytes={totalUsedBytes}
          quotaBytes={profile.storageQuotaBytes}
          onTriggerFileUpload={() => fileInputRef.current?.click()}
          onTriggerFolderUpload={() => folderInputRef.current?.click()}
          onNavigateSection={handleNavigateSection}
        />

        <main className="mr-0 mb-0 flex min-w-0 flex-1 overflow-hidden rounded-tl-3xl border-t border-l border-[#E0E3E7]/80 bg-white sm:mr-3 sm:mb-3 sm:rounded-3xl sm:border dark:border-[#282A2C] dark:bg-[#1E1F20]">
          {store.section === 'shared' ? (
            <SharedWithMeView
              shares={sharedWithMe}
              loading={dataLoading}
              onOpenShare={(share) => {
                if (share.itemType === 'file') {
                  store.openPreview(share.itemId, share.shareToken);
                } else {
                  toast.info(`Shared folder "${share.itemName}" (${share.permission} access)`);
                }
              }}
              onDownloadShare={(share) => {
                const pseudo: FileItem = {
                  id: share.itemId,
                  ownerId: share.ownerId,
                  ownerName: share.ownerName,
                  folderId: '',
                  name: share.itemName,
                  fileType: share.itemFileType,
                  mimeType: share.itemMimeType,
                  fileSize: share.itemFileSize,
                  storagePath: share.storagePath,
                  description: '',
                  isStarred: false,
                  isTrashed: false,
                  isSpam: false,
                  isShared: true,
                  lastAccessedAt: share.updatedAt,
                  createdAt: share.createdAt,
                  updatedAt: share.updatedAt,
                };
                void handleDownloadFile(pseudo, share.shareToken);
              }}
              onSaveCopy={async (share) => {
                const copyName = resolveDuplicateName(
                  share.itemName,
                  files.filter((f) => !f.isTrashed && f.folderId === '').map((f) => f.name)
                );
                try {
                  const copied = await copyStoredBlob(share.storagePath, copyName, share.shareToken);
                  const created = await createFileRecord({
                    ownerId: profile.uid,
                    ownerName: profile.fullName,
                    folderId: '',
                    name: copied.name,
                    fileType: copied.fileType,
                    mimeType: copied.mimeType,
                    fileSize: copied.fileSize,
                    storagePath: copied.storagePath,
                    description: `Saved copy shared by ${share.ownerName}.`,
                  });
                  setFiles((prev) => [created, ...prev]);
                  toast.success(`Saved "${copyName}" to My Drive.`);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not save copy.');
                }
              }}
            />
          ) : store.section === 'storage' ? (
            <StorageDashboard
              files={files}
              quotaBytes={profile.storageQuotaBytes}
              onPreviewFile={(id) => store.openPreview(id)}
              onTrashFile={(id) => void handleTrashItems([{ type: 'file', id }])}
              onOpenTrash={() => handleNavigateSection('trash')}
            />
          ) : store.section === 'settings' ? (
            <SettingsView
              profile={profile}
              theme={store.theme}
              viewMode={store.viewMode}
              compactDensity={store.compactDensity}
              emailNotifications={emailNotifications}
              onUpdateProfile={async (fullName) => {
                await updateUserProfile(profile.uid, fullName);
                setProfile((p) => (p ? { ...p, fullName } : p));
              }}
              onChangeTheme={(theme) => {
                store.setTheme(theme);
                void updateUserSettings(profile.uid, { theme });
              }}
              onChangeView={(viewMode) => {
                store.setViewMode(viewMode);
                void updateUserSettings(profile.uid, { defaultView: viewMode });
              }}
              onChangeDensity={(compactDensity) => {
                store.setCompactDensity(compactDensity);
                void updateUserSettings(profile.uid, { compactDensity });
              }}
              onChangeNotifications={(enabled) => {
                setEmailNotifications(enabled);
                void updateUserSettings(profile.uid, { emailNotifications: enabled });
              }}
            />
          ) : (
            <DriveBrowser
              section={store.section}
              title={sectionTitle}
              breadcrumbs={breadcrumbs}
              folders={visibleFolders}
              files={visibleFiles}
              loading={dataLoading}
              canSeedSamples={canSeedSamples}
              seeding={seeding}
              onSeedSamples={() => void handleSeedSamples()}
              onTriggerUpload={() => fileInputRef.current?.click()}
              onDropFiles={handleUploadFiles}
              onOpenFolder={handleOpenFolder}
              onDownloadFile={(f) => void handleDownloadFile(f)}
              onToggleStarFile={(f) => void handleToggleStarFile(f)}
              onToggleStarFolder={(d) => void handleToggleStarFolder(d)}
              onCopyFile={(f) => void handleCopyFile(f)}
              onTrashItems={(items) => void handleTrashItems(items)}
              onRestoreItems={(items) => void handleRestoreItems(items)}
              onDeleteForeverItems={promptDeleteForever}
              onToggleSpamItems={(items, isSpam) => void handleToggleSpamItems(items, isSpam)}
              onEmptyTrash={promptEmptyTrash}
            />
          )}

          <FileDetailsPanel
            open={store.detailsOpen && ['drive', 'recent', 'starred', 'trash', 'spam'].includes(store.section)}
            file={selectedFile}
            folder={selectedFolder}
            locationName={locationName}
            shares={ownedShares}
            activities={activities}
            onClose={() => store.setDetailsOpen(false)}
            onUpdateDescription={async (fileId, description) => {
              await updateFileRecord(fileId, { description });
              setFiles((prev) => prev.map((f) => (f.id === fileId ? { ...f, description } : f)));
            }}
            onOpenShare={() => {
              if (selectedRef) store.setShareTarget(selectedRef);
            }}
          />
        </main>
      </div>

      {/* Upload Queue */}
      <UploadQueuePanel
        onRetry={(item) => void runSingleUpload(item, files.filter((f) => f.folderId === item.folderId && !f.isTrashed).map((f) => f.name))}
      />

      {/* Preview Modal */}
      <FilePreviewModal
        file={previewFile}
        shareToken={store.previewShareToken}
        canEdit={previewFile?.ownerId === profile.uid}
        onClose={store.closePreview}
        onToggleStar={previewFile?.ownerId === profile.uid ? (f) => void handleToggleStarFile(f) : undefined}
        onShare={previewFile?.ownerId === profile.uid ? (f) => store.setShareTarget({ type: 'file', id: f.id }) : undefined}
        onDownload={(f) => void handleDownloadFile(f, store.previewShareToken)}
        onFileSizeUpdated={async (fileId, newSize) => {
          setFiles((prev) => prev.map((f) => (f.id === fileId ? { ...f, fileSize: newSize, updatedAt: new Date().toISOString() } : f)));
          await updateFileRecord(fileId, { fileSize: newSize }).catch(() => {});
        }}
      />

      {/* Share Modal */}
      <ShareModal
        open={Boolean(shareModalItem)}
        item={shareModalItem}
        shares={ownedShares}
        onClose={() => store.setShareTarget(null)}
        onAddShare={async ({ email, permission, accessMode }: { email: string; permission: SharePermission; accessMode: ShareAccessMode }) => {
          if (!shareModalItem) return;
          const result = await createOrUpdateShare({
            owner: profile,
            itemType: shareModalItem.type,
            itemId: shareModalItem.data.id,
            itemName: shareModalItem.data.name,
            itemFileType: shareModalItem.type === 'file' ? shareModalItem.data.fileType : 'folder',
            itemMimeType: shareModalItem.type === 'file' ? shareModalItem.data.mimeType : 'folder',
            itemFileSize: shareModalItem.type === 'file' ? shareModalItem.data.fileSize : 0,
            storagePath: shareModalItem.type === 'file' ? shareModalItem.data.storagePath : '',
            sharedWithEmail: email,
            permission,
            accessMode,
          });
          setOwnedShares((prev) => [result.share, ...prev]);
          if (shareModalItem.type === 'file') {
            setFiles((prev) => prev.map((f) => (f.id === shareModalItem.data.id ? { ...f, isShared: true } : f)));
          }
          void refreshActivities();
        }}
        onUpdateShare={async (share, permission, accessMode) => {
          await updateSharePermission(share, permission, accessMode);
          setOwnedShares((prev) => prev.map((s) => (s.id === share.id ? { ...s, permission, accessMode } : s)));
          void refreshActivities();
        }}
        onRevokeShare={async (share) => {
          const remaining = ownedShares.filter((s) => s.itemId === share.itemId && s.id !== share.id).length;
          await revokeShare(share, remaining);
          setOwnedShares((prev) => prev.filter((s) => s.id !== share.id));
          if (share.itemType === 'file' && remaining === 0) {
            setFiles((prev) => prev.map((f) => (f.id === share.itemId ? { ...f, isShared: false } : f)));
          }
          toast.success('Access removed and link revoked.');
        }}
      />

      {/* Action Modals */}
      <NewFolderModal open={store.newFolderOpen} onClose={() => store.setNewFolderOpen(false)} onCreate={handleCreateFolder} />
      <NewDocModal kind={store.newDocKind} onClose={() => store.setNewDocKind(null)} onCreate={handleCreateDoc} />
      <RenameModal
        open={Boolean(store.renameTarget)}
        initialName={renameInitialName}
        onClose={() => store.setRenameTarget(null)}
        onRename={async (nextName) => {
          if (!store.renameTarget) return;
          if (store.renameTarget.type === 'file') {
            await updateFileRecord(store.renameTarget.id, { name: nextName });
            setFiles((prev) => prev.map((f) => (f.id === store.renameTarget?.id ? { ...f, name: nextName } : f)));
          } else {
            await updateFolderRecord(store.renameTarget.id, { name: nextName });
            setFolders((prev) => prev.map((f) => (f.id === store.renameTarget?.id ? { ...f, name: nextName } : f)));
          }
          toast.success(`Renamed to "${nextName}"`);
          void refreshActivities();
        }}
      />
      <MoveModal
        open={Boolean(store.moveTargets)}
        count={store.moveTargets?.length || 0}
        folders={folders}
        excludedFolderIds={(store.moveTargets || []).filter((x) => x.type === 'folder').map((x) => x.id)}
        onClose={() => store.setMoveTargets(null)}
        onMove={async (destFolderId) => {
          const targets = store.moveTargets || [];
          for (const item of targets) {
            if (item.type === 'file') {
              await updateFileRecord(item.id, { folderId: destFolderId });
              setFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, folderId: destFolderId } : f)));
            } else {
              await updateFolderRecord(item.id, { parentFolderId: destFolderId });
              setFolders((prev) => prev.map((f) => (f.id === item.id ? { ...f, parentFolderId: destFolderId } : f)));
            }
          }
          store.clearSelection();
          toast.success(`Moved ${targets.length} item${targets.length > 1 ? 's' : ''}.`);
        }}
      />
      <AdvancedSearchModal
        open={store.advancedSearchOpen}
        filters={store.filters}
        onClose={() => store.setAdvancedSearchOpen(false)}
        onApply={(patch) => store.setFilters(patch)}
        onReset={store.resetFilters}
      />
      <HelpModal open={store.helpModalOpen} onClose={() => store.setHelpModalOpen(false)} />

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        destructive={confirmState?.destructive}
        loading={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmBusy(true);
          try {
            await confirmState.action();
          } finally {
            setConfirmBusy(false);
            setConfirmState(null);
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <CloudDriveApp />
        <Toaster position="bottom-left" richColors closeButton />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
