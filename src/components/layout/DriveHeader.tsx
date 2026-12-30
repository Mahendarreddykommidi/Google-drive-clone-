import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  HelpCircle,
  LayoutGrid,
  List,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { DriveLogo } from './DriveLogo';
import { FileTypeIcon } from '../ui/FileTypeIcon';
import { cn, formatRelativeDate, getInitials } from '../../lib/utils';
import { useDriveStore } from '../../stores/useDriveStore';
import type { FileItem, FolderItem, NotificationItem, Profile } from '../../types/drive';

interface DriveHeaderProps {
  profile: Profile;
  files: FileItem[];
  folders: FolderItem[];
  notifications: NotificationItem[];
  onSignOut: () => void;
  onMarkAllRead: () => void;
  onMarkOneRead: (id: string) => void;
  onOpenFolder: (folderId: string) => void;
  onToggleTheme: () => void;
  resolvedDark: boolean;
}

export function DriveHeader({
  profile,
  files,
  folders,
  notifications,
  onSignOut,
  onMarkAllRead,
  onMarkOneRead,
  onOpenFolder,
  onToggleTheme,
  resolvedDark,
}: DriveHeaderProps) {
  const {
    searchQuery,
    setSearchQuery,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
    viewMode,
    setViewMode,
    setSection,
    setMobileSidebarOpen,
    setAdvancedSearchOpen,
    setHelpModalOpen,
    openPreview,
    filters,
  } = useDriveStore();

  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeFilterCount =
    (filters.type !== 'all' ? 1 : 0) +
    (filters.owner !== 'any' ? 1 : 0) +
    (filters.modifiedAfter !== 'any' ? 1 : 0) +
    (filters.starredOnly ? 1 : 0) +
    (filters.sharedOnly ? 1 : 0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        const input = searchRef.current?.querySelector('input');
        input?.focus();
      }
      if (e.key === 'Escape') {
        setSearchFocused(false);
        setNotifOpen(false);
        setAccountOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchFocused(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const suggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { folders: [] as FolderItem[], files: [] as FileItem[] };
    const matchedFolders = folders
      .filter((f) => !f.isTrashed && f.name.toLowerCase().includes(q))
      .slice(0, 3);
    const matchedFiles = files
      .filter(
        (f) =>
          !f.isTrashed &&
          (f.name.toLowerCase().includes(q) ||
            f.fileType.toLowerCase().includes(q) ||
            f.description.toLowerCase().includes(q) ||
            f.ownerName.toLowerCase().includes(q))
      )
      .slice(0, 5);
    return { folders: matchedFolders, files: matchedFiles };
  }, [searchQuery, files, folders]);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 bg-[#F8FAFD] px-3 sm:px-5 dark:bg-[#131314]">
      {/* Left: mobile drawer button + brand */}
      <div className="flex items-center gap-2 sm:w-56 sm:shrink-0">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(true)}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#E8EAED] lg:hidden dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setSection('drive');
            onOpenFolder('');
          }}
          className="rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B57D0]"
        >
          <DriveLogo />
        </button>
      </div>

      {/* Center: Global Search */}
      <div ref={searchRef} className="relative flex-1 max-w-2xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (searchQuery.trim()) addRecentSearch(searchQuery);
            setSearchFocused(false);
          }}
          className={cn(
            'flex h-11 items-center gap-2 rounded-full px-3 transition-all',
            searchFocused
              ? 'bg-white shadow-md ring-1 ring-[#DADCE0] dark:bg-[#282A2C] dark:ring-[#4A4D51]'
              : 'bg-[#E9EEF6] hover:bg-[#E2E8F2] dark:bg-[#1E1F20] dark:hover:bg-[#282A2C]'
          )}
        >
          <Search className="h-4.5 w-4.5 shrink-0 text-[#444746] dark:text-[#A8ACB3]" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search in CloudDrive"
            aria-label="Search files and folders"
            className="w-full bg-transparent text-sm text-[#1F1F1F] placeholder:text-[#5F6368] outline-none dark:text-[#E3E3E3] dark:placeholder:text-[#9AA0A6]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#DADCE0]/60 dark:hover:bg-[#3C4043]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSearchFocused(false);
              setAdvancedSearchOpen(true);
            }}
            aria-label="Search filters"
            title="Search filters"
            className={cn(
              'relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors',
              activeFilterCount > 0
                ? 'bg-[#C2E7FF] text-[#001D35] dark:bg-[#004A77] dark:text-[#E3E3E3]'
                : 'text-[#444746] hover:bg-[#DADCE0]/60 dark:text-[#C4C7C5] dark:hover:bg-[#3C4043]'
            )}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0B57D0] text-[10px] font-semibold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </form>

        {/* Suggestions & recent search dropdown */}
        {searchFocused && (
          <div className="absolute top-[calc(100%+6px)] right-0 left-0 z-40 overflow-hidden rounded-2xl border border-[#E0E3E7] bg-white shadow-xl dark:border-[#3C4043] dark:bg-[#1E1F20]">
            {searchQuery.trim() ? (
              suggestions.folders.length === 0 && suggestions.files.length === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-[#5F6368] dark:text-[#A8ACB3]">
                  No items match &ldquo;{searchQuery}&rdquo;
                </div>
              ) : (
                <div className="py-1.5">
                  {suggestions.folders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => {
                        addRecentSearch(searchQuery);
                        setSection('drive');
                        onOpenFolder(folder.id);
                        setSearchQuery('');
                        setSearchFocused(false);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C]"
                    >
                      <FileTypeIcon fileType="folder" size="sm" color={folder.color} />
                      <span className="flex-1 truncate font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                        {folder.name}
                      </span>
                      <span className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">Folder</span>
                    </button>
                  ))}
                  {suggestions.files.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => {
                        addRecentSearch(searchQuery);
                        openPreview(file.id);
                        setSearchFocused(false);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C]"
                    >
                      <FileTypeIcon fileType={file.fileType} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                          {file.name}
                        </div>
                        <div className="truncate text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                          {file.ownerName} · {formatRelativeDate(file.updatedAt)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : recentSearches.length > 0 ? (
              <div className="py-1.5">
                <div className="flex items-center justify-between px-4 py-1.5 text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                  <span>Recent searches</span>
                  <button
                    type="button"
                    onClick={clearRecentSearches}
                    className="text-[#0B57D0] hover:underline dark:text-[#A8C7FA]"
                  >
                    Clear
                  </button>
                </div>
                {recentSearches.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setSearchQuery(item);
                      setSearchFocused(false);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
                  >
                    <Clock className="h-4 w-4 text-[#5F6368] dark:text-[#9AA0A6]" />
                    <span className="truncate">{item}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-4 py-4 text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                Search by file name, folder name, file type (pdf, csv, jpg), owner, or description.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1 shrink-0">
        {/* View mode toggle */}
        <div className="mr-1 hidden items-center rounded-full border border-[#DADCE0] p-0.5 sm:flex dark:border-[#3C4043]">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="List view"
            title="List view"
            className={cn(
              'inline-flex h-7 w-8 items-center justify-center rounded-full transition-colors',
              viewMode === 'list'
                ? 'bg-[#C2E7FF] text-[#001D35] dark:bg-[#004A77] dark:text-[#E3E3E3]'
                : 'text-[#444746] hover:bg-[#E8EAED] dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]'
            )}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            title="Grid view"
            className={cn(
              'inline-flex h-7 w-8 items-center justify-center rounded-full transition-colors',
              viewMode === 'grid'
                ? 'bg-[#C2E7FF] text-[#001D35] dark:bg-[#004A77] dark:text-[#E3E3E3]'
                : 'text-[#444746] hover:bg-[#E8EAED] dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]'
            )}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={resolvedDark ? 'Light mode' : 'Dark mode'}
          className="hidden h-9 w-9 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#E8EAED] sm:inline-flex dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]"
        >
          {resolvedDark ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
        </button>

        <button
          type="button"
          onClick={() => setHelpModalOpen(true)}
          aria-label="Help and shortcuts"
          title="Help & shortcuts"
          className="hidden h-9 w-9 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#E8EAED] md:inline-flex dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]"
        >
          <HelpCircle className="h-4.5 w-4.5" />
        </button>

        <button
          type="button"
          onClick={() => setSection('settings')}
          aria-label="Settings"
          title="Settings"
          className="hidden h-9 w-9 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#E8EAED] md:inline-flex dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]"
        >
          <Settings className="h-4.5 w-4.5" />
        </button>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setAccountOpen(false);
            }}
            aria-label="Notifications"
            title="Notifications"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#E8EAED] dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]"
          >
            <Bell className="h-4.5 w-4.5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D93025] px-1 text-[10px] font-semibold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute top-[calc(100%+6px)] right-0 z-40 w-80 overflow-hidden rounded-2xl border border-[#E0E3E7] bg-white shadow-xl dark:border-[#3C4043] dark:bg-[#1E1F20]">
              <div className="flex items-center justify-between border-b border-[#E0E3E7] px-4 py-3 dark:border-[#3C4043]">
                <span className="font-display text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-xs font-medium text-[#0B57D0] hover:underline dark:text-[#A8C7FA]"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-[#5F6368] dark:text-[#9AA0A6]">
                    You&apos;re all caught up.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onMarkOneRead(n.id)}
                      className={cn(
                        'block w-full border-b border-[#F0F4F9] px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-[#F8FAFD] dark:border-[#282A2C] dark:hover:bg-[#282A2C]',
                        !n.isRead && 'bg-[#E8F0FE]/50 dark:bg-[#004A77]/20'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                          {n.title}
                        </span>
                        <span className="shrink-0 text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                          {formatRelativeDate(n.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#5F6368] dark:text-[#A8ACB3]">
                        {n.message}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Account Avatar Dropdown */}
        <div ref={accountRef} className="relative ml-1">
          <button
            type="button"
            onClick={() => {
              setAccountOpen((v) => !v);
              setNotifOpen(false);
            }}
            aria-label="Account menu"
            className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-[#DADCE0] bg-[#0B57D0] text-xs font-semibold text-white transition-transform hover:scale-105 dark:border-[#3C4043]"
          >
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.fullName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{getInitials(profile.fullName)}</span>
            )}
          </button>

          {accountOpen && (
            <div className="absolute top-[calc(100%+6px)] right-0 z-40 w-72 overflow-hidden rounded-2xl border border-[#E0E3E7] bg-white p-4 shadow-xl dark:border-[#3C4043] dark:bg-[#1E1F20]">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0B57D0] text-sm font-semibold text-white">
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.fullName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{getInitials(profile.fullName)}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                    {profile.fullName}
                  </div>
                  <div className="truncate text-xs text-[#5F6368] dark:text-[#A8ACB3]">
                    {profile.email}
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-1 border-t border-[#E0E3E7] pt-3 dark:border-[#3C4043]">
                <button
                  type="button"
                  onClick={() => {
                    setAccountOpen(false);
                    setSection('settings');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
                >
                  <Settings className="h-4 w-4 text-[#5F6368]" />
                  Account & preferences
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountOpen(false);
                    setHelpModalOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#1F1F1F] transition-colors hover:bg-[#F0F4F9] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
                >
                  <HelpCircle className="h-4 w-4 text-[#5F6368]" />
                  Keyboard shortcuts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountOpen(false);
                    onSignOut();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#D93025] transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
