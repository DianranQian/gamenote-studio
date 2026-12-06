import { useMemo, type ReactNode } from 'react';
import type { LoadedNodePacks } from './lib/node-packs';
import {
  NodePacksContext,
  buildPackIndex,
  type NodePacksValue,
} from './node-pack-store';

export function NodePackProvider({
  packs,
  issues,
  lock,
  hasPacksFolder,
  loading,
  children,
}: LoadedNodePacks & { loading: boolean; children: ReactNode }) {
  const value = useMemo<NodePacksValue>(
    () => ({
      packs,
      issues,
      lock,
      hasPacksFolder,
      loading,
      byKey: buildPackIndex(packs),
    }),
    [hasPacksFolder, issues, loading, lock, packs],
  );

  return (
    <NodePacksContext.Provider value={value}>
      {children}
    </NodePacksContext.Provider>
  );
}
