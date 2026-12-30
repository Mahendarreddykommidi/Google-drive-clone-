import { useEffect, useState } from 'react';
import { Clock, Info, Share2, X } from 'lucide-react';
import { toast } from 'sonner';
import { FileTypeIcon } from '../ui/FileTypeIcon';
import { cn, formatBytes, formatFullDate, formatRelativeDate } from '../../lib/utils';
import type { ActivityItem, FileItem, FileShare, FolderItem } from '../../types/drive';

interface FileDetailsPanelProps {
  open: boolean;
  file: FileItem | null;
  folder: FolderItem | null;
  locationName: string;
  shares: FileShare[];
  activities: ActivityItem[];
  onClose: () => void;
  onUpdateDescription: (fileId: string, description: string) => Promise<void>;
  onOpenShare: () => void;
}

export function FileDetailsPanel({
  open,
  file,
  folder,
  locationName,
  shares,
  activities,
  onClose,
  onUpdateDescription,
  onOpenShare,
}: FileDetailsPanelProps) {
  const [tab, setTab] = useState<'details' | 'activity'>('details');
  const [desc, setDesc] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDesc(file?.description || '');
  }, [file?.id, file?.description]);

  if (!open) return null;

  const item = file || folder;
  const itemActivities = item
    ? activities.filter((a) => a.fileId === item.id).slice(0, 20)
    : activities.slice(0, 20);
  const itemShares = item
    ? shares.filter((s) => s.itemId === item.id)
    : [];

  const handleSaveDesc = async () => {
    if (!file || desc === file.description) return;
    setSaving(true);
    try {
      await onUpdateDescription(file.id, desc);
      toast.success('Description saved.');
    } catch {
      toast.error('Could not update description.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-[#E0E3E7] bg-white dark:border-[#3C4043] dark:bg-[#1E1F20]">
      <div className="flex items-center justify-between border-b border-[#E0E3E7] px-4 py-3.5 dark:border-[#3C4043]">
        <div className="flex min-w-0 items-center gap-2.5">
          {file ? (
            <FileTypeIcon fileType={file.fileType} size="sm" />
          ) : folder ? (
            <FileTypeIcon fileType="folder" size="sm" color={folder.color} />
          ) : (
            <Info className="h-5 w-5 text-[#5F6368]" />
          )}
          <h3 className="truncate font-display text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
            {item ? item.name : 'My Drive'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C]"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      <div className="flex border-b border-[#E0E3E7] px-2 dark:border-[#3C4043]">
        <button
          type="button"
          onClick={() => setTab('details')}
          className={cn(
            'flex-1 border-b-2 py-2.5 text-xs font-medium transition-colors',
            tab === 'details'
              ? 'border-[#0B57D0] text-[#0B57D0] dark:border-[#A8C7FA] dark:text-[#A8C7FA]'
              : 'border-transparent text-[#5F6368] hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:text-[#E3E3E3]'
          )}
        >
          Details
        </button>
        <button
          type="button"
          onClick={() => setTab('activity')}
          className={cn(
            'flex-1 border-b-2 py-2.5 text-xs font-medium transition-colors',
            tab === 'activity'
              ? 'border-[#0B57D0] text-[#0B57D0] dark:border-[#A8C7FA] dark:text-[#A8C7FA]'
              : 'border-transparent text-[#5F6368] hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:text-[#E3E3E3]'
          )}
        >
          Activity
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {tab === 'details' ? (
          item ? (
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                    Who has access
                  </span>
                  <button
                    type="button"
                    onClick={onOpenShare}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0B57D0] hover:underline dark:text-[#A8C7FA]"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Manage
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-[#5F6368] dark:text-[#A8ACB3]">
                  {itemShares.length > 0
                    ? `Shared with ${itemShares.length} collaborator${itemShares.length > 1 ? 's' : ''}`
                    : 'Private — only you have access.'}
                </p>
              </div>

              <div className="space-y-3 border-t border-[#E0E3E7] pt-4 text-xs dark:border-[#3C4043]">
                <h4 className="font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                  {file ? 'File details' : 'Folder details'}
                </h4>
                <div>
                  <div className="text-[#5F6368] dark:text-[#9AA0A6]">Type</div>
                  <div className="mt-0.5 text-[#1F1F1F] dark:text-[#E3E3E3]">
                    {file ? `${file.fileType.toUpperCase()} (${file.mimeType})` : 'CloudDrive Folder'}
                  </div>
                </div>
                {file && (
                  <div>
                    <div className="text-[#5F6368] dark:text-[#9AA0A6]">Size</div>
                    <div className="mt-0.5 text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                      {formatBytes(file.fileSize)}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-[#5F6368] dark:text-[#9AA0A6]">Location</div>
                  <div className="mt-0.5 text-[#1F1F1F] dark:text-[#E3E3E3]">{locationName}</div>
                </div>
                <div>
                  <div className="text-[#5F6368] dark:text-[#9AA0A6]">Owner</div>
                  <div className="mt-0.5 text-[#1F1F1F] dark:text-[#E3E3E3]">{item.ownerName}</div>
                </div>
                <div>
                  <div className="text-[#5F6368] dark:text-[#9AA0A6]">Modified</div>
                  <div className="mt-0.5 text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                    {formatFullDate(item.updatedAt)}
                  </div>
                </div>
                <div>
                  <div className="text-[#5F6368] dark:text-[#9AA0A6]">Created</div>
                  <div className="mt-0.5 text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                    {formatFullDate(item.createdAt)}
                  </div>
                </div>
              </div>

              {file && (
                <div className="border-t border-[#E0E3E7] pt-4 dark:border-[#3C4043]">
                  <label className="block text-xs font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                    Description
                  </label>
                  <textarea
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    onBlur={handleSaveDesc}
                    rows={3}
                    maxLength={1000}
                    placeholder="Add a description…"
                    className="mt-2 w-full rounded-xl border border-[#DADCE0] bg-transparent p-2.5 text-xs text-[#1F1F1F] outline-none focus:border-[#0B57D0] dark:border-[#4A4D51] dark:text-[#E3E3E3] dark:focus:border-[#A8C7FA]"
                  />
                  {saving && (
                    <span className="mt-1 block text-[11px] text-[#5F6368]">Saving…</span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
              Select a file or folder to inspect its details and permissions.
            </div>
          )
        ) : (
          <div className="space-y-4">
            {itemActivities.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                No activity recorded yet.
              </div>
            ) : (
              itemActivities.map((act) => (
                <div key={act.id} className="flex gap-3">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8F0FE] text-[#0B57D0] dark:bg-[#004A77]/40 dark:text-[#A8C7FA]">
                    <Clock className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                      {act.detail}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                      {act.itemName} · {formatRelativeDate(act.createdAt)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
