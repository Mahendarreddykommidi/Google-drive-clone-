import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { FileCategory, FileItem } from '../types/drive';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${i === 0 ? Math.round(value) : value.toFixed(decimals)} ${units[i]}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const now = Date.now();
  const diffSec = Math.floor((now - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hr ago`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)} days ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatFullDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getFileCategory(fileType: string, mimeType = ''): Exclude<FileCategory, 'all' | 'folder'> {
  const ext = fileType.toLowerCase();
  if (ext === 'pdf' || mimeType.includes('pdf')) return 'pdf';
  if (['doc', 'docx', 'txt', 'md'].includes(ext)) return 'document';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'spreadsheet';
  if (['ppt', 'pptx'].includes(ext)) return 'presentation';
  if (['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif'].includes(ext) || mimeType.startsWith('image/')) return 'image';
  if (['mp4', 'mov', 'webm'].includes(ext) || mimeType.startsWith('video/')) return 'video';
  if (['mp3', 'wav', 'ogg'].includes(ext) || mimeType.startsWith('audio/')) return 'audio';
  if (['zip', 'rar'].includes(ext)) return 'archive';
  if (['json'].includes(ext)) return 'code';
  return 'document';
}

export function getCategoryLabel(category: Exclude<FileCategory, 'all' | 'folder'>): string {
  const map: Record<Exclude<FileCategory, 'all' | 'folder'>, string> = {
    document: 'Documents',
    spreadsheet: 'Spreadsheets',
    presentation: 'Presentations',
    pdf: 'PDFs',
    image: 'Images',
    video: 'Videos',
    audio: 'Audio',
    archive: 'Archives',
    code: 'Data & JSON',
  };
  return map[category];
}

export function getCategoryColor(category: Exclude<FileCategory, 'all' | 'folder'>): string {
  const map: Record<Exclude<FileCategory, 'all' | 'folder'>, string> = {
    document: '#1A73E8',
    spreadsheet: '#1E8E3E',
    presentation: '#F9AB00',
    pdf: '#D93025',
    image: '#E37400',
    video: '#A142F4',
    audio: '#12B5CB',
    archive: '#5F6368',
    code: '#007B83',
  };
  return map[category];
}

export function resolveDuplicateName(desiredName: string, existingNames: string[]): string {
  const lowerSet = new Set(existingNames.map((n) => n.toLowerCase()));
  if (!lowerSet.has(desiredName.toLowerCase())) return desiredName;
  const dotIdx = desiredName.lastIndexOf('.');
  const base = dotIdx > 0 ? desiredName.slice(0, dotIdx) : desiredName;
  const ext = dotIdx > 0 ? desiredName.slice(dotIdx) : '';
  let counter = 1;
  while (counter < 200) {
    const candidate = `${base} (${counter})${ext}`;
    if (!lowerSet.has(candidate.toLowerCase())) return candidate;
    counter++;
  }
  return `${base}-${Date.now()}${ext}`;
}

export function generateShareToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function isEditableTextFile(file: Pick<FileItem, 'fileType'>): boolean {
  return ['txt', 'md', 'csv', 'json', 'svg'].includes(file.fileType.toLowerCase());
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'U';
}

export const FOLDER_COLORS = [
  { name: 'Slate', value: '#5F6368' },
  { name: 'Blue', value: '#1A73E8' },
  { name: 'Teal', value: '#007B83' },
  { name: 'Green', value: '#1E8E3E' },
  { name: 'Amber', value: '#F9AB00' },
  { name: 'Coral', value: '#D93025' },
  { name: 'Plum', value: '#A142F4' },
];
