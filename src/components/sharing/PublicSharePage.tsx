import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Loader2, Lock, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { fetchShareLinkByToken } from '../../lib/driveService';
import { signFileUrl } from '../../lib/api';
import { DriveLogo } from '../layout/DriveLogo';
import { FileTypeIcon } from '../ui/FileTypeIcon';
import { formatBytes, formatFullDate } from '../../lib/utils';
import type { ShareLinkDoc } from '../../types/drive';

interface PublicSharePageProps {
  token: string;
  onGoHome: () => void;
}

export function PublicSharePage({ token, onGoHome }: PublicSharePageProps) {
  const [linkDoc, setLinkDoc] = useState<ShareLinkDoc | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchShareLinkByToken(token)
      .then(async (doc) => {
        if (!active) return;
        if (!doc || doc.isRevoked) {
          setError('This share link has been revoked or does not exist.');
          return;
        }
        if (doc.accessMode !== 'anyone') {
          setError('This item is restricted. Sign in with an invited account to access it.');
          return;
        }
        setLinkDoc(doc);

        if (doc.itemType === 'file' && doc.storagePath) {
          const signed = await signFileUrl({
            storagePath: doc.storagePath,
            downloadName: doc.itemName,
            download: false,
            shareToken: token,
          });
          if (!active) return;
          setPreviewUrl(signed.url);
          if (['txt', 'md', 'csv', 'json', 'svg'].includes(doc.fileType.toLowerCase())) {
            const res = await fetch(signed.url);
            if (res.ok && active) {
              setTextPreview(await res.text());
            }
          }
        }
      })
      .catch(() => {
        if (active) setError('This shared item is currently unavailable or restricted.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleDownload = async () => {
    if (!linkDoc || linkDoc.itemType !== 'file') return;
    try {
      const signed = await signFileUrl({
        storagePath: linkDoc.storagePath,
        downloadName: linkDoc.itemName,
        download: true,
        shareToken: token,
      });
      const a = document.createElement('a');
      a.href = signed.url;
      a.download = linkDoc.itemName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFD] dark:bg-[#131314]">
      <header className="flex h-16 items-center justify-between border-b border-[#E0E3E7] bg-white px-6 dark:border-[#3C4043] dark:bg-[#1E1F20]">
        <DriveLogo />
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#DADCE0] px-4 py-1.5 text-xs font-medium text-[#1F1F1F] hover:bg-[#F0F4F9] dark:border-[#4A4D51] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Open CloudDrive
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center p-6">
        {loading ? (
          <div className="flex flex-col items-center gap-3 text-[#5F6368]">
            <Loader2 className="h-8 w-8 animate-spin" />
            <span className="text-sm">Opening shared item…</span>
          </div>
        ) : error || !linkDoc ? (
          <div className="w-full max-w-md rounded-3xl border border-[#E0E3E7] bg-white p-8 text-center shadow-sm dark:border-[#3C4043] dark:bg-[#1E1F20]">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-[#D93025] dark:bg-red-950/40 dark:text-red-400">
              {error?.includes('restricted') ? <Lock className="h-7 w-7" /> : <ShieldAlert className="h-7 w-7" />}
            </div>
            <h1 className="font-display text-lg font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
              Unable to open link
            </h1>
            <p className="mt-2 text-sm text-[#5F6368] dark:text-[#A8ACB3]">{error}</p>
            <button
              type="button"
              onClick={onGoHome}
              className="mt-6 rounded-full bg-[#0B57D0] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0842A0]"
            >
              Go to CloudDrive
            </button>
          </div>
        ) : (
          <div className="w-full overflow-hidden rounded-3xl border border-[#E0E3E7] bg-white shadow-sm dark:border-[#3C4043] dark:bg-[#1E1F20]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E0E3E7] px-6 py-4 dark:border-[#3C4043]">
              <div className="flex min-w-0 items-center gap-3">
                <FileTypeIcon
                  fileType={linkDoc.itemType === 'folder' ? 'folder' : linkDoc.fileType}
                  size="md"
                />
                <div className="min-w-0">
                  <h1 className="truncate font-display text-lg font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                    {linkDoc.itemName}
                  </h1>
                  <p className="text-xs text-[#5F6368] tabular-nums dark:text-[#A8ACB3]">
                    Shared by {linkDoc.ownerName} · {linkDoc.permission} access · {formatBytes(linkDoc.fileSize)} · {formatFullDate(linkDoc.createdAt)}
                  </p>
                </div>
              </div>
              {linkDoc.itemType === 'file' && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0B57D0] px-5 py-2 text-sm font-medium text-white hover:bg-[#0842A0]"
                >
                  <Download className="h-4 w-4" />
                  Download
                </button>
              )}
            </div>

            <div className="flex min-h-[420px] items-center justify-center bg-[#F8FAFD] p-6 dark:bg-[#131314]">
              {linkDoc.itemType === 'file' && previewUrl && ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(linkDoc.fileType.toLowerCase()) ? (
                <img
                  src={previewUrl}
                  alt={linkDoc.itemName}
                  referrerPolicy="no-referrer"
                  className="max-h-[65vh] max-w-full rounded-xl object-contain shadow-lg"
                />
              ) : linkDoc.itemType === 'file' && previewUrl && linkDoc.fileType.toLowerCase() === 'pdf' ? (
                <iframe
                  src={previewUrl}
                  title={linkDoc.itemName}
                  className="h-[68vh] w-full rounded-xl border border-[#E0E3E7] bg-white dark:border-[#3C4043]"
                />
              ) : textPreview !== null ? (
                <pre className="max-h-[65vh] w-full overflow-auto rounded-xl border border-[#E0E3E7] bg-white p-6 font-mono text-xs leading-relaxed text-[#1F1F1F] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#E3E3E3]">
                  {textPreview}
                </pre>
              ) : (
                <div className="text-center">
                  <div className="mx-auto mb-3 flex justify-center">
                    <FileTypeIcon fileType={linkDoc.itemType === 'folder' ? 'folder' : linkDoc.fileType} size="lg" />
                  </div>
                  <p className="text-sm text-[#5F6368] dark:text-[#A8ACB3]">
                    Click Download to save a copy of this shared file.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
