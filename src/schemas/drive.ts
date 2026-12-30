import { z } from 'zod';

export const ALLOWED_EXTENSIONS = [
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
  'png', 'jpg', 'jpeg', 'svg', 'webp', 'gif',
  'mp4', 'mov', 'webm', 'mp3', 'wav', 'ogg',
  'zip', 'rar', 'txt', 'md', 'csv', 'json',
] as const;

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

export const folderNameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(255, 'Name must be 255 characters or fewer')
  .refine((v) => !/[<>:"/\\|?*]/.test(v), 'Name contains invalid characters');

export const renameSchema = z.object({
  name: folderNameSchema,
});

export const createFolderSchema = z.object({
  name: folderNameSchema,
  color: z.string().max(32).default('#5F6368'),
});

export const createDocSchema = z.object({
  name: folderNameSchema,
  kind: z.enum(['doc', 'sheet', 'slide']),
});

export const shareInviteSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(254),
  permission: z.enum(['viewer', 'commenter', 'editor']),
});

export const fileDescriptionSchema = z.object({
  description: z.string().max(1000, 'Description must be 1,000 characters or fewer'),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(1, 'Display name is required').max(120),
});

export function validateUploadFile(file: File): string | null {
  if (file.size > MAX_UPLOAD_BYTES) {
    return `"${file.name}" exceeds the 50 MB upload limit.`;
  }
  const parts = file.name.split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
  if (!ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])) {
    return `".${ext || 'unknown'}" files are not supported.`;
  }
  return null;
}
