import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  NODE_BY_KIND,
  NODE_CATALOG,
  NODE_CATEGORIES,
  type NodeCatalogItem,
} from './node-catalog';
import type { NodeKind } from './types';
import { NODE_DRAG_MIME } from './node-catalog';
import { useI18n } from './lib/i18n';
import { packText } from './lib/node-packs';
import { useNodePacks } from './node-pack-store';
import { resolvePackIcon } from './lib/pack-icons';

type Filter = (typeof NODE_CATEGORIES)[number]['id'] | 'packs';

type Props = {
  open: boolean;
  activeKind: NodeKind | null;
  activePackKey: string | null;
  recentKinds: NodeKind[];
  onPick: (kind: NodeKind) => void;
  onPickPack: (packId: string, kind: string) => void;
  onClose: () => void;
  /** docked 是左侧常驻面板；popup 是右键在画布上弹出的快速新建面板。 */
  variant?: 'docked' | 'popup';
  position?: { x: number; y: number } | null;
};

export function NodeLibrary({
  open,
  activeKind,
  activePackKey,
  recentKinds,
  onPick,
  onPickPack,
  onClose,
  variant = 'docked',
  position,
}: Props) {
  const { t, lang } = useI18n();
  const { packs } = useNodePacks();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const items = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const recent = recentKinds
      .map((kind) => NODE_BY_KIND.get(kind))
      .filter((item): item is NodeCatalogItem => Boolean(item));

    const source =
      filter === 'recent'
        ? recent
        : filter === 'all'
          ? NODE_CATALOG
          : NODE_CATALOG.filter((item) => item.category === filter);

    if (!keyword) return source;
    return source.filter((item) =>
      [
        item.label,
        t(item.label),
        item.shortLabel,
        t(item.shortLabel),
        item.description,
        t(item.description),
        item.kind,
      ]
        .join(' ')
        .toLowerCase()
        .includes(keyword),
    );
  }, [filter, query, recentKinds, t]);

  const packItems = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return packs.flatMap((pack) =>
      pack.nodes.map((definition) => {
        const name = packText(definition.name, lang) || definition.kind;
        const description =
          packText(pack.description, lang) ||
          t('{count} 个字段', { count: definition.fields.length });
        return {
          key: `${pack.id}:${definition.kind}`,
          packId: pack.id,
          kind: definition.kind,
          label: name,
          description,
          icon: resolvePackIcon(definition.icon),
          accent: '#8b7cc4',
          search: [
            name,
            definition.kind,
            pack.id,
            packText(pack.name, lang),
            packText(pack.description, lang),
            ...definition.fields.map((field) => packText(field.label, lang)),
          ]
            .join(' ')
            .toLowerCase(),
        };
      }),
    ).filter((item) => !keyword || item.search.includes(keyword));
  }, [lang, packs, query, t]);

  const tabs = useMemo(
    () =>
      packs.length > 0
        ? [...NODE_CATEGORIES, { id: 'packs' as const, label: '节点包' }]
        : NODE_CATEGORIES,
    [packs.length],
  );

  const visiblePackItems =
    filter === 'all' || filter === 'packs' ? packItems : [];

  if (!open) return null;

  const popup = variant === 'popup';
  const style =
    popup && position
      ? {
          left: Math.max(12, Math.min(position.x, window.innerWidth - 334)),
          top: Math.max(12, Math.min(position.y, window.innerHeight - 540)),
        }
      : undefined;

  const panel = (
    <aside
      className={`node-library ${popup ? 'node-library-popup' : ''}`.trim()}
      style={style}
      aria-label={popup ? t('新建节点') : t('节点库')}
    >
      <header className="node-library-head">
        <div>
          <strong>{popup ? t('新建节点') : t('节点库')}</strong>
          <span>
            {NODE_CATALOG.length + packItems.length} {t('种节点')}
          </span>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          title={t('关闭节点库（Esc）')}
        >
          <X size={15} />
        </button>
      </header>

      <label className="node-library-search">
        <Search size={14} />
        <input
          value={query}
          placeholder={t('搜索节点，如 角色、接口、状态')}
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            title={t('清空搜索')}
          >
            <X size={12} />
          </button>
        )}
      </label>

      <div className="node-library-tabs" role="tablist">
        {tabs.map((category) => (
          <button
            type="button"
            role="tab"
            aria-selected={filter === category.id}
            key={category.id}
            className={`node-library-tab ${
              filter === category.id ? 'active' : ''
            }`}
            onClick={() => setFilter(category.id)}
          >
            {t(category.label)}
          </button>
        ))}
      </div>

      <div className="node-library-list">
        {items.length === 0 && visiblePackItems.length === 0 && (
          <p className="node-library-empty">
            {t('没有匹配的节点，换个关键词试试。')}
          </p>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.kind}
              className={`node-library-item ${
                activeKind === item.kind ? 'active' : ''
              }`}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData(NODE_DRAG_MIME, item.kind);
                event.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => onPick(item.kind)}
              title={`${t(item.description)} (${item.shortcut})`}
            >
              <span
                className="node-library-icon"
                style={{ ['--node-accent' as string]: item.accent }}
              >
                <Icon size={17} />
              </span>
              <span className="node-library-text">
                <strong>
                  {t(item.label)}
                  <kbd>{item.shortcut}</kbd>
                </strong>
                <small>{t(item.description)}</small>
              </span>
            </button>
          );
        })}
        {visiblePackItems.length > 0 && (
          <div className="node-library-group">{t('节点包')}</div>
        )}
        {visiblePackItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.key}
              className={`node-library-item node-library-pack-item ${
                activePackKey === item.key ? 'active' : ''
              }`}
              onClick={() => onPickPack(item.packId, item.kind)}
              title={item.description}
            >
              <span
                className="node-library-icon"
                style={{ ['--node-accent' as string]: item.accent }}
              >
                <Icon size={17} />
              </span>
              <span className="node-library-text">
                <strong>
                  {item.label}
                  <kbd>{t('包')}</kbd>
                </strong>
                <small>{item.description}</small>
              </span>
            </button>
          );
        })}
      </div>

      <footer className="node-library-foot">
        {popup
          ? t('点选后直接放在右键位置。')
          : t('点选节点后，到画布上点击放置。')}
      </footer>
    </aside>
  );

  if (!popup) return panel;

  return (
    <>
      <div className="node-library-scrim" onPointerDown={onClose} />
      {panel}
    </>
  );
}
