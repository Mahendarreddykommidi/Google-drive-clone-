import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FolderInput,
  FolderOpen,
  Info,
  MoreVertical,
  Pencil,
  RotateCcw,
  Share2,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { FileTypeIcon } from '../ui/FileTypeIcon';
import { signFileUrl } from '../../lib/api';
import { cn, formatBytes, formatRelativeDate } from '../../lib/utils';
import { useDriveStore } from '../../stores/useDriveStore';
import type {
  DriveSection,
  FileCategory,
  FileItem,
  FolderItem,
  SelectedItemRef,
  SortField,
} from '../../types/drive';

interface DriveBrowserProps {
  section: DriveSection;
  title: string;
  breadcrumbs: FolderItem[];
  folders: FolderItem[];
  files: FileItem[];
  loading: boolean;
  canSeedSamples: boolean;
  seeding: boolean;
  onSeedSamples: () => void;
  onTriggerUpload: () => void;
  onDropFiles: (fileList: FileList) => void;
  onOpenFolder: (id: string) => void;
  onDownloadFile: (file: FileItem) => void;
  onToggleStarFile: (file: FileItem) => void;
  onToggleStarFolder: (folder: FolderItem) => void;
  onCopyFile: (file: FileItem) => void;
  onTrashItems: (items: SelectedItemRef[]) => void;
  onRestoreItems: (items: SelectedItemRef[]) => void;
  onDeleteForeverItems: (items: SelectedItemRef[]) => void;
  onToggleSpamItems: (items: SelectedItemRef[], isSpam: boolean) => void;
  onEmptyTrash: () => void;
}

const FILTER_OPTIONS: { value: FileCategory; label: string }[] = [
  { value: 'all', label: 'All types' },
  { value: 'pdf', label: 'PDFs' },
  { value: 'document', label: 'Documents' },
  { value: 'spreadsheet', label: 'Spreadsheets' },
  { value: 'presentation', label: 'Presentations' },
  { value: 'image', label: 'Images' },
  { value: 'video', label: 'Videos' },
  { value: 'audio', label: 'Audio' },
  { value: 'archive', label: 'Archives' },
  { value: 'code', label: 'JSON' },
];

