import { createContext, useContext } from 'react';
import type { SourceRef } from './types';

export type CanvasNavHandler = (ref: SourceRef, title?: string) => void;

export const CanvasNavContext = createContext<CanvasNavHandler>(() => undefined);

export function useCanvasNav(): CanvasNavHandler {
  return useContext(CanvasNavContext);
}
