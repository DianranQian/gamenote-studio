/* ------------------------------------------------------------------ */
/* 项目资产引用                                                        */
/*                                                                     */
/* 精灵、图片等节点可以只存 SourceRef，渲染时再按需把项目里的真实文件   */
/* 读成 data URL。这样画布 JSON 里不用塞 base64，资源仍然原地引用。     */
/* ------------------------------------------------------------------ */

import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { SourceRef } from './types';

export type ProjectAssetState = {
  src: string;
  loading: boolean;
  missing: boolean;
};

export type ProjectAssetResolver = (ref: SourceRef) => Promise<string | null>;

export const ProjectAssetContext = createContext<ProjectAssetResolver | null>(
  null,
);

const loaded = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

function keyOf(ref: SourceRef): string {
  return `${ref.projectId}\u0000${ref.path}`;
}

export function cachedProjectAsset(ref: SourceRef): string | null {
  return loaded.get(keyOf(ref)) ?? null;
}

export function invalidateProjectAsset(ref: SourceRef): void {
  loaded.delete(keyOf(ref));
  pending.delete(keyOf(ref));
}

export function clearProjectAssetCache(): void {
  loaded.clear();
  pending.clear();
}

const EMPTY: ProjectAssetState = { src: '', loading: false, missing: false };

/**
 * 解析一个项目内引用。命中缓存时同步返回，不能同步时就先显示 loading。
 */
export function useProjectAsset(
  ref?: SourceRef | null,
): ProjectAssetState {
  const resolver = useContext(ProjectAssetContext);
  const key = ref ? keyOf(ref) : '';
  const cached = key ? loaded.get(key) : undefined;
  const [settled, setSettled] = useState<{
    key: string;
    src: string;
    missing: boolean;
  } | null>(null);

  useEffect(() => {
    if (!key || cached || !resolver) return;

    let cancelled = false;
    let task = pending.get(key);
    if (!task) {
      const [projectId, path] = key.split('\u0000');
      task = resolver({ projectId, path })
        .then((src) => {
          if (src) loaded.set(key, src);
          return src;
        })
        .finally(() => {
          pending.delete(key);
        });
      pending.set(key, task);
    }

    void task.then((src) => {
      if (cancelled) return;
      setSettled({ key, src: src ?? '', missing: !src });
    });

    return () => {
      cancelled = true;
    };
  }, [cached, key, resolver]);

  if (!key) return EMPTY;
  if (cached) return { src: cached, loading: false, missing: false };
  if (!resolver) return EMPTY;
  if (settled?.key === key) {
    return settled.src
      ? { src: settled.src, loading: false, missing: false }
      : { src: '', loading: false, missing: true };
  }
  return { src: '', loading: true, missing: false };
}
