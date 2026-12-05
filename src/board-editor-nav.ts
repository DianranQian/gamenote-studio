import { createContext, useContext } from 'react';

export const BoardEditorContext = createContext<(nodeId: string) => void>(
  () => undefined,
);

export function useBoardEditor(): (nodeId: string) => void {
  return useContext(BoardEditorContext);
}
