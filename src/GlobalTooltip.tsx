import { useEffect, useLayoutEffect, useRef, useState } from 'react';

type Anchor = {
  text: string;
  rect: DOMRect;
};

type Placement = {
  left: number;
  top: number;
  side: 'top' | 'bottom';
};

const SHOW_DELAY = 420;

/**
 * 全站统一的悬浮提示。
 *
 * 不逐个改 `title`：浏览器原生 tooltip 由这里接管。指针或键盘焦点进入
 * 带 `title` / `data-tooltip` 的元素时，先把 title 摘掉，避免原生提示
 * 和自绘提示同时出现；离开时再放回去，保留无障碍名称。
 */
export function GlobalTooltip() {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [placement, setPlacement] = useState<Placement>({
    left: 0,
    top: 0,
    side: 'top',
  });
  const tooltipRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLElement | null>(null);
  const savedTitleRef = useRef<{ element: HTMLElement; title: string } | null>(
    null,
  );
  const showTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearShowTimer = () => {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
    };

    const restoreTitle = () => {
      const saved = savedTitleRef.current;
      if (!saved) return;
      if (saved.element.getAttribute('title') === null) {
        saved.element.setAttribute('title', saved.title);
      }
      savedTitleRef.current = null;
    };

    const hide = () => {
      clearShowTimer();
      restoreTitle();
      activeRef.current = null;
      setAnchor(null);
    };

    const show = (element: HTMLElement) => {
      const text = (
        element.getAttribute('data-tooltip') ??
        savedTitleRef.current?.title ??
        element.getAttribute('title') ??
        ''
      ).trim();
      if (!text) {
        hide();
        return;
      }
      activeRef.current = element;
      setAnchor({ text, rect: element.getBoundingClientRect() });
    };

    const findTarget = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      const element = target.closest<HTMLElement>(
        '[data-tooltip], [title]',
      );
      if (!element) return null;
      const text =
        element.getAttribute('data-tooltip') ?? element.getAttribute('title');
      return text?.trim() ? element : null;
    };

    const scheduleShow = (element: HTMLElement) => {
      clearShowTimer();
      activeRef.current = element;
      const title = element.getAttribute('title');
      if (title) {
        savedTitleRef.current = { element, title };
        // 先让原生 title 提示失效，再等自绘提示出现。
        element.removeAttribute('title');
      }
      showTimerRef.current = window.setTimeout(() => {
        showTimerRef.current = null;
        if (activeRef.current === element) show(element);
      }, SHOW_DELAY);
    };

    const onPointerOver = (event: PointerEvent) => {
      const target = findTarget(event.target);
      if (!target || target === activeRef.current) return;
      if (
        event.relatedTarget instanceof Node &&
        target.contains(event.relatedTarget)
      ) {
        return;
      }
      if (activeRef.current) hide();
      scheduleShow(target);
    };

    const onPointerOut = (event: PointerEvent) => {
      const active = activeRef.current;
      if (!active) return;
      if (
        event.relatedTarget instanceof Node &&
        active.contains(event.relatedTarget)
      ) {
        return;
      }
      hide();
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = findTarget(event.target);
      if (!target || target === activeRef.current) return;
      if (activeRef.current) hide();
      scheduleShow(target);
    };

    const onFocusOut = () => {
      const active = activeRef.current;
      if (!active) return;
      if (document.activeElement && active.contains(document.activeElement)) {
        return;
      }
      hide();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide();
    };

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);

    return () => {
      clearShowTimer();
      restoreTitle();
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, []);

  useLayoutEffect(() => {
    if (!anchor || !tooltipRef.current) return;
    const node = tooltipRef.current;
    const tooltip = node.getBoundingClientRect();
    const gap = 9;
    const margin = 10;
    let left =
      anchor.rect.left + anchor.rect.width / 2 - tooltip.width / 2;
    left = Math.max(
      margin,
      Math.min(left, window.innerWidth - tooltip.width - margin),
    );
    const above = anchor.rect.top - tooltip.height - gap;
    const side = above >= margin ? 'top' : 'bottom';
    const top = side === 'top' ? above : anchor.rect.bottom + gap;
    setPlacement({ left, top, side });
  }, [anchor]);

  if (!anchor) return null;

  return (
    <div
      ref={tooltipRef}
      className="global-tooltip"
      data-side={placement.side}
      style={{ left: placement.left, top: placement.top }}
      role="tooltip"
    >
      {anchor.text}
    </div>
  );
}
