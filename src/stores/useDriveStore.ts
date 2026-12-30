import { create } from 'zustand';
import type {
  DriveSection,
  SearchFilters,
  SelectedItemRef,
  SortDirection,
  SortField,
  ThemeMode,
  UploadQueueItem,
  ViewMode,
} from '../types/drive';

const RECENT_SEARCHES_KEY = 'clouddrive_recent_searches';
const THEME_STORAGE_KEY = 'clouddrive_theme';

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function loadTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

interface DriveStoreState {
  section: DriveSection;
  currentFolderId: string;
  viewMode: ViewMode;
  compactDensity: boolean;
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  detailsOpen: boolean;
  sortField: SortField;
  sortDirection: SortDirection;
  searchQuery: string;
  recentSearches: string[];
  filters: SearchFilters;
  selected: SelectedItemRef[];
  previewFileId: string | null;
  previewShareToken: string | null;
  shareTarget: SelectedItemRef | null;
  renameTarget: SelectedItemRef | null;
  moveTargets: SelectedItemRef[] | null;
  newFolderOpen: boolean;
  newDocKind: 'doc' | 'sheet' | 'slide' | null;
  advancedSearchOpen: boolean;
  helpModalOpen: boolean;
  uploadQueue: UploadQueueItem[];
  uploadPanelMinimized: boolean;

  setSection: (section: DriveSection) => void;
  setCurrentFolderId: (id: string) => void;
  setViewMode: (mode: ViewMode) => void;
  setCompactDensity: (compact: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleSidebarCollapsed: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setDetailsOpen: (open: boolean) => void;
  setSort: (field: SortField, direction?: SortDirection) => void;
  setSearchQuery: (q: string) => void;
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  setFilters: (patch: Partial<SearchFilters>) => void;
  resetFilters: () => void;
  setSelected: (items: SelectedItemRef[]) => void;
  toggleSelect: (item: SelectedItemRef, multi: boolean) => void;
  clearSelection: () => void;
  openPreview: (fileId: string, shareToken?: string | null) => void;
  closePreview: () => void;
  setShareTarget: (target: SelectedItemRef | null) => void;
  setRenameTarget: (target: SelectedItemRef | null) => void;
  setMoveTargets: (targets: SelectedItemRef[] | null) => void;
  setNewFolderOpen: (open: boolean) => void;
  setNewDocKind: (kind: 'doc' | 'sheet' | 'slide' | null) => void;
  setAdvancedSearchOpen: (open: boolean) => void;
  setHelpModalOpen: (open: boolean) => void;

  enqueueUploads: (items: UploadQueueItem[]) => void;
  updateUpload: (id: string, patch: Partial<UploadQueueItem>) => void;
  clearFinishedUploads: () => void;
  setUploadPanelMinimized: (minimized: boolean) => void;
}

const DEFAULT_FILTERS: SearchFilters = {
  type: 'all',
  owner: 'any',
  modifiedAfter: 'any',
  starredOnly: false,
  sharedOnly: false,
};

export const useDriveStore = create<DriveStoreState>((set) => ({
  section: 'drive',
  currentFolderId: '',
  viewMode: 'grid',
  compactDensity: false,
  theme: loadTheme(),
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  detailsOpen: false,
  sortField: 'name',
  sortDirection: 'asc',
  searchQuery: '',
  recentSearches: loadRecentSearches(),
  filters: { ...DEFAULT_FILTERS },
  selected: [],
  previewFileId: null,
  previewShareToken: null,
  shareTarget: null,
  renameTarget: null,
  moveTargets: null,
  newFolderOpen: false,
  newDocKind: null,
  advancedSearchOpen: false,
  helpModalOpen: false,
  uploadQueue: [],
  uploadPanelMinimized: false,

  setSection: (section) => set({ section, selected: [], mobileSidebarOpen: false }),
  setCurrentFolderId: (currentFolderId) => set({ currentFolderId, selected: [] }),
  setViewMode: (viewMode) => set({ viewMode }),
  setCompactDensity: (compactDensity) => set({ compactDensity }),
  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage quota errors
    }
    set({ theme });
  },
  toggleSidebarCollapsed: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setMobileSidebarOpen: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
  setDetailsOpen: (detailsOpen) => set({ detailsOpen }),
  setSort: (field, direction) =>
    set((s) => ({
      sortField: field,
      sortDirection:
        direction ?? (s.sortField === field ? (s.sortDirection === 'asc' ? 'desc' : 'asc') : 'asc'),
    })),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  addRecentSearch: (raw) => {
    const q = raw.trim();
    if (!q) return;
    set((s) => {
      const next = [q, ...s.recentSearches.filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return { recentSearches: next };
    });
  },
  clearRecentSearches: () => {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
    set({ recentSearches: [] });
  },
  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS }, searchQuery: '' }),
  setSelected: (selected) => set({ selected }),
  toggleSelect: (item, multi) =>
    set((s) => {
      const exists = s.selected.some((x) => x.type === item.type && x.id === item.id);
      if (!multi) {
        return { selected: exists && s.selected.length === 1 ? [] : [item] };
      }
      if (exists) {
        return { selected: s.selected.filter((x) => !(x.type === item.type && x.id === item.id)) };
      }
      return { selected: [...s.selected, item] };
    }),
  clearSelection: () => set({ selected: [] }),
  openPreview: (previewFileId, previewShareToken = null) => set({ previewFileId, previewShareToken }),
  closePreview: () => set({ previewFileId: null, previewShareToken: null }),
  setShareTarget: (shareTarget) => set({ shareTarget }),
  setRenameTarget: (renameTarget) => set({ renameTarget }),
  setMoveTargets: (moveTargets) => set({ moveTargets }),
  setNewFolderOpen: (newFolderOpen) => set({ newFolderOpen }),
  setNewDocKind: (newDocKind) => set({ newDocKind }),
  setAdvancedSearchOpen: (advancedSearchOpen) => set({ advancedSearchOpen }),
  setHelpModalOpen: (helpModalOpen) => set({ helpModalOpen }),

  enqueueUploads: (items) =>
    set((s) => ({ uploadQueue: [...items, ...s.uploadQueue], uploadPanelMinimized: false })),
  updateUpload: (id, patch) =>
    set((s) => ({
      uploadQueue: s.uploadQueue.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    })),
  clearFinishedUploads: () =>
    set((s) => ({
      uploadQueue: s.uploadQueue.filter((item) => item.status === 'queued' || item.status === 'uploading'),
    })),
  setUploadPanelMinimized: (uploadPanelMinimized) => set({ uploadPanelMinimized }),
}));
