import { createContext, useContext } from 'react';
import {
  EMPTY_NODE_PACKS,
  packNodeKey,
  type LoadedNodePacks,
  type NodePack,
  type PackNodeDefinition,
} from './lib/node-packs';

export type PackNodeEntry = {
  pack: NodePack;
  definition: PackNodeDefinition;
};

export type NodePacksValue = LoadedNodePacks & {
  loading: boolean;
  byKey: Map<string, PackNodeEntry>;
};

export const EMPTY_NODE_PACKS_VALUE: NodePacksValue = {
  ...EMPTY_NODE_PACKS,
  loading: false,
  byKey: new Map(),
};

export const NodePacksContext = createContext<NodePacksValue>(
  EMPTY_NODE_PACKS_VALUE,
);

export function buildPackIndex(packs: NodePack[]): Map<string, PackNodeEntry> {
  const index = new Map<string, PackNodeEntry>();
  for (const pack of packs) {
    for (const definition of pack.nodes) {
      index.set(packNodeKey(pack.id, definition.kind), { pack, definition });
    }
  }
  return index;
}

export function useNodePacks(): NodePacksValue {
  return useContext(NodePacksContext);
}
