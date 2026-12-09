import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { NODE_LABELS, type AppNode } from './types';
import { useI18n } from './lib/i18n';
import {
  aiConfigReady,
  aiErrorMessage,
  requestAiProposal,
  type AiConfig,
  type AiProposal,
} from './lib/ai';
import { diffLines, diffStats } from './lib/diff';
import {
  contentFormatForNode,
  markdownBodyKeyFor,
} from './lib/node-files';

type ItemRecord = Record<string, unknown> & { id: string };

type ItemChange = {
  kind: 'add' | 'remove' | 'change';
  id: string;
  label: string;
};

type AiDraftPanelProps = {
  /** 带当前草稿数据的节点；绝不直接写回画布。 */
  node: AppNode;
  config: AiConfig;
  onClose: () => void;
  /** 把完整提案放进编辑器草稿。 */
  onApply: (proposal: AiProposal) => void;
  /** 只把选中的结构化条目合并进草稿。 */
  onApplyItems?: (data: Record<string, unknown>) => void;
  /** 结构化编辑器已知的条目字段名，例如 steps / sections。 */
  itemsKey?: string;
  itemLabel?: (item: Record<string, unknown>) => string;
};

function contentText(node: AppNode): string {
  const format = contentFormatForNode(node);
  if (format !== 'json') {
    const key = markdownBodyKeyFor(node) ?? 'body';
    const value = (node.data as Record<string, unknown>)[key];
    return typeof value === 'string' ? value : '';
  }
  return JSON.stringify(node.data, null, 2);
}

function asItems(value: unknown): ItemRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is ItemRecord =>
      Boolean(item) &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      typeof (item as ItemRecord).id === 'string',
  );
}

function detectItemsKey(
  data: Record<string, unknown>,
  preferred?: string,
): string | null {
  if (preferred) return preferred;
  for (const [key, value] of Object.entries(data)) {
    if (asItems(value).length) return key;
  }
  return null;
}

