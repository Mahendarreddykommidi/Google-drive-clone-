import { useEffect, useState } from 'react';
import {
  Download,
  Edit3,
  Loader2,
  RotateCcw,
  Save,
  Share2,
  Star,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { signFileUrl, updateFileContent } from '../../lib/api';
import { FileTypeIcon } from '../ui/FileTypeIcon';
import { cn, formatBytes, formatFullDate, isEditableTextFile } from '../../lib/utils';
import type { FileItem } from '../../types/drive';

interface FilePreviewModalProps {
  file: FileItem | null;
  shareToken?: string | null;
  canEdit?: boolean;
  onClose: () => void;
  onToggleStar?: (file: FileItem) => void;
  onShare?: (file: FileItem) => void;
  onDownload: (file: FileItem) => void;
  onFileSizeUpdated?: (fileId: string, newSize: number) => void;
}

export function FilePreviewModal({
  file,
  shareToken,
  canEdit = true,
  onClose,
  onToggleStar,
  onShare,
  onDownload,
  onFileSizeUpdated,
}: FilePreviewModalProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string>('');
  const [draftContent, setDraftContent] = useState<string>('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!file) return;
    let active = true;
    setLoading(true);
    setError(null);
    setSignedUrl(null);
    setTextContent('');
    setDraftContent('');
    setEditing(false);
    setZoom(1);

    signFileUrl({
      storagePath: file.storagePath,
      downloadName: file.name,
      download: false,
      shareToken: shareToken || undefined,
    })
      .then(async (res) => {
        if (!active) return;
        setSignedUrl(res.url);
        if (isEditableTextFile(file)) {
          const textRes = await fetch(res.url);
          if (!textRes.ok) throw new Error('Unable to load file text content.');
          const raw = await textRes.text();
          if (active) {
            setTextContent(raw);
            setDraftContent(raw);
          }
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Preview unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [file?.id, file?.storagePath, shareToken]);

  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, onClose]);

  if (!file) return null;

  const ext = file.fileType.toLowerCase();
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
  const isSvg = ext === 'svg';
  const isPdf = ext === 'pdf';
  const isVideo = ['mp4', 'mov', 'webm'].includes(ext);
  const isAudio = ['mp3', 'wav', 'ogg'].includes(ext);
  const isText = isEditableTextFile(file);

  const handleSaveText = async () => {
    setSaving(true);
    try {
      const result = await updateFileContent(file.storagePath, draftContent);
      setTextContent(draftContent);
      setEditing(false);
      onFileSizeUpdated?.(file.id, result.fileSize);
      toast.success('Changes saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save file.');
    } finally {
      setSaving(false);
    }
  };

  // Parse CSV rows for clean table preview
  const csvRows =
    ext === 'csv' && textContent
      ? textContent
          .trim()
          .split(/\r?\n/)
          .slice(0, 100)
          .map((line) => line.split(',').map((c) => c.trim()))
      : null;

  // Parse JSON slide deck created via "+ New -> Google Slides"
  let slideDeck: { title?: string; slides?: { heading: string; body: string }[] } | null = null;
  if (ext === 'json' && textContent) {
    try {
      const parsed = JSON.parse(textContent);
      if (parsed && Array.isArray(parsed.slides)) slideDeck = parsed;
    } catch {
      slideDeck = null;
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#131314]/92 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${file.name}`}
    >
      {/* Top toolbar */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 text-white sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <FileTypeIcon fileType={file.fileType} size="sm" />
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-medium">{file.name}</div>
            <div className="truncate text-xs text-white/60 tabular-nums">
              {file.ownerName} · {formatBytes(file.fileSize)} · Modified {formatFullDate(file.updatedAt)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isImage && (
            <div className="mr-2 hidden items-center gap-1 rounded-full bg-white/10 px-2 py-1 sm:flex">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                aria-label="Zoom out"
                className="rounded-full p-1 hover:bg-white/15"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[42px] text-center text-xs tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                aria-label="Zoom in"
                className="rounded-full p-1 hover:bg-white/15"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom"
                className="rounded-full p-1 hover:bg-white/15"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {isText && canEdit && !editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium hover:bg-white/20"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          )}

          {editing && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDraftContent(textContent);
                  setEditing(false);
                }}
                className="rounded-full px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveText}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#A8C7FA] px-4 py-1.5 text-xs font-semibold text-[#001D35] hover:bg-[#C2E7FF] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          )}

          {onToggleStar && (
            <button
              type="button"
              onClick={() => onToggleStar(file)}
              aria-label={file.isStarred ? 'Remove star' : 'Add star'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
            >
              <Star
                className={cn(
                  'h-4.5 w-4.5',
                  file.isStarred ? 'fill-[#F9AB00] text-[#F9AB00]' : 'text-white/80'
                )}
              />
            </button>
          )}

          {onShare && (
            <button
              type="button"
              onClick={() => onShare(file)}
              aria-label="Share file"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
            >
              <Share2 className="h-4.5 w-4.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onDownload(file)}
            aria-label="Download file"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0B57D0] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0842A0]"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main preview viewport */}
      <div className="flex flex-1 items-center justify-center overflow-auto p-4 sm:p-8">
        {loading ? (
          <div className="flex flex-col items-center gap-3 text-white/80">
            <Loader2 className="h-8 w-8 animate-spin" />
            <span className="text-sm">Loading secure preview…</span>
          </div>
        ) : error ? (
          <div className="max-w-md rounded-2xl border border-white/15 bg-[#1E1F20] p-8 text-center text-white">
            <p className="font-display text-base font-semibold">Preview unavailable</p>
            <p className="mt-2 text-sm text-white/70">{error}</p>
            <button
              type="button"
              onClick={() => onDownload(file)}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#0B57D0] px-5 py-2 text-sm font-medium text-white hover:bg-[#0842A0]"
            >
              <Download className="h-4 w-4" />
              Download file
            </button>
          </div>
        ) : editing ? (
          <div className="flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-white shadow-2xl dark:bg-[#1E1F20]">
            <textarea
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              spellCheck={ext !== 'json' && ext !== 'svg'}
              className="h-full min-h-[420px] w-full flex-1 resize-none bg-transparent p-6 font-mono text-sm leading-relaxed text-[#1F1F1F] outline-none dark:text-[#E3E3E3]"
            />
          </div>
        ) : isImage && signedUrl ? (
          <div className="flex max-h-full max-w-full items-center justify-center overflow-auto">
            <img
              src={signedUrl}
              alt={file.name}
              referrerPolicy="no-referrer"
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
              className="max-h-[80vh] max-w-full rounded-xl object-contain shadow-2xl transition-transform duration-150"
            />
          </div>
        ) : isSvg && textContent ? (
          <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-white p-6 shadow-2xl dark:bg-[#1E1F20]">
            <div className="mb-3 text-xs font-medium text-[#5F6368] dark:text-[#A8ACB3]">
              SVG source preview
            </div>
            <pre className="max-h-[65vh] overflow-auto rounded-xl bg-[#F8FAFD] p-4 font-mono text-xs leading-relaxed text-[#1F1F1F] dark:bg-[#131314] dark:text-[#E3E3E3]">
              {textContent}
            </pre>
          </div>
        ) : isPdf && signedUrl ? (
          <iframe
            src={signedUrl}
            title={file.name}
            className="h-full min-h-[78vh] w-full max-w-5xl rounded-2xl border border-white/15 bg-white shadow-2xl"
          />
        ) : isVideo && signedUrl ? (
          <video
            src={signedUrl}
            controls
            className="max-h-[80vh] w-full max-w-4xl rounded-2xl bg-black shadow-2xl"
          />
        ) : isAudio && signedUrl ? (
          <div className="w-full max-w-lg rounded-3xl border border-white/15 bg-[#1E1F20] p-8 text-center text-white shadow-2xl">
            <div className="mx-auto mb-5 flex justify-center">
              <FileTypeIcon fileType={file.fileType} size="lg" />
            </div>
            <h3 className="font-display text-lg font-semibold">{file.name}</h3>
            <p className="mt-1 text-xs text-white/60 tabular-nums">{formatBytes(file.fileSize)}</p>
            <audio src={signedUrl} controls className="mt-6 w-full" />
          </div>
        ) : csvRows ? (
          <div className="max-h-[80vh] w-full max-w-5xl overflow-auto rounded-2xl border border-white/15 bg-white shadow-2xl dark:bg-[#1E1F20]">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-[#F0F4F9] dark:bg-[#282A2C]">
                <tr>
                  {csvRows[0]?.map((cell, i) => (
                    <th
                      key={i}
                      className="border-b border-[#E0E3E7] px-4 py-3 font-display text-xs font-semibold text-[#1F1F1F] dark:border-[#3C4043] dark:text-[#E3E3E3]"
                    >
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {csvRows.slice(1).map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="border-b border-[#F0F4F9] last:border-b-0 hover:bg-[#F8FAFD] dark:border-[#282A2C] dark:hover:bg-[#282A2C]/50"
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-4 py-2.5 text-xs text-[#444746] tabular-nums dark:text-[#C4C7C5]"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : slideDeck?.slides ? (
          <div className="w-full max-w-4xl space-y-4 overflow-auto py-2">
            {slideDeck.slides.map((slide, idx) => (
              <div
                key={idx}
                className="flex aspect-video flex-col justify-center rounded-2xl border border-white/15 bg-white p-10 shadow-2xl dark:bg-[#1E1F20]"
              >
                <span className="text-xs font-medium text-[#5F6368] tabular-nums dark:text-[#9AA0A6]">
                  Slide {idx + 1} of {slideDeck.slides?.length}
                </span>
                <h3 className="mt-3 font-display text-3xl font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                  {slide.heading}
                </h3>
                <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-[#444746] dark:text-[#C4C7C5]">
                  {slide.body}
                </p>
              </div>
            ))}
          </div>
        ) : isText ? (
          <div className="max-h-[80vh] w-full max-w-4xl overflow-auto rounded-2xl border border-white/15 bg-white p-8 shadow-2xl dark:bg-[#1E1F20]">
            <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-[#1F1F1F] dark:text-[#E3E3E3]">
              {textContent || 'Empty file.'}
            </pre>
          </div>
        ) : (
          <div className="max-w-md rounded-3xl border border-white/15 bg-[#1E1F20] p-8 text-center text-white shadow-2xl">
            <div className="mx-auto mb-4 flex justify-center">
              <FileTypeIcon fileType={file.fileType} size="lg" />
            </div>
            <h3 className="font-display text-lg font-semibold">{file.name}</h3>
            <p className="mt-2 text-sm text-white/70">
              No inline preview available for .{file.fileType} files. Download to open on your device.
            </p>
            <button
              type="button"
              onClick={() => onDownload(file)}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0B57D0] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0842A0]"
            >
              <Download className="h-4 w-4" />
              Download ({formatBytes(file.fileSize)})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
