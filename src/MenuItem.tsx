import type { ReactNode } from 'react';
import { Check, ChevronRight } from 'lucide-react';

/**
 * 下拉菜单里的一行。
 *
 * 颜色语义只由两个属性决定：
 * - isActive：开启 / 选中，用中性底色 + 勾选，绝不用红色；
 * - isDanger：真正不可逆的操作（清空、删除），才用红色文字与浅红悬停底。
 */
export type MenuItemProps = {
  /** 左侧图标；尺寸由 CSS 统一成 14px，保证文字基线对齐。 */
  icon?: ReactNode;
  label: ReactNode;
  /** 危险操作：红色文字，悬停时浅红底。 */
  isDanger?: boolean;
  /** 当前开启 / 选中：中性底色，右侧显示勾选。 */
  isActive?: boolean;
  /** 右侧状态文字，例如「开 / 关」；有它时不再显示勾选。 */
  state?: ReactNode;
  /** 右侧 `›` 箭头，表示悬停后展开下一级菜单。 */
  hasSubmenu?: boolean;
  disabled?: boolean;
  title?: string;
  onClick?: () => void;
};

export function MenuItem({
  icon,
  label,
  isDanger = false,
  isActive = false,
  state,
  hasSubmenu = false,
  disabled = false,
  title,
  onClick,
}: MenuItemProps) {
  const className = [
    'more-item',
    isDanger ? 'is-danger' : '',
    isActive ? 'active' : '',
    hasSubmenu ? 'has-submenu' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      role="menuitem"
      className={className}
      disabled={disabled}
      title={title}
      aria-haspopup={hasSubmenu ? 'menu' : undefined}
      onClick={onClick}
    >
      {icon !== undefined && <span className="more-item-icon">{icon}</span>}
      <span className="more-item-label">{label}</span>
      {state !== undefined && <em className="more-item-state">{state}</em>}
      {hasSubmenu && (
        <ChevronRight className="more-item-chevron" size={13} aria-hidden />
      )}
      {isActive && state === undefined && !hasSubmenu && (
        <Check className="more-item-check" size={13} aria-hidden />
      )}
    </button>
  );
}
