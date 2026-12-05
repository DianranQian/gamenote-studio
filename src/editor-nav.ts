import { createContext, useContext } from 'react';

export const EditorContext = createContext<(nodeId: string) => void>(
  () => undefined,
);

export function useEditor(): (nodeId: string) => void {
  return useContext(EditorContext);
}