function defaultItemLabel(item: Record<string, unknown>): string {
  for (const key of ['label', 'name', 'title', 'speaker', 'path']) {
    const value = item[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return String(item.id);
}

function itemChanges(
  base: ItemRecord[],
  next: ItemRecord[],
  labelOf: (item: Record<string, unknown>) => string,
): ItemChange[] {
  const baseById = new Map(base.map((item) => [item.id, item]));
  const nextById = new Map(next.map((item) => [item.id, item]));
  const changes: ItemChange[] = [];
  for (const item of base) {
    const after = nextById.get(item.id);
    if (!after) {
      changes.push({
        kind: 'remove',
        id: item.id,
        label: labelOf(item),
      });
    } else if (JSON.stringify(item) !== JSON.stringify(after)) {
      changes.push({
        kind: 'change',
        id: item.id,
        label: labelOf(item),
      });
    }
  }
  for (const item of next) {
    if (!baseById.has(item.id)) {
      changes.push({
        kind: 'add',
        id: item.id,
        label: labelOf(item),
      });
    }
  }
  return changes;
}

/**
 * 编辑器里的 AI 抽屉：提案只写进当前草稿，不直接改节点。
 */
export function AiDraftPanel({
  node,
  config,
  onClose,
  onApply,
  onApplyItems,
  itemsKey,
  itemLabel,
}: AiDraftPanelProps) {
  const { t } = useI18n();
  const [instruction, setInstruction] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle',
  );
  const [proposal, setProposal] = useState<AiProposal | null>(null);
  const [baseText, setBaseText] = useState('');
  const [baseData, setBaseData] = useState<Record<string, unknown> | null>(
    null,
  );
  const [activeItemsKey, setActiveItemsKey] = useState<string | null>(null);
  const [changes, setChanges] = useState<ItemChange[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const labelOf = itemLabel ?? defaultItemLabel;

  const format = contentFormatForNode(node);
  const ready = aiConfigReady(config);
  const currentText = contentText(node);
  const stale = Boolean(proposal && !applied && currentText !== baseText);

  const lines = useMemo(
    () => (proposal ? diffLines(baseText, proposal.text) : []),
    [baseText, proposal],
  );
  const stats = useMemo(() => diffStats(lines), [lines]);
  const changed = Boolean(proposal && proposal.text !== baseText);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const generate = async () => {
    if (!instruction.trim() || !ready || !format) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 120000);
    setStatus('loading');
    setError('');
    setProposal(null);
    setBaseData(null);
    setChanges([]);
    setSelectedIds(new Set());
    setApplied(false);
    const snapshot = JSON.parse(JSON.stringify(node.data)) as Record<
      string,
      unknown
    >;
    try {
      const next = await requestAiProposal(
        config,
        node,
        instruction,
        controller.signal,
      );
      let key: string | null = null;
      let nextChanges: ItemChange[] = [];
      if (next.format === 'json' && next.data) {
        key = detectItemsKey(snapshot, itemsKey);
        if (key) {
          nextChanges = itemChanges(
            asItems(snapshot[key]),
            asItems(next.data[key]),
            labelOf,
          );
        }
      }
      setProposal(next);
      setBaseText(currentText);
      setBaseData(snapshot);
      setActiveItemsKey(key);
      setChanges(nextChanges);
      setSelectedIds(new Set(nextChanges.map((change) => change.id)));
      setStatus('ready');
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : 'AI_UNKNOWN';
      setError(aiErrorMessage(code, t));
      setStatus('error');
    } finally {
      window.clearTimeout(timer);
    }
  };

  const toggleChange = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applySelected = () => {
    if (!proposal?.data || !baseData || !activeItemsKey || !onApplyItems) {
      return;
    }
    const baseItems = asItems(baseData[activeItemsKey]);
    const nextItems = asItems(proposal.data[activeItemsKey]);
    const nextById = new Map(nextItems.map((item) => [item.id, item]));
    const baseIds = new Set(baseItems.map((item) => item.id));
    const changeById = new Map(changes.map((change) => [change.id, change]));
    const merged: ItemRecord[] = [];

    for (const item of baseItems) {
      const change = changeById.get(item.id);
      if (change?.kind === 'remove') {
        if (!selectedIds.has(item.id)) merged.push(item);
        continue;
      }
      if (change?.kind === 'change' && selectedIds.has(item.id)) {
        const after = nextById.get(item.id);
        if (after) {
          merged.push(after);
          continue;
        }
      }
      merged.push(item);
    }
    for (const item of nextItems) {
      if (!baseIds.has(item.id) && selectedIds.has(item.id)) {
        merged.push(item);
      }
    }

    onApplyItems({
      ...baseData,
      [activeItemsKey]: merged,
    });
    setApplied(true);
  };

  const applyAll = () => {
    if (!proposal || !changed || stale) return;
    onApply(proposal);
    setApplied(true);
  };

  const discard = () => {
    setProposal(null);
    setBaseText('');
    setBaseData(null);
    setActiveItemsKey(null);
    setChanges([]);
    setSelectedIds(new Set());
    setStatus('idle');
    setApplied(false);
  };

  const showItemChanges =
    Boolean(activeItemsKey) && changes.length > 0 && Boolean(onApplyItems);

  return (
    <section className="ai-panel ai-draft-panel" role="dialog" aria-label={t('AI 草稿')}>
      <header className="ai-head">
        <div className="ai-head-title">
          <span className="ai-mark">
            <Bot size={17} />
          </span>
          <div>
            <strong>{t('AI 草稿')}</strong>
            <small>
              {t(NODE_LABELS[node.type ?? 'text'] ?? '节点')} ·{' '}
              {format === 'json' ? t('结构节点') : t('文本节点')}
            </small>
          </div>
        </div>
        <button
          className="icon-button"
          onClick={onClose}
          title={t('关闭 AI 草稿')}
        >
          <X size={16} />
        </button>
      </header>

      <div className="ai-body">
        <p className="ai-draft-note">
          {t('AI 只把内容放进当前编辑器草稿；点保存才会写回节点。')}
        </p>

        {!ready && (
          <div className="ai-warning">
            <AlertTriangle size={15} />
            <span>
              {t('AI 服务未配置，请先在设置里填写服务地址和模型。')}
            </span>
          </div>
        )}

        <label className="ai-field">
          <span>{t('修改要求')}</span>
          <textarea
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder={t(
              '例如：补全这个流程的失败分支，并保持现有条目 id。',
            )}
            rows={4}
          />
        </label>

        <div className="ai-actions">
          <button
            className="primary-button"
            onClick={() => void generate()}
            disabled={!ready || !instruction.trim() || status === 'loading'}
          >
            {status === 'loading' ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Sparkles size={14} />
            )}
            {status === 'loading'
              ? t('正在生成…')
              : proposal
                ? t('重新生成')
                : t('生成修改提案')}
          </button>
          <span className="ai-hint">
            {t('节点内容会发送到你配置的接口，请确认服务可信。')}
          </span>
        </div>

        {error && (
          <div className="ai-error">
            <AlertTriangle size={14} />
            <span>{error}</span>
          </div>
        )}

        {applied && (
          <div className="ai-success">
            <Check size={14} />
            <span>
              {t('已放入编辑器草稿，保存前仍可继续手动修改。')}
            </span>
          </div>
        )}

        {proposal && (
          <section className="ai-proposal">
            <header className="ai-proposal-head">
              <strong>{t('修改提案')}</strong>
              <span className="ai-diff-stats">
                {showItemChanges ? (
                  <em className="add">
                    {t('{count} 项变动', { count: changes.length })}
                  </em>
                ) : (
                  <>
                    <em className="add">+{stats.added}</em>
                    <em className="remove">-{stats.removed}</em>
                  </>
                )}
              </span>
            </header>

            {stale ? (
              <div className="ai-warning">
                <AlertTriangle size={15} />
                <span>
                  {t('节点内容在生成后发生了变化，请重新生成提案。')}
                </span>
              </div>
            ) : null}

            {showItemChanges ? (
              <div className="ai-item-changes">
                {changes.map((change) => (
                  <label
                    key={`${change.kind}-${change.id}`}
                    className={`ai-item-change ${change.kind}`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(change.id)}
                      onChange={() => toggleChange(change.id)}
                      disabled={applied || stale}
                    />
                    <span className="ai-item-sign">
                      {change.kind === 'add'
                        ? '+'
                        : change.kind === 'remove'
                          ? '-'
                          : '~'}
                    </span>
                    <span className="ai-item-label">{change.label}</span>
                    <em>
                      {change.kind === 'add'
                        ? t('新增')
                        : change.kind === 'remove'
                          ? t('删除')
                          : t('修改')}
                    </em>
                  </label>
                ))}
              </div>
            ) : null}

            {changed ? (
              proposal.format === 'json' && showItemChanges ? (
                <details className="ai-diff-details">
                  <summary>{t('查看完整 JSON 差异')}</summary>
                  <div className="ai-diff">
                    {lines.map((line, index) => (
                      <div
                        key={`${line.kind}-${index}`}
                        className={`ai-diff-line ${line.kind}`}
                      >
                        <span className="ai-diff-gutter">
                          {line.kind === 'add'
                            ? line.newLine
                            : (line.oldLine ?? '')}
                        </span>
                        <span className="ai-diff-sign">
                          {line.kind === 'add'
                            ? '+'
                            : line.kind === 'remove'
                              ? '-'
                              : ' '}
                        </span>
                        <span className="ai-diff-text">{line.text || ' '}</span>
                      </div>
                    ))}
                  </div>
                </details>
              ) : (
                <div
                  className="ai-diff"
                  role="region"
                  aria-label={t('修改提案')}
                >
                  {lines.map((line, index) => (
                    <div
                      key={`${line.kind}-${index}`}
                      className={`ai-diff-line ${line.kind}`}
                    >
                      <span className="ai-diff-gutter">
                        {line.kind === 'add'
                          ? line.newLine
                          : (line.oldLine ?? '')}
                      </span>
                      <span className="ai-diff-sign">
                        {line.kind === 'add'
                          ? '+'
                          : line.kind === 'remove'
                            ? '-'
                            : ' '}
                      </span>
                      <span className="ai-diff-text">{line.text || ' '}</span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <p className="ai-no-change">{t('内容没有变化。')}</p>
            )}

            <div className="ai-proposal-actions">
              {showItemChanges && (
                <button
                  className="ghost-button"
                  onClick={applySelected}
                  disabled={
                    applied || stale || selectedIds.size === 0
                  }
                >
                  <Check size={14} />
                  {t('应用选中条目（{count}）', {
                    count: selectedIds.size,
                  })}
                </button>
              )}
              <button
                className="primary-button"
                onClick={applyAll}
                disabled={!changed || applied || stale}
              >
                <Check size={14} />
                {applied ? t('已放入草稿') : t('放入草稿')}
              </button>
              {applied ? (
                <button className="ghost-button" onClick={onClose}>
                  {t('关闭')}
                </button>
              ) : (
                <button className="ghost-button" onClick={discard}>
                  {t('放弃')}
                </button>
              )}
            </div>
            {showItemChanges ? (
              <p className="ai-draft-note">
                {t('只应用选中的条目；标题等节点级字段保持不变。')}
              </p>
            ) : null}
          </section>
        )}
      </div>

      <footer className="ai-foot">
        {t('AI 不会直接保存节点，也不会绕过编辑器的校验。')}
      </footer>
    </section>
  );
}
