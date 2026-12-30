import { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Cloud,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  FolderUp,
  HardDrive,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Presentation,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { cn, formatBytes } from '../../lib/utils';
import { useDriveStore } from '../../stores/useDriveStore';
import { DriveLogo } from './DriveLogo';
import type { DriveSection } from '../../types/drive';

interface DriveSidebarProps {
  usedBytes: number;
  quotaBytes: number;
  onTriggerFileUpload: () => void;
  onTriggerFolderUpload: () => void;
  onNavigateSection: (section: DriveSection) => void;
}

const NAV_ITEMS: { id: DriveSection; label: string; icon: typeof HardDrive }[] = [
  { id: 'drive', label: 'My Drive', icon: HardDrive },
  { id: 'shared', label: 'Shared with me', icon: Users },
  { id: 'recent', label: 'Recent', icon: Clock },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'spam', label: 'Spam', icon: ShieldAlert },
  { id: 'trash', label: 'Trash', icon: Trash2 },
  { id: 'storage', label: 'Storage', icon: Cloud },
];

export function DriveSidebar({
  usedBytes,
  quotaBytes,
  onTriggerFileUpload,
  onTriggerFolderUpload,
  onNavigateSection,
}: DriveSidebarProps) {
  const {
    section,
    sidebarCollapsed,
    toggleSidebarCollapsed,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    setNewFolderOpen,
    setNewDocKind,
  } = useDriveStore();

  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const desktopMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopMenuRef.current?.contains(target);
      const inMobile = mobileMenuRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setNewMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const usagePercent = Math.min(100, quotaBytes > 0 ? (usedBytes / quotaBytes) * 100 : 0);

  const renderInner = (collapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col px-3 pb-4">
      {isMobile && (
        <div className="flex h-16 items-center justify-between px-1">
          <DriveLogo />
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#444746] hover:bg-[#E8EAED] dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Prominent "+ New" button with dropdown */}
      <div ref={isMobile ? mobileMenuRef : desktopMenuRef} className="relative mb-4 mt-1">
        <button
          type="button"
          onClick={() => setNewMenuOpen((v) => !v)}
          className={cn(
            'flex items-center gap-3 rounded-2xl border border-[#E0E3E7]/80 bg-white font-medium text-[#1F1F1F] shadow-sm transition-all hover:bg-[#EDF2FA] hover:shadow-md dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E3E3E3] dark:hover:bg-[#323437]',
            collapsed ? 'h-12 w-12 justify-center px-0' : 'h-13 px-5'
          )}
        >
          <Plus className="h-5 w-5 shrink-0 text-[#1F1F1F] dark:text-[#E3E3E3]" />
          {!collapsed && <span className="text-sm font-medium whitespace-nowrap">New</span>}
        </button>

        {newMenuOpen && (
          <div
            className="absolute top-[calc(100%+6px)] left-0 z-50 w-64 rounded-2xl border border-[#E0E3E7] bg-white py-2 shadow-xl dark:border-[#3C4043] dark:bg-[#282A2C]"
            role="menu"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setNewMenuOpen(false);
                setMobileSidebarOpen(false);
                setNewFolderOpen(true);
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
            >
              <FolderPlus className="h-4.5 w-4.5 text-[#5F6368] dark:text-[#C4C7C5]" />
              <span>New folder</span>
            </button>

            <div className="my-1.5 h-px bg-[#E0E3E7] dark:bg-[#3C4043]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setNewMenuOpen(false);
                setMobileSidebarOpen(false);
                onTriggerFileUpload();
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
            >
              <Upload className="h-4.5 w-4.5 text-[#5F6368] dark:text-[#C4C7C5]" />
              <span>File upload</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setNewMenuOpen(false);
                setMobileSidebarOpen(false);
                onTriggerFolderUpload();
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
            >
              <FolderUp className="h-4.5 w-4.5 text-[#5F6368] dark:text-[#C4C7C5]" />
              <span>Folder upload</span>
            </button>

            <div className="my-1.5 h-px bg-[#E0E3E7] dark:bg-[#3C4043]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setNewMenuOpen(false);
                setMobileSidebarOpen(false);
                setNewDocKind('doc');
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
            >
              <FileText className="h-4.5 w-4.5 text-[#1A73E8]" />
              <span>Google Docs</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setNewMenuOpen(false);
                setMobileSidebarOpen(false);
                setNewDocKind('sheet');
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
            >
              <FileSpreadsheet className="h-4.5 w-4.5 text-[#1E8E3E]" />
              <span>Google Sheets</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setNewMenuOpen(false);
                setMobileSidebarOpen(false);
                setNewDocKind('slide');
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#3C4043]/60"
            >
              <Presentation className="h-4.5 w-4.5 text-[#F9AB00]" />
              <span>Google Slides</span>
            </button>
          </div>
        )}
      </div>

      {/* Primary nav links */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto" aria-label="Drive navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              title={collapsed ? label : undefined}
              onClick={() => onNavigateSection(id)}
              className={cn(
                'flex w-full items-center gap-3 rounded-full py-2 text-sm transition-colors whitespace-nowrap',
                collapsed ? 'justify-center px-0' : 'px-4',
                active
                  ? 'bg-[#C2E7FF] font-semibold text-[#001D35] dark:bg-[#004A77] dark:text-[#E3E3E3]'
                  : 'text-[#444746] hover:bg-[#E8EAED] dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]'
              )}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Storage usage meter */}
      {!collapsed && (
        <div className="mt-4 px-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E0E3E7] dark:bg-[#3C4043]">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                usagePercent > 90 ? 'bg-[#D93025]' : usagePercent > 75 ? 'bg-[#F9AB00]' : 'bg-[#0B57D0] dark:bg-[#A8C7FA]'
              )}
              style={{ width: `${Math.max(usagePercent, usedBytes > 0 ? 2 : 0)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#444746] tabular-nums dark:text-[#A8ACB3]">
            {formatBytes(usedBytes)} of {formatBytes(quotaBytes, 0)} used
          </p>
          <button
            type="button"
            onClick={() => onNavigateSection('storage')}
            className="mt-2.5 inline-flex items-center rounded-full border border-[#747775] px-4 py-1.5 text-xs font-medium text-[#0B57D0] transition-colors hover:bg-[#E8F0FE] dark:border-[#8E918F] dark:text-[#A8C7FA] dark:hover:bg-[#004A77]/30"
          >
            Manage storage
          </button>
        </div>
      )}

      {/* Collapse toggle (desktop) */}
      {!isMobile && (
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(
            'mt-3 flex items-center gap-2 rounded-full py-2 text-xs text-[#5F6368] transition-colors hover:bg-[#E8EAED] dark:text-[#A8ACB3] dark:hover:bg-[#282A2C]',
            collapsed ? 'justify-center px-0' : 'px-3'
          )}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 bg-[#F8FAFD] transition-[width] duration-200 lg:block dark:bg-[#131314]',
          sidebarCollapsed ? 'w-[72px]' : 'w-60'
        )}
      >
        {renderInner(sidebarCollapsed)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] bg-[#F8FAFD] shadow-2xl dark:bg-[#131314]">
            {renderInner(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
