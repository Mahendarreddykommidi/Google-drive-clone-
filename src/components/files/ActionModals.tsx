import { useEffect, useState } from 'react';
import { Folder, X } from 'lucide-react';
import { createDocSchema, createFolderSchema, renameSchema } from '../../schemas/drive';
import { cn, FOLDER_COLORS } from '../../lib/utils';
import type { FileCategory, FolderItem, SearchFilters } from '../../types/drive';

/* ── New Folder Modal ── */
export function NewFolderModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, color: string) => Promise<void>;
}) {
  const [name, setName] = useState('Untitled folder');
  const [color, setColor] = useState(FOLDER_COLORS[1].value);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setName('Untitled folder');
      setColor(FOLDER_COLORS[1].value);
      setErr(null);
    }
  }, [open]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createFolderSchema.safeParse({ name, color });
    if (!parsed.success) {
      setErr(parsed.error.issues[0]?.message || 'Invalid folder name.');
      return;
    }
    setLoading(true);
    try {
      await onCreate(parsed.data.name, parsed.data.color);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to create folder.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="New folder" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <input
          autoFocus
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={255}
          className="w-full rounded-xl border border-[#DADCE0] bg-white px-3.5 py-2.5 text-sm text-[#1F1F1F] outline-none focus:border-[#0B57D0] dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3]"
        />
        <div>
          <span className="mb-2 block text-xs font-medium text-[#5F6368] dark:text-[#A8ACB3]">
            Folder color
          </span>
          <div className="flex items-center gap-2">
            {FOLDER_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={c.name}
                onClick={() => setColor(c.value)}
                className={cn(
                  'h-7 w-7 rounded-full transition-transform hover:scale-110',
                  color === c.value && 'ring-2 ring-[#0B57D0] ring-offset-2 dark:ring-offset-[#1E1F20]'
                )}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        </div>
        {err && <p className="text-xs text-[#D93025]">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-xs font-medium text-[#0B57D0] hover:bg-[#E8F0FE] dark:text-[#A8C7FA] dark:hover:bg-[#004A77]/30">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="rounded-full bg-[#0B57D0] px-5 py-2 text-xs font-medium text-white hover:bg-[#0842A0] disabled:opacity-50">
            {loading ? 'Creating…' : 'Create'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ── New Doc / Sheet / Slide Modal ── */
export function NewDocModal({
  kind,
  onClose,
  onCreate,
}: {
  kind: 'doc' | 'sheet' | 'slide' | null;
  onClose: () => void;
  onCreate: (name: string, kind: 'doc' | 'sheet' | 'slide') => Promise<void>;
}) {
  const label = kind === 'sheet' ? 'Google Sheets' : kind === 'slide' ? 'Google Slides' : 'Google Docs';
  const defaultTitle = kind === 'sheet' ? 'Untitled spreadsheet' : kind === 'slide' ? 'Untitled presentation' : 'Untitled document';
  const [name, setName] = useState(defaultTitle);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (kind) {
      setName(defaultTitle);
      setErr(null);
    }
  }, [kind, defaultTitle]);

  if (!kind) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createDocSchema.safeParse({ name, kind });
    if (!parsed.success) {
      setErr(parsed.error.issues[0]?.message || 'Invalid name.');
      return;
    }
    setLoading(true);
    try {
      await onCreate(parsed.data.name, kind);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not create file.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title={`New ${label}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs text-[#5F6368] dark:text-[#A8ACB3]">
          Creates a real editable {kind === 'sheet' ? 'CSV spreadsheet' : kind === 'slide' ? 'JSON slide deck' : 'text document'} stored securely in your Drive.
        </p>
        <input
          autoFocus
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={200}
          className="w-full rounded-xl border border-[#DADCE0] bg-white px-3.5 py-2.5 text-sm text-[#1F1F1F] outline-none focus:border-[#0B57D0] dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3]"
        />
        {err && <p className="text-xs text-[#D93025]">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-xs font-medium text-[#0B57D0] hover:bg-[#E8F0FE] dark:text-[#A8C7FA]">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="rounded-full bg-[#0B57D0] px-5 py-2 text-xs font-medium text-white hover:bg-[#0842A0] disabled:opacity-50">
            {loading ? 'Creating…' : 'Create & open'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ── Rename Modal ── */
export function RenameModal({
  open,
  initialName,
  onClose,
  onRename,
}: {
  open: boolean;
  initialName: string;
  onClose: () => void;
  onRename: (nextName: string) => Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setErr(null);
    }
  }, [open, initialName]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = renameSchema.safeParse({ name });
    if (!parsed.success) {
      setErr(parsed.error.issues[0]?.message || 'Invalid name.');
      return;
    }
    setLoading(true);
    try {
      await onRename(parsed.data.name);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Rename failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="Rename" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <input
          autoFocus
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={255}
          className="w-full rounded-xl border border-[#DADCE0] bg-white px-3.5 py-2.5 text-sm text-[#1F1F1F] outline-none focus:border-[#0B57D0] dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3]"
        />
        {err && <p className="text-xs text-[#D93025]">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-xs font-medium text-[#0B57D0] hover:bg-[#E8F0FE] dark:text-[#A8C7FA]">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="rounded-full bg-[#0B57D0] px-5 py-2 text-xs font-medium text-white hover:bg-[#0842A0] disabled:opacity-50">
            {loading ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ── Move To Modal ── */
export function MoveModal({
  open,
  count,
  folders,
  excludedFolderIds,
  onClose,
  onMove,
}: {
  open: boolean;
  count: number;
  folders: FolderItem[];
  excludedFolderIds: string[];
  onClose: () => void;
  onMove: (destFolderId: string) => Promise<void>;
}) {
  const [dest, setDest] = useState<string>('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const available = folders.filter((f) => !f.isTrashed && !excludedFolderIds.includes(f.id));

  const submit = async () => {
    setLoading(true);
    try {
      await onMove(dest);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title={`Move ${count} item${count > 1 ? 's' : ''}`} onClose={onClose}>
      <div className="max-h-60 space-y-1 overflow-y-auto rounded-xl border border-[#E0E3E7] p-1.5 dark:border-[#3C4043]">
        <button
          type="button"
          onClick={() => setDest('')}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm',
            dest === ''
              ? 'bg-[#C2E7FF] font-medium text-[#001D35] dark:bg-[#004A77] dark:text-[#E3E3E3]'
              : 'hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C]'
          )}
        >
          <Folder className="h-4 w-4 text-[#5F6368]" />
          My Drive (root)
        </button>
        {available.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setDest(f.id)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm',
              dest === f.id
                ? 'bg-[#C2E7FF] font-medium text-[#001D35] dark:bg-[#004A77] dark:text-[#E3E3E3]'
                : 'hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C]'
            )}
          >
            <Folder className="h-4 w-4" style={{ color: f.color, fill: f.color }} />
            <span className="truncate">{f.name}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-xs font-medium text-[#0B57D0] hover:bg-[#E8F0FE] dark:text-[#A8C7FA]">
          Cancel
        </button>
        <button type="button" disabled={loading} onClick={submit} className="rounded-full bg-[#0B57D0] px-5 py-2 text-xs font-medium text-white hover:bg-[#0842A0] disabled:opacity-50">
          {loading ? 'Moving…' : 'Move here'}
        </button>
      </div>
    </ModalShell>
  );
}

/* ── Advanced Search Modal ── */
export function AdvancedSearchModal({
  open,
  filters,
  onClose,
  onApply,
  onReset,
}: {
  open: boolean;
  filters: SearchFilters;
  onClose: () => void;
  onApply: (next: Partial<SearchFilters>) => void;
  onReset: () => void;
}) {
  const [draft, setDraft] = useState<SearchFilters>(filters);

  useEffect(() => {
    if (open) setDraft(filters);
  }, [open, filters]);

  if (!open) return null;

  return (
    <ModalShell title="Search filters" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#5F6368] dark:text-[#A8ACB3]">
            File type
          </span>
          <select
            value={draft.type}
            onChange={(e) => setDraft({ ...draft, type: e.target.value as FileCategory })}
            className="w-full rounded-xl border border-[#DADCE0] bg-white px-3 py-2 text-sm text-[#1F1F1F] outline-none dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3]"
          >
            <option value="all">Any type</option>
            <option value="pdf">PDFs</option>
            <option value="document">Documents</option>
            <option value="spreadsheet">Spreadsheets</option>
            <option value="presentation">Presentations</option>
            <option value="image">Images</option>
            <option value="video">Videos</option>
            <option value="audio">Audio</option>
            <option value="archive">Archives</option>
            <option value="code">JSON & Code</option>
          </select>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#5F6368] dark:text-[#A8ACB3]">
            Date modified
          </span>
          <select
            value={draft.modifiedAfter}
            onChange={(e) =>
              setDraft({ ...draft, modifiedAfter: e.target.value as SearchFilters['modifiedAfter'] })
            }
            className="w-full rounded-xl border border-[#DADCE0] bg-white px-3 py-2 text-sm text-[#1F1F1F] outline-none dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3]"
          >
            <option value="any">Any time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="year">Last year</option>
          </select>
        </label>

        <div className="flex flex-wrap gap-4 pt-1 text-xs">
          <label className="flex items-center gap-2 text-[#1F1F1F] dark:text-[#E3E3E3]">
            <input
              type="checkbox"
              checked={draft.starredOnly}
              onChange={(e) => setDraft({ ...draft, starredOnly: e.target.checked })}
              className="rounded accent-[#0B57D0]"
            />
            Starred only
          </label>
          <label className="flex items-center gap-2 text-[#1F1F1F] dark:text-[#E3E3E3]">
            <input
              type="checkbox"
              checked={draft.sharedOnly}
              onChange={(e) => setDraft({ ...draft, sharedOnly: e.target.checked })}
              className="rounded accent-[#0B57D0]"
            />
            Shared only
          </label>
        </div>

        <div className="flex items-center justify-between pt-3">
          <button
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className="text-xs font-medium text-[#5F6368] hover:text-[#1F1F1F] dark:text-[#A8ACB3]"
          >
            Reset all
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-xs font-medium text-[#0B57D0] hover:bg-[#E8F0FE] dark:text-[#A8C7FA]">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
              className="rounded-full bg-[#0B57D0] px-5 py-2 text-xs font-medium text-white hover:bg-[#0842A0]"
            >
              Apply filters
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

/* ── Keyboard Shortcuts Help Modal ── */
export function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  const shortcuts = [
    { key: '/', desc: 'Focus search bar' },
    { key: 'V', desc: 'Toggle grid / list view' },
    { key: 'D', desc: 'Toggle details panel' },
    { key: 'Delete', desc: 'Move selected items to trash' },
    { key: 'Esc', desc: 'Close dialog or clear selection' },
  ];
  return (
    <ModalShell title="Keyboard shortcuts" onClose={onClose}>
      <div className="divide-y divide-[#F0F4F9] dark:divide-[#282A2C]">
        {shortcuts.map((s) => (
          <div key={s.key} className="flex items-center justify-between py-2.5 text-sm">
            <span className="text-[#444746] dark:text-[#C4C7C5]">{s.desc}</span>
            <kbd className="rounded-md border border-[#DADCE0] bg-[#F8FAFD] px-2 py-0.5 font-mono text-xs text-[#1F1F1F] dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3]">
              {s.key}
            </kbd>
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-end">
        <button type="button" onClick={onClose} className="rounded-full bg-[#0B57D0] px-5 py-2 text-xs font-medium text-white hover:bg-[#0842A0]">
          Got it
        </button>
      </div>
    </ModalShell>
  );
}

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div onClick={onClose} className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#E0E3E7] bg-white p-6 shadow-2xl dark:border-[#3C4043] dark:bg-[#1E1F20]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
