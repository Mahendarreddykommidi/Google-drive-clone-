import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, RotateCcw, X } from 'lucide-react';
import { useDriveStore } from '../../stores/useDriveStore';
import { FileTypeIcon } from '../ui/FileTypeIcon';
import type { UploadQueueItem } from '../../types/drive';

interface UploadQueuePanelProps {
  onRetry: (item: UploadQueueItem) => void;
}

export function UploadQueuePanel({ onRetry }: UploadQueuePanelProps) {
  const { uploadQueue, uploadPanelMinimized, setUploadPanelMinimized, clearFinishedUploads } =
    useDriveStore();

  if (uploadQueue.length === 0) return null;

  const activeCount = uploadQueue.filter(
    (u) => u.status === 'uploading' || u.status === 'queued'
  ).length;
  const doneCount = uploadQueue.filter((u) => u.status === 'done').length;

  const title =
    activeCount > 0
      ? `Uploading ${activeCount} item${activeCount > 1 ? 's' : ''}`
      : `${doneCount} upload${doneCount === 1 ? '' : 's'} complete`;

  return (
    <div className="fixed right-4 bottom-4 z-40 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#E0E3E7] bg-white shadow-2xl dark:border-[#3C4043] dark:bg-[#1E1F20]">
      <div className="flex items-center justify-between bg-[#1F1F1F] px-4 py-3 text-white dark:bg-[#282A2C]">
        <span className="font-display text-sm font-medium">{title}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setUploadPanelMinimized(!uploadPanelMinimized)}
            aria-label={uploadPanelMinimized ? 'Expand uploads' : 'Minimize uploads'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15"
          >
            {uploadPanelMinimized ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={clearFinishedUploads}
            aria-label="Close upload status"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!uploadPanelMinimized && (
        <div className="max-h-64 divide-y divide-[#F0F4F9] overflow-y-auto dark:divide-[#282A2C]">
          {uploadQueue.map((item) => {
            const ext = item.displayName.split('.').pop() || 'txt';
            return (
              <div key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                <FileTypeIcon fileType={ext} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                    {item.displayName}
                  </div>
                  {(item.status === 'uploading' || item.status === 'queued') && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#E0E3E7] dark:bg-[#3C4043]">
                        <div
                          className="h-full rounded-full bg-[#0B57D0] transition-all dark:bg-[#A8C7FA]"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                      <span className="text-[11px] text-[#5F6368] tabular-nums dark:text-[#9AA0A6]">
                        {item.progress}%
                      </span>
                    </div>
                  )}
                  {item.status === 'error' && (
                    <div className="mt-0.5 truncate text-[11px] text-[#D93025] dark:text-red-400">
                      {item.error || 'Upload failed'}
                    </div>
                  )}
                  {item.status === 'cancelled' && (
                    <div className="mt-0.5 text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                      Cancelled
                    </div>
                  )}
                </div>

                {item.status === 'uploading' && item.abort && (
                  <button
                    type="button"
                    onClick={item.abort}
                    title="Cancel upload"
                    aria-label="Cancel upload"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F0F4F9] dark:hover:bg-[#3C4043]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                {item.status === 'done' && (
                  <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#1E8E3E] dark:text-emerald-400" />
                )}
                {(item.status === 'error' || item.status === 'cancelled') && (
                  <button
                    type="button"
                    onClick={() => onRetry(item)}
                    title="Retry upload"
                    aria-label="Retry upload"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#0B57D0] hover:bg-[#E8F0FE] dark:text-[#A8C7FA] dark:hover:bg-[#004A77]/40"
                  >
                    {item.status === 'error' ? (
                      <RotateCcw className="h-4 w-4" />
                    ) : (
                      <AlertCircle className="h-4 w-4" />
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
