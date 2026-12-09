import type { Language } from './i18n';

/** 原生菜单发过来的动作；Web 端不会收到。 */
export type DesktopMenuCommand =
  | 'file:new-project'
  | 'file:add-folder'
  | 'file:manager'
  | 'file:save'
  | 'file:export'
  | 'edit:undo'
  | 'edit:redo'
  | 'edit:cut'
  | 'edit:copy'
  | 'edit:paste'
  | 'edit:select-all'
  | 'view:project-panel'
  | 'view:canvas-panel'
  | 'view:node-tree'
  | 'view:inspector'
  | 'view:settings'
  | 'view:zoom-in'
  | 'view:zoom-out'
  | 'view:fit';

export type DesktopOpenProjectFile = {
  /** 系统传入的画布绝对路径；只用于匹配项目，渲染进程不会直接读取它。 */
  path: string;
  /** 画布文件名，例如 canvas.gnote.json。 */
  fileName: string;
  /** 画布所在文件夹名，用来匹配已接入的项目。 */
  name: string;
};

type DesktopSaveResult = {
  canceled: boolean;
  path?: string;
  error?: string;
};

type DesktopAppInfo = {
  version: string;
  platform: string;
};

type DesktopBridge = {
  isDesktop: true;
  platform: string;
  onMenuCommand?: (
    callback: (command: DesktopMenuCommand) => void,
  ) => () => void;
  onOpenProjectFile?: (
    callback: (request: DesktopOpenProjectFile) => void,
  ) => () => void;
  rendererReady?: () => void;
  setMenuLanguage?: (language: Language) => void;
  saveExport?: (payload: {
    fileName: string;
    data: ArrayBuffer;
    mime?: string;
  }) => Promise<DesktopSaveResult>;
  getAppInfo?: () => Promise<DesktopAppInfo>;
  openExternal?: (url: string) => Promise<boolean>;
};

declare global {
  interface Window {
    gamenote?: DesktopBridge;
  }
}

/** 判断是否运行在 Electron 壳里。 */
export function isDesktop(): boolean {
  return typeof window !== 'undefined' && window.gamenote?.isDesktop === true;
}

/**
 * 订阅原生菜单动作。
 *
 * 返回取消订阅函数；Web 端或没有桥接时返回一个空函数，调用方不用分支。
 */
export function onDesktopMenuCommand(
  callback: (command: DesktopMenuCommand) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const bridge = window.gamenote;
  if (!bridge?.onMenuCommand) return () => {};
  return bridge.onMenuCommand(callback);
}

/** 把界面语言同步给原生菜单；Web 端是空操作。 */
export function syncDesktopMenuLanguage(language: Language): void {
  if (typeof window === 'undefined') return;
  window.gamenote?.setMenuLanguage?.(language);
}

/**
 * 告诉桌面壳：页面已经装好事件监听，可以把启动参数里的画布路径发过来了。
 * 必须在订阅之后调用，否则消息仍可能在 React 挂载前被丢掉。
 */
export function notifyDesktopReady(): void {
  if (typeof window === 'undefined') return;
  window.gamenote?.rendererReady?.();
}

/** 订阅系统用画布文件唤起应用的事件；Web 端返回空订阅。 */
export function onDesktopOpenProjectFile(
  callback: (request: DesktopOpenProjectFile) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const bridge = window.gamenote;
  if (!bridge?.onOpenProjectFile) return () => {};
  return bridge.onOpenProjectFile(callback);
}

/** 桌面端把导出文件交给原生保存对话框；没有桥接时返回 null。 */
export async function desktopSaveExport(
  fileName: string,
  blob: Blob,
): Promise<DesktopSaveResult | null> {
  if (typeof window === 'undefined') return null;
  const bridge = window.gamenote;
  if (!bridge?.saveExport) return null;
  return bridge.saveExport({
    fileName,
    data: await blob.arrayBuffer(),
    mime: blob.type,
  });
}

/** 读取桌面壳版本；Web 端返回 null。 */
export async function desktopAppInfo(): Promise<DesktopAppInfo | null> {
  if (typeof window === 'undefined') return null;
  const bridge = window.gamenote;
  if (!bridge?.getAppInfo) return null;
  try {
    return await bridge.getAppInfo();
  } catch {
    return null;
  }
}

/** 用系统浏览器打开链接；Web 端返回 false。 */
export async function desktopOpenExternal(url: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const bridge = window.gamenote;
  if (!bridge?.openExternal) return false;
  try {
    return await bridge.openExternal(url);
  } catch {
    return false;
  }
}
