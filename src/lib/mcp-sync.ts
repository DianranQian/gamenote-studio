/* ------------------------------------------------------------------ */
/* MCP 磁盘同步                                                        */
/*                                                                     */
/* 外部智能体通过 mcp/server.ts 直接写 canvas.gnote.json。应用这边需要  */
/* 用文件句柄轮询文件时间戳，判断「是外部改的」还是「自己刚写回去的」。  */
/* ------------------------------------------------------------------ */

import type { ProjectFile } from './project';

export type DiskStamp = {
  lastModified: number;
  size: number;
};

export function formatStamp(stamp: DiskStamp): string {
  return `${stamp.lastModified}:${stamp.size}`;
}

export function parseStamp(raw: string | null): DiskStamp | null {
  if (!raw) return null;
  const [lastModified, size] = raw.split(':').map((part) => Number(part));
  if (!Number.isFinite(lastModified) || !Number.isFinite(size)) return null;
  return { lastModified, size };
}

export async function readDiskStamp(
  entry: ProjectFile,
): Promise<DiskStamp | null> {
  try {
    const file = await entry.handle.getFile();
    return { lastModified: file.lastModified, size: file.size };
  } catch {
    return null;
  }
}

export function syncTimeLabel(date = new Date()): string {
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
