import { useEffect, useState, type RefObject } from 'react';

export type UiStageView = { scale: number; x: number; y: number };

/**
 * 舞台按容器大小等比缩放并居中。
 * 指针坐标减去偏移再除以 scale，就是设计坐标。
 */
export function useUiStageScale(
  ref: RefObject<HTMLElement | null>,
  stage: { width: number; height: number },
): UiStageView {
  const [view, setView] = useState<UiStageView>({ scale: 1, x: 0, y: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scale = Math.min(
        rect.width / stage.width,
        rect.height / stage.height,
      );
      setView({
        scale,
        x: (rect.width - stage.width * scale) / 2,
        y: (rect.height - stage.height * scale) / 2,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, stage.width, stage.height]);

  return view;
}
