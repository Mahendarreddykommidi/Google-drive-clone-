import { Copy, Download, ExternalLink, Eye, Users } from 'lucide-react';
import { FileTypeIcon } from '../ui/FileTypeIcon';
import { formatBytes, formatRelativeDate, getInitials } from '../../lib/utils';
import type { FileShare } from '../../types/drive';

interface SharedWithMeViewProps {
  shares: FileShare[];
  loading: boolean;
  onOpenShare: (share: FileShare) => void;
  onDownloadShare: (share: FileShare) => void;
  onSaveCopy: (share: FileShare) => void;
}

export function SharedWithMeView({
  shares,
  loading,
  onOpenShare,
  onDownloadShare,
  onSaveCopy,
}: SharedWithMeViewProps) {
  return (
    <div className="flex-1 overflow-y-auto px-4 pt-3 pb-10 sm:px-6">
      <div className="mb-4">
        <h1 className="font-display text-2xl font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
          Shared with me
        </h1>
        <p className="mt-1 text-xs text-[#5F6368] dark:text-[#A8ACB3]">
          Files and folders other collaborators have shared with your account.
        </p>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton-shimmer h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : shares.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-[#E0E3E7] bg-white py-20 text-center dark:border-[#3C4043] dark:bg-[#1E1F20]">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E9EEF6] text-[#5F6368] dark:bg-[#282A2C] dark:text-[#A8ACB3]">
            <Users className="h-8 w-8" />
          </div>
          <h3 className="font-display text-lg font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
            Nothing shared with you yet
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-[#5F6368] dark:text-[#A8ACB3]">
            When teammates share files or folders with your email address, they will appear here with your assigned permissions.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E0E3E7] bg-white dark:border-[#3C4043] dark:bg-[#1E1F20]">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E0E3E7] text-xs font-medium text-[#444746] dark:border-[#3C4043] dark:text-[#C4C7C5]">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Shared by</th>
                <th className="px-4 py-3">Access</th>
                <th className="px-4 py-3">Date shared</th>
                <th className="px-4 py-3 text-right">Size</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F4F9] text-sm dark:divide-[#282A2C]">
              {shares.map((share) => (
                <tr
                  key={share.id}
                  className="transition-colors hover:bg-[#F8FAFD] dark:hover:bg-[#282A2C]/60"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <FileTypeIcon
                        fileType={share.itemType === 'folder' ? 'folder' : share.itemFileType}
                        size="sm"
                      />
                      <span className="truncate font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                        {share.itemName}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E8F0FE] text-[10px] font-semibold text-[#0B57D0] dark:bg-[#004A77] dark:text-[#A8C7FA]">
                        {getInitials(share.ownerName)}
                      </span>
                      <span className="truncate text-xs text-[#444746] dark:text-[#C4C7C5]">
                        {share.ownerName}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs capitalize text-[#5F6368] dark:text-[#A8ACB3]">
                    {share.permission}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5F6368] tabular-nums dark:text-[#A8ACB3]">
                    {formatRelativeDate(share.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-[#5F6368] tabular-nums dark:text-[#A8ACB3]">
                    {share.itemType === 'file' ? formatBytes(share.itemFileSize) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenShare(share)}
                        title="Open preview"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#444746] hover:bg-[#E8EAED] dark:text-[#C4C7C5] dark:hover:bg-[#3C4043]"
                      >
                        {share.itemType === 'file' ? <Eye className="h-4 w-4" /> : <ExternalLink className="h-4 w-4" />}
                      </button>
                      {share.itemType === 'file' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onDownloadShare(share)}
                            title="Download"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#444746] hover:bg-[#E8EAED] dark:text-[#C4C7C5] dark:hover:bg-[#3C4043]"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveCopy(share)}
                            title="Save copy to My Drive"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#444746] hover:bg-[#E8EAED] dark:text-[#C4C7C5] dark:hover:bg-[#3C4043]"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
