import { useEffect, useRef, useState } from 'react';

/**
 * 节点是否在视口里（或离视口不远）。
 *
 * 画布上可能有几十个精灵、3D 预览，每个都在跑 requestAnimationFrame 的话，
 * 即使看不见也在烧 CPU。这里用 IntersectionObserver 判断，看不见就暂停。
 *
 * rootMargin 留一点余量：节点刚滑进视口时就已经开始动，不会出现“先静止后突然开动”。
 */
export function useInViewport<T extends Element>(
  options: { rootMargin?: string; threshold?: number } = {},
): { ref: React.RefObject<T | null>; visible: boolean } {
  const { rootMargin = '200px', threshold = 0 } = options;
  const ref = useRef<T | null>(null);
  // 初始当作可见：首帧还没测量时先照常渲染，避免空白。
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setVisible(entry.isIntersecting);
        }
      },
      { rootMargin, threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [rootMargin, threshold]);

  return { ref, visible };
}

/** 页面被切到后台时也算不可见，省掉后台标签页的动画开销。 */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(
    () => typeof document === 'undefined' || !document.hidden,
  );

  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  return visible;
}
