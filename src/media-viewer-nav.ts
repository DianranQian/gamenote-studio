import { createContext, useContext } from 'react';

export const MediaViewerContext = createContext<(nodeId: string) => void>(
  () => undefined,
);

export function useMediaViewer(): (nodeId: string) => void {
  return useContext(MediaViewerContext);
}
