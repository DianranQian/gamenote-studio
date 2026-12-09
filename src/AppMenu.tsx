import { useEffect, useState } from 'react';
import {
  FolderOpen,
  FolderPlus,
  Package,
  Info,
  Menu,
  RotateCcw,
  RotateCw,
  Scissors,
  ClipboardPaste,
  Copy,
  Save,
  Settings2,
  Sparkles,
  Download,
  ExternalLink,
  CheckSquare,
  PanelRight,
  LayoutTemplate,
  ListTree,
  ZoomIn,
  ZoomOut,
  Maximize,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  desktopAppInfo,
  desktopOpenExternal,
  type DesktopMenuCommand,
} from './lib/desktop';
import { useI18n } from './lib/i18n';

type MenuAction = 'home' | 'about';

type MenuItem = {
  label: string;
  icon: LucideIcon;
  command?: DesktopMenuCommand;
  action?: MenuAction;
  /** 只写按键本身，修饰键由组件按平台补。 */
  shortcut?: string;
};

type MenuGroup = {
  title: string;
  items: MenuItem[];
};

/**
 * 顶栏的应用菜单。
 *
 * Windows / Linux 的桌面版不再显示原生菜单栏，文件 / 编辑 / 视图 / 帮助
 * 统一收在这里；每一项最终仍调用页面里同一套命令处理函数。
 */
export function AppMenu({
  onCommand,
}: {
  onCommand: (command: DesktopMenuCommand) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [version, setVersion] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!aboutOpen) return;
    let cancelled = false;
    void desktopAppInfo().then((info) => {
      if (!cancelled && info?.version) setVersion(info.version);
    });
    return () => {
      cancelled = true;
    };
  }, [aboutOpen]);

  const isMac =
    typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgent);
  const mod = isMac ? '⌘' : 'Ctrl';
  const shortcut = (keys?: string) =>
    keys ? `${mod}+${keys}` : undefined;

  const groups: MenuGroup[] = [
    {
      title: t('文件'),
      items: [
        {
          label: t('新建项目'),
          icon: FolderPlus,
          command: 'file:new-project',
          shortcut: shortcut('N'),
        },
        {
          label: t('打开文件夹'),
          icon: FolderOpen,
          command: 'file:add-folder',
          shortcut: shortcut('O'),
        },
        {
          label: t('项目管理'),
          icon: Settings2,
          command: 'file:manager',
        },
        {
          label: t('保存'),
          icon: Save,
          command: 'file:save',
          shortcut: shortcut('S'),
        },
        {
          label: t('导出'),
          icon: Download,
          command: 'file:export',
          shortcut: shortcut('Shift+E'),
        },
      ],
    },
    {
      title: t('编辑'),
      items: [
        {
          label: t('撤销'),
          icon: RotateCcw,
          command: 'edit:undo',
          shortcut: shortcut('Z'),
        },
        {
          label: t('重做'),
          icon: RotateCw,
          command: 'edit:redo',
          shortcut: shortcut('Shift+Z'),
        },
        {
          label: t('剪切'),
          icon: Scissors,
          command: 'edit:cut',
          shortcut: shortcut('X'),
        },
        {
          label: t('复制'),
          icon: Copy,
          command: 'edit:copy',
          shortcut: shortcut('C'),
        },
        {
          label: t('粘贴'),
          icon: ClipboardPaste,
          command: 'edit:paste',
          shortcut: shortcut('V'),
        },
        {
          label: t('全选'),
          icon: CheckSquare,
          command: 'edit:select-all',
          shortcut: shortcut('A'),
        },
      ],
    },
    {
      title: t('视图'),
      items: [
        {
          label: t('画布面板'),
          icon: LayoutTemplate,
          command: 'view:canvas-panel',
        },
        {
          label: t('节点树'),
          icon: ListTree,
          command: 'view:node-tree',
        },
        {
          label: t('资源库'),
          icon: Package,
          command: 'view:project-panel',
        },
        {
          label: t('检查器'),
          icon: PanelRight,
          command: 'view:inspector',
        },
        {
          label: t('设置'),
          icon: Settings2,
          command: 'view:settings',
          shortcut: shortcut(','),
        },
        {
          label: t('放大画布'),
          icon: ZoomIn,
          command: 'view:zoom-in',
          shortcut: shortcut('+'),
        },
        {
          label: t('缩小画布'),
          icon: ZoomOut,
          command: 'view:zoom-out',
          shortcut: shortcut('-'),
        },
        {
          label: t('适应画布'),
          icon: Maximize,
          command: 'view:fit',
          shortcut: shortcut('0'),
        },
      ],
    },
    {
      title: t('帮助'),
      items: [
        {
          label: t('打开项目主页'),
          icon: ExternalLink,
          action: 'home',
        },
        {
          label: t('关于游戏手记'),
          icon: Info,
          action: 'about',
        },
      ],
    },
  ];

  const run = (item: MenuItem) => {
    setOpen(false);
    if (item.command) {
      onCommand(item.command);
      return;
    }
    if (item.action === 'home') {
      const url = 'https://github.com/DianranQian/gamenote-studio';
      void desktopOpenExternal(url).then((handled) => {
        // 浏览器里没有桌面桥接，退回普通新标签页。
        if (!handled) window.open(url, '_blank', 'noopener');
      });
      return;
    }
    if (item.action === 'about') setAboutOpen(true);
  };

  return (
    <div className="app-menu">
      <button
        className={`icon-button app-menu-button ${open ? 'active' : ''}`}
        onClick={() => setOpen((value) => !value)}
        title={t('应用菜单')}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Menu size={16} />
      </button>

      {open && (
        <>
          <div className="canvas-menu-backdrop" onClick={() => setOpen(false)} />
          <div
            className="canvas-menu app-menu-panel"
            role="menu"
            aria-label={t('应用菜单')}
            // 点菜单时别把焦点从正在编辑的输入框抢走，编辑命令才能作用在原文上。
            onMouseDown={(event) => event.preventDefault()}
          >
            {groups.map((group) => (
              <div className="app-menu-group" key={group.title}>
                <span className="app-menu-group-title">{group.title}</span>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      className="app-menu-item"
                      role="menuitem"
                      onClick={() => run(item)}
                    >
                      <Icon size={13} className="app-menu-icon" />
                      <span>{item.label}</span>
                      {item.shortcut && <kbd>{item.shortcut}</kbd>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      )}

      {aboutOpen && (
        <div
          className="manager-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAboutOpen(false);
          }}
        >
          <section
            className="about-card"
            role="dialog"
            aria-label={t('关于游戏手记')}
          >
            <span className="about-mark">
              <Sparkles size={22} />
            </span>
            <strong>游戏手记 · GameNote Studio</strong>
            {version && <span className="about-version">v{version}</span>}
            <p>{t('本地优先的游戏 / 软件设计工作台。')}</p>
            <button
              className="primary-button"
              onClick={() => setAboutOpen(false)}
            >
              {t('关闭')}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
