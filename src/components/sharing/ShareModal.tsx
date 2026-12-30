import { useState } from 'react';
import { Check, Copy, Globe, Link2, Lock, Trash2, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { shareInviteSchema } from '../../schemas/drive';
import { getInitials } from '../../lib/utils';
import type {
  FileItem,
  FileShare,
  FolderItem,
  ShareAccessMode,
  SharePermission,
} from '../../types/drive';

interface ShareModalProps {
  open: boolean;
  item: { type: 'file'; data: FileItem } | { type: 'folder'; data: FolderItem } | null;
  shares: FileShare[];
  onClose: () => void;
  onAddShare: (params: { email: string; permission: SharePermission; accessMode: ShareAccessMode }) => Promise<void>;
  onUpdateShare: (share: FileShare, permission: SharePermission, accessMode: ShareAccessMode) => Promise<void>;
  onRevokeShare: (share: FileShare) => Promise<void>;
}

export function ShareModal({
  open,
  item,
  shares,
  onClose,
  onAddShare,
  onUpdateShare,
  onRevokeShare,
}: ShareModalProps) {
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<SharePermission>('viewer');
  const [submitting, setSubmitting] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open || !item) return null;

  const itemShares = shares.filter((s) => s.itemId === item.data.id);
  const primaryShare = itemShares[0] || null;
  const currentAccessMode: ShareAccessMode = primaryShare?.accessMode || 'restricted';

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = shareInviteSchema.safeParse({ email, permission });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Enter a valid email.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddShare({
        email: parsed.data.email,
        permission: parsed.data.permission,
        accessMode: currentAccessMode,
      });
      setEmail('');
      toast.success(`Shared with ${parsed.data.email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to share item.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyLink = async (token: string) => {
    const shareUrl = `${window.location.origin}/shared/${token}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedToken(token);
      toast.success('Share link copied to clipboard.');
      setTimeout(() => setCopiedToken(null), 2000);
    } catch {
      toast.error('Could not copy link.');
    }
  };

  const handleCreateQuickLink = async () => {
    setSubmitting(true);
    try {
      await onAddShare({
        email: 'link@clouddrive.share',
        permission: 'viewer',
        accessMode: 'anyone',
      });
      toast.success('Anyone with the link can now view this item.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create share link.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccessChange = async (mode: ShareAccessMode) => {
    if (!primaryShare) {
      if (mode === 'anyone') await handleCreateQuickLink();
      return;
    }
    try {
      await onUpdateShare(primaryShare, primaryShare.permission, mode);
      toast.success(
        mode === 'anyone'
          ? 'Link access opened to anyone with the link.'
          : 'Access restricted to invited people only.'
      );
    } catch {
      toast.error('Failed to update access setting.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${item.data.name}`}
    >
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
      />
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-3xl border border-[#E0E3E7] bg-white shadow-2xl dark:border-[#3C4043] dark:bg-[#1E1F20]">
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4">
          <div className="min-w-0">
            <h2 className="truncate font-display text-xl font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
              Share &ldquo;{item.data.name}&rdquo;
            </h2>
            <p className="mt-1 text-xs text-[#5F6368] dark:text-[#A8ACB3]">
              Manage collaborators, permissions, and shareable links.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Add collaborator form */}
        <form onSubmit={handleInvite} className="px-6 pb-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Add people by email address"
              className="flex-1 rounded-xl border border-[#DADCE0] bg-white px-3.5 py-2.5 text-sm text-[#1F1F1F] outline-none focus:border-[#0B57D0] focus:ring-2 focus:ring-[#0B57D0]/15 dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#A8C7FA]"
            />
            <select
              value={permission}
              onChange={(e) => setPermission(e.target.value as SharePermission)}
              aria-label="Permission level"
              className="rounded-xl border border-[#DADCE0] bg-white px-3 py-2.5 text-sm text-[#1F1F1F] outline-none focus:border-[#0B57D0] dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3]"
            >
              <option value="viewer">Viewer</option>
              <option value="commenter">Commenter</option>
              <option value="editor">Editor</option>
            </select>
            <button
              type="submit"
              disabled={submitting || !email.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B57D0] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0842A0] disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              Share
            </button>
          </div>
          {errorMsg && (
            <p className="mt-2 text-xs text-[#D93025] dark:text-red-400">{errorMsg}</p>
          )}
        </form>

        {/* People with access */}
        <div className="max-h-52 overflow-y-auto px-6 pb-4">
          <h3 className="mb-2.5 text-xs font-semibold text-[#444746] dark:text-[#C4C7C5]">
            People with access
          </h3>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B57D0] text-xs font-semibold text-white">
                  {getInitials(item.data.ownerName)}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                    {item.data.ownerName} (you)
                  </div>
                  <div className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">Owner</div>
                </div>
              </div>
            </div>

            {itemShares.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F0FE] text-xs font-semibold text-[#0B57D0] dark:bg-[#004A77]/50 dark:text-[#A8C7FA]">
                    {s.sharedWithEmail === 'link@clouddrive.share' ? (
                      <Link2 className="h-4 w-4" />
                    ) : (
                      getInitials(s.sharedWithEmail)
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                      {s.sharedWithEmail === 'link@clouddrive.share'
                        ? 'Shareable link'
                        : s.sharedWithEmail}
                    </div>
                    <div className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                      {s.accessMode === 'anyone' ? 'Anyone with the link' : 'Restricted access'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    value={s.permission}
                    onChange={(e) =>
                      onUpdateShare(s, e.target.value as SharePermission, s.accessMode)
                    }
                    aria-label={`Change permission for ${s.sharedWithEmail}`}
                    className="rounded-lg border border-[#DADCE0] bg-transparent px-2 py-1 text-xs text-[#1F1F1F] outline-none dark:border-[#4A4D51] dark:text-[#E3E3E3]"
                  >
                    <option value="viewer">Viewer</option>
                    <option value="commenter">Commenter</option>
                    <option value="editor">Editor</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => onRevokeShare(s)}
                    title="Remove access & revoke link"
                    aria-label="Remove access"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-red-50 hover:text-[#D93025] dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* General access */}
        <div className="border-t border-[#E0E3E7] bg-[#F8FAFD] px-6 py-4 dark:border-[#3C4043] dark:bg-[#131314]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#444746] ring-1 ring-[#DADCE0] dark:bg-[#282A2C] dark:text-[#C4C7C5] dark:ring-[#3C4043]">
                {currentAccessMode === 'anyone' ? (
                  <Globe className="h-4.5 w-4.5 text-[#1E8E3E]" />
                ) : (
                  <Lock className="h-4.5 w-4.5" />
                )}
              </div>
              <div>
                <select
                  value={currentAccessMode}
                  onChange={(e) => handleAccessChange(e.target.value as ShareAccessMode)}
                  aria-label="General link access"
                  className="bg-transparent text-sm font-medium text-[#1F1F1F] outline-none dark:text-[#E3E3E3]"
                >
                  <option value="restricted">Restricted</option>
                  <option value="anyone">Anyone with the link</option>
                </select>
                <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                  {currentAccessMode === 'anyone'
                    ? 'Anyone on the internet with the link can open'
                    : 'Only people added above can open with the link'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {primaryShare ? (
                <button
                  type="button"
                  onClick={() => handleCopyLink(primaryShare.shareToken)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#0B57D0] px-4 py-1.5 text-xs font-medium text-[#0B57D0] transition-colors hover:bg-[#E8F0FE] dark:border-[#A8C7FA] dark:text-[#A8C7FA] dark:hover:bg-[#004A77]/40"
                >
                  {copiedToken === primaryShare.shareToken ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy link
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCreateQuickLink}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#0B57D0] px-4 py-1.5 text-xs font-medium text-[#0B57D0] transition-colors hover:bg-[#E8F0FE] disabled:opacity-50 dark:border-[#A8C7FA] dark:text-[#A8C7FA] dark:hover:bg-[#004A77]/40"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Create link
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-[#0B57D0] px-5 py-1.5 text-xs font-medium text-white hover:bg-[#0842A0]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
