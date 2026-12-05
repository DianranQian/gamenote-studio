import { createContext, useContext } from 'react';

export type CanvasMeta = {
  /** 思维导图式序号：1、1.1、1.2…… */
  numberMap: Map<string, string>;
  showIndex: boolean;
  /** 每个节点直接子节点数量，用于折叠按钮。 */
  childCounts: Map<string, number>;
  collapsedIds: Set<string>;
  toggleCollapse: (id: string) => void;
};

export const CanvasMetaContext = createContext<CanvasMeta | null>(null);

export function useCanvasMeta(): CanvasMeta | null {
  return useContext(CanvasMetaContext);
}
