import { createContext, useContext } from 'react';

export type DiagramEditApi = {
  onMoveItem: (
    nodeId: string,
    itemId: string,
    x: number,
    y: number,
  ) => void;
};

export const DiagramEditContext = createContext<DiagramEditApi | null>(null);

export function useDiagramEdit(): DiagramEditApi | null {
  return useContext(DiagramEditContext);
}
