/* ------------------------------------------------------------------ */
/* 媒体文件读取                                                          */
/* 统一处理图片 / 音频 / 视频 / GLB，避免各节点各写一份。                    */
/* ------------------------------------------------------------------ */

export const MAX_BINARY_BYTES = 40 * 1024 * 1024;

export type BinaryFileResult = {
  src: string;
  name: string;
  bytes: number;
};

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

export async function readBinaryFile(
  file: File,
  maxBytes = MAX_BINARY_BYTES,
): Promise<BinaryFileResult> {
  if (file.size > maxBytes) {
    throw new Error(
      `「${file.name}」约 ${(file.size / 1024 / 1024).toFixed(1)} MB，超过 ${Math.round(
        maxBytes / 1024 / 1024,
      )} MB 上限`,
    );
  }
  return {
    src: await fileToDataUrl(file),
    name: file.name,
    bytes: file.size,
  };
}

export type MediaKind = 'image' | 'audio' | 'video' | 'model';

const EXTENSION_MEDIA_KIND: Record<string, MediaKind> = {
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  webp: 'image',
  gif: 'image',
  avif: 'image',
  bmp: 'image',
  svg: 'image',
  mp3: 'audio',
  wav: 'audio',
  ogg: 'audio',
  flac: 'audio',
  m4a: 'audio',
  aac: 'audio',
  mp4: 'video',
  webm: 'video',
  mov: 'video',
  m4v: 'video',
  glb: 'model',
  gltf: 'model',
};

export function mediaKindOfFile(file: File): MediaKind | null {
  const type = file.type;
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('video/')) return 'video';
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_MEDIA_KIND[extension] ?? null;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