function ImageThumb({ file }: { file: FileItem }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ext = file.fileType.toLowerCase();
    if (!['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return;
    let active = true;
    signFileUrl({ storagePath: file.storagePath, download: false })
      .then((res) => {
        if (active) setSrc(res.url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [file.storagePath, file.fileType]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={file.name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    );
  }
  return <FileTypeIcon fileType={file.fileType} size="lg" />;
}

export function DriveBrowser({
  section,
  title,
  breadcrumbs,
  folders,
  files,
  loading,
  canSeedSamples,
  seeding,
  onSeedSamples,
  onTriggerUpload,
  onDropFiles,
  onOpenFolder,
  onDownloadFile,
  onToggleStarFile,
  onToggleStarFolder,
  onCopyFile,
  onTrashItems,
  onRestoreItems,
  onDeleteForeverItems,
  onToggleSpamItems,
  onEmptyTrash,
}: DriveBrowserProps) {
  const {
    viewMode,
    compactDensity,
    sortField,
    sortDirection,
    setSort,
    filters,
    setFilters,
    resetFilters,
    selected,
    toggleSelect,
    setSelected,
    clearSelection,
    openPreview,
    setShareTarget,
    setRenameTarget,
    setMoveTargets,
    detailsOpen,
    setDetailsOpen,
  } = useDriveStore();

  const [dragActive, setDragActive] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    target: SelectedItemRef;
  } | null>(null);

  useEffect(() => {
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  const isSelected = (type: 'file' | 'folder', id: string) =>
    selected.some((x) => x.type === type && x.id === id);

  const openMenu = (e: React.MouseEvent, target: SelectedItemRef) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 224);
    const y = Math.min(e.clientY, window.innerHeight - 320);
    setContextMenu({ x, y, target });
    if (!isSelected(target.type, target.id)) {
      setSelected([target]);
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortDirection === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5" />
    );
  };

  const isTrash = section === 'trash';
  const isSpam = section === 'spam';
  const totalCount = folders.length + files.length;

  const menuFile =
    contextMenu?.target.type === 'file'
      ? files.find((f) => f.id === contextMenu.target.id) || null
      : null;
  const menuFolder =
    contextMenu?.target.type === 'folder'
      ? folders.find((f) => f.id === contextMenu.target.id) || null
      : null;

  return (
    <div
      className="relative flex flex-1 flex-col overflow-hidden"
      onDragOver={(e) => {
        if (isTrash || isSpam) return;
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setDragActive(false);
        }
      }}
      onDrop={(e) => {
        if (isTrash || isSpam) return;
        e.preventDefault();
        setDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Drag-and-drop overlay */}
      {dragActive && (
        <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#0B57D0] bg-[#E8F0FE]/90 text-center dark:border-[#A8C7FA] dark:bg-[#004A77]/80">
          <Upload className="h-10 w-10 text-[#0B57D0] dark:text-[#A8C7FA]" />
          <p className="mt-3 font-display text-lg font-semibold text-[#001D35] dark:text-white">
            Drop files to upload
          </p>
          <p className="mt-1 text-xs text-[#444746] dark:text-white/80">
            Up to 50 MB per file · multiple files supported
          </p>
        </div>
      )}

      {/* Top toolbar: Breadcrumbs / Title / Details toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3 pb-2 sm:px-6">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onOpenFolder('')}
            className="truncate font-display text-xl font-normal text-[#1F1F1F] transition-colors hover:text-[#0B57D0] sm:text-2xl dark:text-[#E3E3E3] dark:hover:text-[#A8C7FA]"
          >
            {title}
          </button>
          {section === 'drive' &&
            breadcrumbs.map((crumb) => (
              <div key={crumb.id} className="flex min-w-0 items-center gap-1">
                <ChevronRight className="h-5 w-5 shrink-0 text-[#5F6368]" />
                <button
                  type="button"
                  onClick={() => onOpenFolder(crumb.id)}
                  className="max-w-[180px] truncate font-display text-xl font-normal text-[#1F1F1F] hover:text-[#0B57D0] sm:text-2xl dark:text-[#E3E3E3] dark:hover:text-[#A8C7FA]"
                >
                  {crumb.name}
                </button>
              </div>
            ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {isTrash && totalCount > 0 && (
            <button
              type="button"
              onClick={onEmptyTrash}
              className="rounded-full border border-[#D93025]/40 px-4 py-1.5 text-xs font-medium text-[#D93025] transition-colors hover:bg-red-50 dark:border-red-500/40 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              Empty trash
            </button>
          )}
          <button
            type="button"
            onClick={() => setDetailsOpen(!detailsOpen)}
            aria-label="Toggle details panel"
            title="View details"
            className={cn(
              'inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors',
              detailsOpen
                ? 'bg-[#C2E7FF] text-[#001D35] dark:bg-[#004A77] dark:text-[#E3E3E3]'
                : 'text-[#444746] hover:bg-[#E8EAED] dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]'
            )}
          >
            <Info className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Trash notice banner */}
      {isTrash && (
        <div className="mx-4 mb-2 rounded-xl bg-[#F0F4F9] px-4 py-2.5 text-xs text-[#444746] sm:mx-6 dark:bg-[#282A2C] dark:text-[#C4C7C5]">
          Items in trash can be restored or permanently deleted. Permanent deletion also removes stored file binaries.
        </div>
      )}

      {/* Bulk Selection Bar OR Filter Row */}
      {selected.length > 0 ? (
        <div className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-full bg-[#E8F0FE] px-4 py-1.5 sm:mx-6 dark:bg-[#004A77]/50">
          <div className="flex items-center gap-2 text-xs font-medium text-[#001D35] dark:text-[#E3E3E3]">
            <button
              type="button"
              onClick={clearSelection}
              aria-label="Clear selection"
              className="rounded-full p-1 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
            <span className="tabular-nums">{selected.length} selected</span>
          </div>
          <div className="flex items-center gap-1">
            {isTrash ? (
              <>
                <button
                  type="button"
                  onClick={() => onRestoreItems(selected)}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#0B57D0] hover:bg-white/60 dark:text-[#A8C7FA] dark:hover:bg-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteForeverItems(selected)}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#D93025] hover:bg-red-100/60 dark:text-red-400 dark:hover:bg-red-950/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete forever
                </button>
              </>
            ) : (
              <>
                {selected.length === 1 && (
                  <button
                    type="button"
                    onClick={() => setShareTarget(selected[0])}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#1F1F1F] hover:bg-white/60 dark:text-[#E3E3E3] dark:hover:bg-white/10"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMoveTargets(selected)}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#1F1F1F] hover:bg-white/60 dark:text-[#E3E3E3] dark:hover:bg-white/10"
                >
                  <FolderInput className="h-3.5 w-3.5" />
                  Move
                </button>
                <button
                  type="button"
                  onClick={() => onTrashItems(selected)}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#D93025] hover:bg-red-100/60 dark:text-red-400 dark:hover:bg-red-950/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Trash
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:px-6">
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {FILTER_OPTIONS.slice(0, 6).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFilters({ type: opt.value })}
                className={cn(
                  'shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                  filters.type === opt.value
                    ? 'border-[#0B57D0] bg-[#C2E7FF] text-[#001D35] dark:border-[#A8C7FA] dark:bg-[#004A77] dark:text-[#E3E3E3]'
                    : 'border-[#DADCE0] bg-white text-[#444746] hover:bg-[#F0F4F9] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]'
                )}
              >
                {opt.label}
              </button>
            ))}
            {(filters.type !== 'all' || filters.owner !== 'any' || filters.modifiedAfter !== 'any' || filters.starredOnly || filters.sharedOnly) && (
              <button
                type="button"
                onClick={resetFilters}
                className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#0B57D0] hover:bg-[#E8F0FE] whitespace-nowrap dark:text-[#A8C7FA] dark:hover:bg-[#004A77]/30"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* Content area */}
      <div className="flex-1 overflow-y-auto px-4 pb-10 sm:px-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-44 rounded-2xl border border-[#E0E3E7] p-4 dark:border-[#3C4043]"
              >
                <div className="skeleton-shimmer h-28 w-full rounded-xl" />
                <div className="skeleton-shimmer mt-3 h-4 w-2/3 rounded" />
              </div>
            ))}
          </div>
        ) : totalCount === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E9EEF6] text-[#5F6368] dark:bg-[#282A2C] dark:text-[#A8ACB3]">
              <FolderOpen className="h-8 w-8" />
            </div>
            <h3 className="font-display text-lg font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
              {isTrash
                ? 'Trash is empty'
                : isSpam
                  ? 'No spam items'
                  : section === 'starred'
                    ? 'No starred items yet'
                    : section === 'recent'
                      ? 'No recent files yet'
                      : 'This folder is empty'}
            </h3>
            <p className="mt-1.5 max-w-md text-sm text-[#5F6368] dark:text-[#A8ACB3]">
              {isTrash
                ? 'Deleted files and folders will appear here for recovery.'
                : section === 'drive'
                  ? 'Drag and drop files here, upload from your device, or load sample files to explore previews, sharing, and storage charts.'
                  : 'Items matching this view will appear here automatically.'}
            </p>
            {section === 'drive' && !isTrash && !isSpam && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onTriggerUpload}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0B57D0] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0842A0]"
                >
                  <Upload className="h-4 w-4" />
                  Upload files
                </button>
                {canSeedSamples && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={onSeedSamples}
                    className="inline-flex items-center gap-2 rounded-full border border-[#DADCE0] bg-white px-5 py-2.5 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] disabled:opacity-60 dark:border-[#4A4D51] dark:bg-[#282A2C] dark:text-[#E3E3E3] dark:hover:bg-[#323437]"
                  >
                    <Sparkles className="h-4 w-4 text-[#0B57D0] dark:text-[#A8C7FA]" />
                    {seeding ? 'Loading samples…' : 'Load sample workspace'}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="space-y-6">
            {folders.length > 0 && (
              <div>
                <h2 className="mb-3 text-xs font-medium text-[#444746] dark:text-[#C4C7C5]">
                  Folders
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {folders.map((folder) => {
                    const active = isSelected('folder', folder.id);
                    return (
                      <div
                        key={folder.id}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => toggleSelect({ type: 'folder', id: folder.id }, e.metaKey || e.ctrlKey || e.shiftKey)}
                        onDoubleClick={() => {
                          if (!isTrash) onOpenFolder(folder.id);
                        }}
                        onContextMenu={(e) => openMenu(e, { type: 'folder', id: folder.id })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !isTrash) onOpenFolder(folder.id);
                        }}
                        className={cn(
                          'group flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition-colors select-none',
                          active
                            ? 'border-[#0B57D0] bg-[#C2E7FF]/70 dark:border-[#A8C7FA] dark:bg-[#004A77]/60'
                            : 'border-[#E0E3E7] bg-[#F0F4F9]/70 hover:bg-[#E2E7EE] dark:border-[#3C4043] dark:bg-[#282A2C] dark:hover:bg-[#323437]'
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <FileTypeIcon fileType="folder" size="sm" color={folder.color} />
                          <span className="truncate text-sm font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                            {folder.name}
                          </span>
                          {folder.isStarred && (
                            <Star className="h-3.5 w-3.5 shrink-0 fill-[#F9AB00] text-[#F9AB00]" />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => openMenu(e, { type: 'folder', id: folder.id })}
                          aria-label={`Actions for ${folder.name}`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-black/10 dark:text-[#C4C7C5] dark:hover:bg-white/10"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {files.length > 0 && (
              <div>
                <h2 className="mb-3 text-xs font-medium text-[#444746] dark:text-[#C4C7C5]">
                  Files
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {files.map((file) => {
                    const active = isSelected('file', file.id);
                    return (
                      <div
                        key={file.id}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => toggleSelect({ type: 'file', id: file.id }, e.metaKey || e.ctrlKey || e.shiftKey)}
                        onDoubleClick={() => {
                          if (!isTrash) openPreview(file.id);
                        }}
                        onContextMenu={(e) => openMenu(e, { type: 'file', id: file.id })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !isTrash) openPreview(file.id);
                        }}
                        className={cn(
                          'group flex flex-col overflow-hidden rounded-2xl border p-2.5 transition-all select-none',
                          active
                            ? 'border-[#0B57D0] bg-[#C2E7FF]/60 dark:border-[#A8C7FA] dark:bg-[#004A77]/50'
                            : 'border-[#E0E3E7] bg-[#F0F4F9]/60 hover:bg-[#E7ECF2] dark:border-[#3C4043] dark:bg-[#282A2C] dark:hover:bg-[#323437]'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 px-1 pb-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <FileTypeIcon fileType={file.fileType} size="sm" />
                            <span className="truncate text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                              {file.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => openMenu(e, { type: 'file', id: file.id })}
                            aria-label={`Actions for ${file.name}`}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-black/10 dark:text-[#C4C7C5] dark:hover:bg-white/10"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl bg-white dark:bg-[#1E1F20]">
                          <ImageThumb file={file} />
                        </div>

                        <div className="mt-2 flex items-center justify-between px-1 text-[11px] text-[#5F6368] tabular-nums dark:text-[#A8ACB3]">
                          <span className="truncate">
                            {formatBytes(file.fileSize)} · {formatRelativeDate(file.updatedAt)}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {file.isShared && <Users className="h-3.5 w-3.5 text-[#0B57D0] dark:text-[#A8C7FA]" />}
                            {file.isStarred && <Star className="h-3.5 w-3.5 fill-[#F9AB00] text-[#F9AB00]" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* List / Table View */
          <div className="overflow-x-auto rounded-2xl border border-[#E0E3E7] bg-white dark:border-[#3C4043] dark:bg-[#1E1F20]">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E0E3E7] text-xs font-medium text-[#444746] dark:border-[#3C4043] dark:text-[#C4C7C5]">
                  <th className="w-10 px-3 py-2.5">
                    <button
                      type="button"
                      aria-label="Select all"
                      onClick={() => {
                        if (selected.length === totalCount) clearSelection();
                        else
                          setSelected([
                            ...folders.map((f) => ({ type: 'folder' as const, id: f.id })),
                            ...files.map((f) => ({ type: 'file' as const, id: f.id })),
                          ]);
                      }}
                      className={cn(
                        'flex h-4 w-4 items-center justify-center rounded border',
                        selected.length === totalCount && totalCount > 0
                          ? 'border-[#0B57D0] bg-[#0B57D0] text-white'
                          : 'border-[#747775]'
                      )}
                    >
                      {selected.length === totalCount && totalCount > 0 && <Check className="h-3 w-3" />}
                    </button>
                  </th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setSort('name')}
                      className="inline-flex items-center gap-1 hover:text-[#1F1F1F] dark:hover:text-white"
                    >
                      Name {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setSort('ownerName')}
                      className="inline-flex items-center gap-1 hover:text-[#1F1F1F] dark:hover:text-white"
                    >
                      Owner {renderSortIcon('ownerName')}
                    </button>
                  </th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setSort('updatedAt')}
                      className="inline-flex items-center gap-1 hover:text-[#1F1F1F] dark:hover:text-white"
                    >
                      {isTrash ? 'Date trashed' : 'Last modified'} {renderSortIcon('updatedAt')}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setSort('fileSize')}
                      className="inline-flex items-center gap-1 hover:text-[#1F1F1F] dark:hover:text-white"
                    >
                      File size {renderSortIcon('fileSize')}
                    </button>
                  </th>
                  <th className="w-12 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F4F9] text-sm dark:divide-[#282A2C]">
                {folders.map((folder) => {
                  const active = isSelected('folder', folder.id);
                  return (
                    <tr
                      key={`folder-${folder.id}`}
                      onClick={(e) => toggleSelect({ type: 'folder', id: folder.id }, e.metaKey || e.ctrlKey || e.shiftKey)}
                      onDoubleClick={() => {
                        if (!isTrash) onOpenFolder(folder.id);
                      }}
                      onContextMenu={(e) => openMenu(e, { type: 'folder', id: folder.id })}
                      className={cn(
                        'transition-colors select-none',
                        active
                          ? 'bg-[#C2E7FF]/50 dark:bg-[#004A77]/40'
                          : 'hover:bg-[#F8FAFD] dark:hover:bg-[#282A2C]/60'
                      )}
                    >
                      <td className={cn('px-3', compactDensity ? 'py-1.5' : 'py-2.5')}>
                        <div
                          className={cn(
                            'flex h-4 w-4 items-center justify-center rounded border',
                            active ? 'border-[#0B57D0] bg-[#0B57D0] text-white' : 'border-[#747775]/60'
                          )}
                        >
                          {active && <Check className="h-3 w-3" />}
                        </div>
                      </td>
                      <td className={cn('px-3', compactDensity ? 'py-1.5' : 'py-2.5')}>
                        <div className="flex items-center gap-2.5">
                          <FileTypeIcon fileType="folder" size="sm" color={folder.color} />
                          <span className="truncate font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                            {folder.name}
                          </span>
                          {folder.isStarred && <Star className="h-3.5 w-3.5 fill-[#F9AB00] text-[#F9AB00]" />}
                        </div>
                      </td>
                      <td className="px-3 text-xs text-[#5F6368] dark:text-[#A8ACB3]">{folder.ownerName}</td>
                      <td className="px-3 text-xs text-[#5F6368] tabular-nums dark:text-[#A8ACB3]">
                        {formatRelativeDate(isTrash && folder.deletedAt ? folder.deletedAt : folder.updatedAt)}
                      </td>
                      <td className="px-3 text-right text-xs text-[#5F6368] dark:text-[#A8ACB3]">—</td>
                      <td className="px-2 text-right">
                        <button
                          type="button"
                          onClick={(e) => openMenu(e, { type: 'folder', id: folder.id })}
                          aria-label={`Actions for ${folder.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-black/10 dark:hover:bg-white/10"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {files.map((file) => {
                  const active = isSelected('file', file.id);
                  return (
                    <tr
                      key={`file-${file.id}`}
                      onClick={(e) => toggleSelect({ type: 'file', id: file.id }, e.metaKey || e.ctrlKey || e.shiftKey)}
                      onDoubleClick={() => {
                        if (!isTrash) openPreview(file.id);
                      }}
                      onContextMenu={(e) => openMenu(e, { type: 'file', id: file.id })}
                      className={cn(
                        'transition-colors select-none',
                        active
                          ? 'bg-[#C2E7FF]/50 dark:bg-[#004A77]/40'
                          : 'hover:bg-[#F8FAFD] dark:hover:bg-[#282A2C]/60'
                      )}
                    >
                      <td className={cn('px-3', compactDensity ? 'py-1.5' : 'py-2.5')}>
                        <div
                          className={cn(
                            'flex h-4 w-4 items-center justify-center rounded border',
                            active ? 'border-[#0B57D0] bg-[#0B57D0] text-white' : 'border-[#747775]/60'
                          )}
                        >
                          {active && <Check className="h-3 w-3" />}
                        </div>
                      </td>
                      <td className={cn('px-3', compactDensity ? 'py-1.5' : 'py-2.5')}>
                        <div className="flex items-center gap-2.5">
                          <FileTypeIcon fileType={file.fileType} size="sm" />
                          <span className="truncate font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                            {file.name}
                          </span>
                          {file.isShared && <Users className="h-3.5 w-3.5 text-[#0B57D0] dark:text-[#A8C7FA]" />}
                          {file.isStarred && <Star className="h-3.5 w-3.5 fill-[#F9AB00] text-[#F9AB00]" />}
                        </div>
                      </td>
                      <td className="px-3 text-xs text-[#5F6368] dark:text-[#A8ACB3]">{file.ownerName}</td>
                      <td className="px-3 text-xs text-[#5F6368] tabular-nums dark:text-[#A8ACB3]">
                        {formatRelativeDate(isTrash && file.deletedAt ? file.deletedAt : file.updatedAt)}
                      </td>
                      <td className="px-3 text-right text-xs text-[#5F6368] tabular-nums dark:text-[#A8ACB3]">
                        {formatBytes(file.fileSize)}
                      </td>
                      <td className="px-2 text-right">
                        <button
                          type="button"
                          onClick={(e) => openMenu(e, { type: 'file', id: file.id })}
                          aria-label={`Actions for ${file.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-black/10 dark:hover:bg-white/10"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Right-click / Three-dots context menu */}
      {contextMenu && (menuFile || menuFolder) && (
        <div
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-56 rounded-2xl border border-[#E0E3E7] bg-white py-1.5 shadow-2xl dark:border-[#3C4043] dark:bg-[#282A2C]"
        >
          {isTrash ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onRestoreItems([contextMenu.target]);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
              >
                <RotateCcw className="h-4 w-4 text-[#5F6368]" />
                Restore
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteForeverItems([contextMenu.target]);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#D93025] hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-4 w-4" />
                Delete forever
              </button>
            </>
          ) : (
            <>
              {menuFile && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      openPreview(menuFile.id);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
                  >
                    <Eye className="h-4 w-4 text-[#5F6368]" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDownloadFile(menuFile);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
                  >
                    <Download className="h-4 w-4 text-[#5F6368]" />
                    Download
                  </button>
                </>
              )}
              {menuFolder && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenFolder(menuFolder.id);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
                >
                  <FolderOpen className="h-4 w-4 text-[#5F6368]" />
                  Open folder
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setRenameTarget(contextMenu.target);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
              >
                <Pencil className="h-4 w-4 text-[#5F6368]" />
                Rename
              </button>

              {menuFile && (
                <button
                  type="button"
                  onClick={() => {
                    onCopyFile(menuFile);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
                >
                  <Copy className="h-4 w-4 text-[#5F6368]" />
                  Make a copy
                </button>
              )}

              <div className="my-1 h-px bg-[#E0E3E7] dark:bg-[#3C4043]" />

              <button
                type="button"
                onClick={() => {
                  setShareTarget(contextMenu.target);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
              >
                <Share2 className="h-4 w-4 text-[#5F6368]" />
                Share
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoveTargets([contextMenu.target]);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
              >
                <FolderInput className="h-4 w-4 text-[#5F6368]" />
                Move to…
              </button>
              <button
                type="button"
                onClick={() => {
                  if (menuFile) onToggleStarFile(menuFile);
                  if (menuFolder) onToggleStarFolder(menuFolder);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
              >
                <Star className="h-4 w-4 text-[#5F6368]" />
                {(menuFile?.isStarred || menuFolder?.isStarred) ? 'Remove from Starred' : 'Add to Starred'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelected([contextMenu.target]);
                  setDetailsOpen(true);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
              >
                <Info className="h-4 w-4 text-[#5F6368]" />
                File details
              </button>

              <div className="my-1 h-px bg-[#E0E3E7] dark:bg-[#3C4043]" />

              <button
                type="button"
                onClick={() => {
                  onToggleSpamItems([contextMenu.target], !isSpam);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
              >
                <ShieldAlert className="h-4 w-4 text-[#5F6368]" />
                {isSpam ? 'Not spam' : 'Report spam'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onTrashItems([contextMenu.target]);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#D93025] hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-4 w-4" />
                Move to trash
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
