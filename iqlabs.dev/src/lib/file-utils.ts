/**
 * File type detection and categorization utilities
 */

export type FileCategory = 'text' | 'image' | 'video' | 'audio' | 'document' | 'code' | 'archive' | 'general';

export interface FileInfo {
  name: string;
  size: number;
  type: string;
  category: FileCategory;
  isBinary: boolean;
}

const FILE_TYPE_MAP: Record<string, FileCategory> = {
  // Text
  'text/plain': 'text',
  'text/html': 'text',
  'text/css': 'text',
  'text/csv': 'text',
  'text/markdown': 'text',
  'text/xml': 'text',

  // Images
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/gif': 'image',
  'image/webp': 'image',
  'image/svg+xml': 'image',
  'image/bmp': 'image',
  'image/tiff': 'image',
  'image/x-icon': 'image',

  // Video
  'video/mp4': 'video',
  'video/webm': 'video',
  'video/ogg': 'video',
  'video/quicktime': 'video',
  'video/x-msvideo': 'video',
  'video/x-matroska': 'video',

  // Audio
  'audio/mpeg': 'audio',
  'audio/wav': 'audio',
  'audio/ogg': 'audio',
  'audio/webm': 'audio',
  'audio/flac': 'audio',
  'audio/aac': 'audio',
  'audio/mp4': 'audio',

  // Documents
  'application/pdf': 'document',
  'application/msword': 'document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'document',
  'application/vnd.ms-excel': 'document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'document',
  'application/vnd.ms-powerpoint': 'document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'document',
  'application/rtf': 'document',

  // Code (via application/json or specific extensions)
  'application/json': 'code',
  'application/javascript': 'code',
  'application/typescript': 'code',
  'application/x-python': 'code',
  'application/x-sh': 'code',

  // Archives
  'application/zip': 'archive',
  'application/x-tar': 'archive',
  'application/gzip': 'archive',
  'application/x-bzip2': 'archive',
  'application/x-7z-compressed': 'archive',
  'application/x-rar-compressed': 'archive',
};

const EXTENSION_MAP: Record<string, FileCategory> = {
  // Text
  'txt': 'text',
  'md': 'text',
  'markdown': 'text',
  'csv': 'text',
  'log': 'text',
  'xml': 'text',

  // Code
  'js': 'code',
  'jsx': 'code',
  'ts': 'code',
  'tsx': 'code',
  'py': 'code',
  'sol': 'code',
  'rs': 'code',
  'go': 'code',
  'java': 'code',
  'c': 'code',
  'cpp': 'code',
  'h': 'code',
  'hpp': 'code',
  'sh': 'code',
  'bash': 'code',
  'yaml': 'code',
  'yml': 'code',
  'toml': 'code',
  'json': 'code',

  // Images
  'jpg': 'image',
  'jpeg': 'image',
  'png': 'image',
  'gif': 'image',
  'webp': 'image',
  'svg': 'image',
  'bmp': 'image',
  'ico': 'image',

  // Video
  'mp4': 'video',
  'webm': 'video',
  'ogv': 'video',
  'mov': 'video',
  'avi': 'video',
  'mkv': 'video',

  // Audio
  'mp3': 'audio',
  'wav': 'audio',
  'ogg': 'audio',
  'flac': 'audio',
  'aac': 'audio',
  'm4a': 'audio',

  // Documents
  'pdf': 'document',
  'doc': 'document',
  'docx': 'document',
  'xls': 'document',
  'xlsx': 'document',
  'ppt': 'document',
  'pptx': 'document',
  'rtf': 'document',

  // Archives
  'zip': 'archive',
  'tar': 'archive',
  'gz': 'archive',
  'bz2': 'archive',
  '7z': 'archive',
  'rar': 'archive',
};

/**
 * Detect if file is binary by checking printable character ratio
 * Same logic as iq-sdk: >95% printable = text, else binary
 */
export async function detectBinary(file: File): Promise<boolean> {
  // Read first 4KB sample
  const sampleSize = Math.min(4096, file.size);
  const blob = file.slice(0, sampleSize);
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  let printable = 0;
  for (const b of bytes) {
    // Tab, LF, CR, or printable ASCII (32-126)
    if (b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126)) {
      printable++;
    }
  }

  const printableRatio = bytes.length > 0 ? printable / bytes.length : 1;
  return printableRatio < 0.95;
}

/**
 * Get file category based on MIME type and extension
 */
export function getFileCategory(file: File): FileCategory {
  // Try MIME type first
  if (file.type && FILE_TYPE_MAP[file.type]) {
    return FILE_TYPE_MAP[file.type];
  }

  // Fallback to extension
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension && EXTENSION_MAP[extension]) {
    return EXTENSION_MAP[extension];
  }

  // Default to general
  return 'general';
}

/**
 * Get comprehensive file information
 */
export async function getFileInfo(file: File): Promise<FileInfo> {
  const category = getFileCategory(file);
  const isBinary = await detectBinary(file);

  return {
    name: file.name,
    size: file.size,
    type: file.type || 'application/octet-stream',
    category,
    isBinary,
  };
}

/**
 * Format file size for display
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Get endpoint path for file category
 */
export function getEndpointForCategory(category: FileCategory): string {
  const endpoints: Record<FileCategory, string> = {
    text: '/inscribe/text',
    image: '/inscribe/image',
    video: '/inscribe/video',
    audio: '/inscribe/audio',
    document: '/inscribe/document',
    code: '/inscribe/code',
    archive: '/inscribe/archive',
    general: '/inscribe',
  };

  return endpoints[category];
}
