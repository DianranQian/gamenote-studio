import { createElement } from 'react';
import { resolvePackIcon } from './lib/pack-icons';

/** 渲染包图标；用 createElement 避免在渲染期把函数结果当成新组件。 */
export function PackIcon({
  name,
  size = 16,
  className,
}: {
  name?: string;
  size?: number;
  className?: string;
}) {
  return createElement(resolvePackIcon(name), { size, className });
}
