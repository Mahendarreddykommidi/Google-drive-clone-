import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HardDrive, Trash2 } from 'lucide-react';
import { FileTypeIcon } from '../ui/FileTypeIcon';
import {
  formatBytes,
  formatRelativeDate,
  getCategoryColor,
  getCategoryLabel,
  getFileCategory,
} from '../../lib/utils';
import type { FileCategory, FileItem } from '../../types/drive';

interface StorageDashboardProps {
  files: FileItem[];
  quotaBytes: number;
  onPreviewFile: (fileId: string) => void;
  onTrashFile: (fileId: string) => void;
  onOpenTrash: () => void;
}

export function StorageDashboard({
  files,
  quotaBytes,
  onPreviewFile,
  onTrashFile,
  onOpenTrash,
}: StorageDashboardProps) {
  const stats = useMemo(() => {
    const activeFiles = files.filter((f) => !f.isTrashed);
    const trashedFiles = files.filter((f) => f.isTrashed);
    const activeBytes = activeFiles.reduce((acc, f) => acc + f.fileSize, 0);
    const trashedBytes = trashedFiles.reduce((acc, f) => acc + f.fileSize, 0);
    const usedBytes = activeBytes + trashedBytes;
    const availableBytes = Math.max(0, quotaBytes - usedBytes);
    const percentage = quotaBytes > 0 ? Math.min(100, (usedBytes / quotaBytes) * 100) : 0;

    const byCat = new Map<Exclude<FileCategory, 'all' | 'folder'>, { bytes: number; count: number }>();
    for (const f of activeFiles) {
      const cat = getFileCategory(f.fileType, f.mimeType);
      const prev = byCat.get(cat) || { bytes: 0, count: 0 };
      byCat.set(cat, { bytes: prev.bytes + f.fileSize, count: prev.count + 1 });
    }

    const categoryData = Array.from(byCat.entries())
      .map(([cat, info]) => ({
        category: cat,
        name: getCategoryLabel(cat),
        bytes: info.bytes,
        count: info.count,
        color: getCategoryColor(cat),
      }))
      .sort((a, b) => b.bytes - a.bytes);

    const largeFiles = [...activeFiles].sort((a, b) => b.fileSize - a.fileSize).slice(0, 8);

    // Duplicate name check for cleanup suggestions
    const seenNames = new Map<string, FileItem[]>();
    for (const f of activeFiles) {
      const key = f.name.replace(/\s*\(\d+\)(?=\.[^.]+$)/, '').toLowerCase();
      seenNames.set(key, [...(seenNames.get(key) || []), f]);
    }
    const duplicateGroups = Array.from(seenNames.values()).filter((g) => g.length > 1);

    return {
      activeCount: activeFiles.length,
      trashedCount: trashedFiles.length,
      activeBytes,
      trashedBytes,
      usedBytes,
      availableBytes,
      percentage,
      categoryData,
      largeFiles,
      duplicateGroups,
    };
  }, [files, quotaBytes]);

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-3 pb-12 sm:px-6">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
          Storage
        </h1>
        <p className="mt-1 text-xs text-[#5F6368] dark:text-[#A8ACB3]">
          Real-time usage calculated across your active and trashed files.
        </p>
      </div>

      {/* Top capacity overview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-3xl border border-[#E0E3E7] bg-white p-6 lg:col-span-7 dark:border-[#3C4043] dark:bg-[#1E1F20]">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                Total used
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-3xl font-semibold text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                  {formatBytes(stats.usedBytes)}
                </span>
                <span className="text-sm text-[#5F6368] tabular-nums dark:text-[#A8ACB3]">
                  of {formatBytes(quotaBytes, 0)}
                </span>
              </div>
            </div>
            <span className="font-mono text-sm font-medium text-[#0B57D0] tabular-nums dark:text-[#A8C7FA]">
              {stats.percentage < 0.1 && stats.usedBytes > 0 ? '<0.1%' : `${stats.percentage.toFixed(1)}%`}
            </span>
          </div>

          <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#E9EEF6] dark:bg-[#282A2C]">
            <div className="flex h-full w-full">
              {stats.categoryData.map((cat) => {
                const widthPct = quotaBytes > 0 ? (cat.bytes / quotaBytes) * 100 : 0;
                return (
                  <div
                    key={cat.category}
                    title={`${cat.name}: ${formatBytes(cat.bytes)}`}
                    style={{
                      width: `${Math.max(widthPct, stats.usedBytes > 0 ? 1.2 : 0)}%`,
                      backgroundColor: cat.color,
                    }}
                    className="h-full transition-all"
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-4 border-t border-[#F0F4F9] pt-4 text-xs dark:border-[#282A2C]">
            <div>
              <div className="text-[#5F6368] dark:text-[#9AA0A6]">Available</div>
              <div className="mt-0.5 font-display text-sm font-semibold text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                {formatBytes(stats.availableBytes)}
              </div>
            </div>
            <div>
              <div className="text-[#5F6368] dark:text-[#9AA0A6]">Active files</div>
              <div className="mt-0.5 font-display text-sm font-semibold text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                {stats.activeCount}
              </div>
            </div>
            <div>
              <div className="text-[#5F6368] dark:text-[#9AA0A6]">In trash</div>
              <div className="mt-0.5 font-display text-sm font-semibold text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                {formatBytes(stats.trashedBytes)}
              </div>
            </div>
          </div>

          {/* Cleanup suggestions */}
          <div className="mt-5 space-y-2 border-t border-[#F0F4F9] pt-4 dark:border-[#282A2C]">
            <div className="text-xs font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
              Cleanup suggestions
            </div>
            {stats.trashedCount > 0 ? (
              <div className="flex items-center justify-between rounded-xl bg-[#F8FAFD] px-3.5 py-2.5 text-xs dark:bg-[#282A2C]">
                <span className="text-[#444746] dark:text-[#C4C7C5]">
                  {stats.trashedCount} item{stats.trashedCount > 1 ? 's' : ''} in Trash ({formatBytes(stats.trashedBytes)}) can be cleared permanently.
                </span>
                <button
                  type="button"
                  onClick={onOpenTrash}
                  className="shrink-0 font-medium text-[#0B57D0] hover:underline dark:text-[#A8C7FA]"
                >
                  Review Trash
                </button>
              </div>
            ) : (
              <div className="rounded-xl bg-[#F8FAFD] px-3.5 py-2.5 text-xs text-[#5F6368] dark:bg-[#282A2C] dark:text-[#A8ACB3]">
                Trash is clean. No trashed storage to reclaim.
              </div>
            )}
            {stats.duplicateGroups.length > 0 && (
              <div className="rounded-xl bg-[#FEF7E0]/70 px-3.5 py-2.5 text-xs text-[#8D5B00] dark:bg-amber-950/30 dark:text-amber-300">
                Found {stats.duplicateGroups.length} group{stats.duplicateGroups.length > 1 ? 's' : ''} of similarly named files you may want to deduplicate.
              </div>
            )}
          </div>
        </div>

        {/* Category breakdown Donut chart */}
        <div className="rounded-3xl border border-[#E0E3E7] bg-white p-6 lg:col-span-5 dark:border-[#3C4043] dark:bg-[#1E1F20]">
          <h2 className="font-display text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
            Usage by category
          </h2>
          {stats.categoryData.length === 0 ? (
            <div className="flex h-52 flex-col items-center justify-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
              <HardDrive className="mb-2 h-8 w-8 opacity-50" />
              Upload files to inspect category usage.
            </div>
          ) : (
            <div className="mt-2 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.categoryData}
                      dataKey="bytes"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {stats.categoryData.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) => formatBytes(Number(val) || 0)}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E0E3E7',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5 text-xs">
                {stats.categoryData.map((c) => (
                  <div key={c.category} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 truncate text-[#444746] dark:text-[#C4C7C5]">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: c.color }}
                      />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                      {formatBytes(c.bytes)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Category bar chart + Large files */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-3xl border border-[#E0E3E7] bg-white p-6 lg:col-span-5 dark:border-[#3C4043] dark:bg-[#1E1F20]">
          <h2 className="mb-3 font-display text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
            File count by type
          </h2>
          {stats.categoryData.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-xs text-[#5F6368]">
              No active files yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.categoryData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5F6368' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5F6368' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E0E3E7',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Files" radius={[6, 6, 0, 0]}>
                    {stats.categoryData.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-[#E0E3E7] bg-white p-6 lg:col-span-7 dark:border-[#3C4043] dark:bg-[#1E1F20]">
          <h2 className="mb-3 font-display text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
            Largest files
          </h2>
          {stats.largeFiles.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5F6368]">
              No files uploaded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#F0F4F9] dark:divide-[#282A2C]">
              {stats.largeFiles.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onPreviewFile(file.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <FileTypeIcon fileType={file.fileType} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#1F1F1F] hover:text-[#0B57D0] dark:text-[#E3E3E3] dark:hover:text-[#A8C7FA]">
                        {file.name}
                      </div>
                      <div className="text-[11px] text-[#5F6368] tabular-nums dark:text-[#9AA0A6]">
                        Modified {formatRelativeDate(file.updatedAt)}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-xs font-medium text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                      {formatBytes(file.fileSize)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onTrashFile(file.id)}
                      title="Move to trash"
                      aria-label={`Move ${file.name} to trash`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-red-50 hover:text-[#D93025] dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
