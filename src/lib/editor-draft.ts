import { useCallback, useMemo, useRef, useState } from 'react';

export type EditorDraft<T> = {
  draft: T;
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  update: (patch: Partial<T> | ((current: T) => T)) => void;
  replace: (next: T) => void;
  reset: () => void;
  undo: () => void;
  redo: () => void;
};

type DraftState<T> = {
  draft: T;
  baseline: T;
  past: T[];
  future: T[];
};

function serialize(value: unknown): string {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value);
  }
}

/**
 * 保存前草稿 + 内部撤销。
 *
 * 适合结构化节点：表单先改 draft，点保存才写回节点。
 * 连续输入会在 coalesceMs 内合并成一条历史，避免每个字符都占一格撤销。
 */
export function useEditorDraft<T>(
  initial: T,
  options?: { maxHistory?: number; coalesceMs?: number },
): EditorDraft<T> {
  const maxHistory = options?.maxHistory ?? 60;
  const coalesceMs = options?.coalesceMs ?? 350;
  const [state, setState] = useState<DraftState<T>>(() => ({
    draft: initial,
    baseline: initial,
    past: [],
    future: [],
  }));
  const lastPushRef = useRef(0);

  const baselineKey = useMemo(() => serialize(state.baseline), [state.baseline]);
  const draftKey = useMemo(() => serialize(state.draft), [state.draft]);
  const dirty = draftKey !== baselineKey;

  const update = useCallback(
    (patch: Partial<T> | ((current: T) => T)) => {
      // 副作用放在 updater 外面：StrictMode 会双调用 updater，
      // 在里面改 ref 会让第二次调用把这次修改误判成“合并”。
      const now = Date.now();
      const push = now - lastPushRef.current > coalesceMs;
      if (push) lastPushRef.current = now;

      setState((current) => {
        const next =
          typeof patch === 'function'
            ? patch(current.draft)
            : { ...current.draft, ...patch };
        if (serialize(next) === serialize(current.draft)) return current;

        return {
          ...current,
          draft: next,
          past: push
            ? [...current.past.slice(-(maxHistory - 1)), current.draft]
            : current.past,
          future: [],
        };
      });
    },
    [coalesceMs, maxHistory],
  );

  const replace = useCallback(
    (next: T) => {
      lastPushRef.current = 0;
      setState((current) => {
        if (serialize(next) === serialize(current.draft)) return current;
        return {
          ...current,
          draft: next,
          past: [...current.past.slice(-(maxHistory - 1)), current.draft],
          future: [],
        };
      });
    },
    [maxHistory],
  );

  const reset = useCallback(() => {
    setState((current) => ({
      draft: current.baseline,
      baseline: current.baseline,
      past: [],
      future: [],
    }));
  }, []);

  const undo = useCallback(() => {
    lastPushRef.current = 0;
    setState((current) => {
      if (current.past.length === 0) return current;
      const previous = current.past[current.past.length - 1];
      return {
        ...current,
        draft: previous,
        past: current.past.slice(0, -1),
        future: [current.draft, ...current.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    lastPushRef.current = 0;
    setState((current) => {
      if (current.future.length === 0) return current;
      const next = current.future[0];
      return {
        ...current,
        draft: next,
        past: [...current.past, current.draft],
        future: current.future.slice(1),
      };
    });
  }, []);

  return {
    draft: state.draft,
    dirty,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    update,
    replace,
    reset,
    undo,
    redo,
  };
}
