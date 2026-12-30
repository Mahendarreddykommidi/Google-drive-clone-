import {
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  Presentation,
} from 'lucide-react';
import { cn } from '../../lib/utils';

interface FileTypeIconProps {
  fileType: string;
  size?: 'sm' | 'md' | 'lg';
  color?: string;
  className?: string;
}

export function FileTypeIcon({ fileType, size = 'md', color, className }: FileTypeIconProps) {
  const ext = fileType.toLowerCase();
  const dim = size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-12 w-12' : 'h-6 w-6';
  const boxDim = size === 'sm' ? 'h-7 w-7 rounded-md' : size === 'lg' ? 'h-16 w-16 rounded-2xl' : 'h-8 w-8 rounded-lg';

  if (ext === 'folder') {
    return (
      <Folder
        className={cn(size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-12 w-12' : 'h-6 w-6', className)}
        style={{ color: color || '#5F6368', fill: color || '#5F6368' }}
      />
    );
  }

  let Icon = FileText;
  let fg = '#1A73E8';
  let bg = 'bg-blue-50 dark:bg-blue-950/50';

  if (ext === 'pdf') {
    Icon = FileText;
    fg = '#D93025';
    bg = 'bg-red-50 dark:bg-red-950/50';
  } else if (['xls', 'xlsx', 'csv'].includes(ext)) {
    Icon = FileSpreadsheet;
    fg = '#1E8E3E';
    bg = 'bg-emerald-50 dark:bg-emerald-950/50';
  } else if (['ppt', 'pptx'].includes(ext)) {
    Icon = Presentation;
    fg = '#E37400';
    bg = 'bg-amber-50 dark:bg-amber-950/50';
  } else if (['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif'].includes(ext)) {
    Icon = FileImage;
    fg = '#C5221F';
    bg = 'bg-rose-50 dark:bg-rose-950/50';
  } else if (['mp4', 'mov', 'webm'].includes(ext)) {
    Icon = FileVideo;
    fg = '#9334E6';
    bg = 'bg-purple-50 dark:bg-purple-950/50';
  } else if (['mp3', 'wav', 'ogg'].includes(ext)) {
    Icon = FileAudio;
    fg = '#007B83';
    bg = 'bg-cyan-50 dark:bg-cyan-950/50';
  } else if (['zip', 'rar'].includes(ext)) {
    Icon = FileArchive;
    fg = '#5F6368';
    bg = 'bg-slate-100 dark:bg-slate-800';
  } else if (['json'].includes(ext)) {
    Icon = FileCode2;
    fg = '#007B83';
    bg = 'bg-teal-50 dark:bg-teal-950/50';
  } else if (['doc', 'docx', 'txt', 'md'].includes(ext)) {
    Icon = FileText;
    fg = '#1A73E8';
    bg = 'bg-blue-50 dark:bg-blue-950/50';
  }

  return (
    <div className={cn('inline-flex shrink-0 items-center justify-center', boxDim, bg, className)}>
      <Icon className={cn(dim, size === 'lg' ? 'h-8 w-8' : size === 'sm' ? 'h-4 w-4' : 'h-4.5 w-4.5')} style={{ color: fg }} />
    </div>
  );
}
