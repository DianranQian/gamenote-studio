/* ------------------------------------------------------------------ */
/* 文件附件的小工具                                                    */
/* ------------------------------------------------------------------ */

export type FileCategory = 'image' | 'audio' | 'video' | 'doc' | 'archive' | 'other';

const ARCHIVE = /\.(zip|rar|7z|tar|gz|tgz|bz2|xz)$/i;
const DOC = /\.(pdf|docx?|xlsx?|pptx?|txt|md|csv|json|xml|ya?ml)$/i;

export function fileExtension(name: string): string {
  const match = /\.[^.\\/]+$/.exec(name);
  return match ? match[0].slice(1).toUpperCase() : '';
}

/** 按 MIME 判断类型，缺失时退回扩展名。 */
export function fileCategory(mime: string | undefined, name: string): FileCategory {
  const type = (mime ?? '').toLowerCase();
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('video/')) return 'video';
  if (ARCHIVE.test(name)) return 'archive';
  if (type.includes('pdf') || DOC.test(name)) return 'doc';
  return 'other';
}

export function formatBytes(size: number | undefined): string {
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

/** 图片小于 2MB 时存一张缩略图；其它文件只记元信息。 */
export async function readLocalFile(
  file: File,
): Promise<{ name: string; mime: string; size: number; preview?: string }> {
  const meta = {
    name: file.name,
    mime: file.type || '',
    size: file.size,
  };
  if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
    return meta;
  }
  const preview = await new Promise<string | undefined>((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
  return preview ? { ...meta, preview } : meta;
}
