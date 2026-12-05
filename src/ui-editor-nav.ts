import { createContext, useContext } from 'react';

export const UiEditorContext = createContext<(nodeId: string) => void>(
  () => undefined,
);

export function useUiEditor(): (nodeId: string) => void {
  return useContext(UiEditorContext);
}
