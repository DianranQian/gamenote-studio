import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Loader2,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { NODE_LABELS, type AppNode } from './types';
import { useI18n } from './lib/i18n';
import {
  aiConfigReady,
  requestAiProposal,
  type AiConfig,
  type AiProposal,
} from './lib/ai';
import { diffLines, diffStats } from './lib/diff';
import {
  contentFormatForNode,
  markdownBodyKeyFor,
} from './lib/node-files';

type AiAssistantProps = {
  node: AppNode | null;
  config: AiConfig;
  onClose: () => void;
  onOpenSettings: () => void;
  onApply: (id: string, proposal: AiProposal) => boolean;
};

function nodeTitle(node: AppNode, fallback: string): string {
  const data = node.data as Record<string, unknown>;
  const candidate = data.title ?? data.label ?? data.name ?? data.alt;
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim();
  }
  if (typeof data.text === 'string' && data.text.trim()) {
    return data.text.trim().slice(0, 24);
  }
  return fallback;
}

function originalContent(node: AppNode): string {
  const format = contentFormatForNode(node);
  if (format === 'md') {
    const key = markdownBodyKeyFor(node) ?? 'body';
    const value = (node.data as Record<string, unknown>)[key];
    return typeof value === 'string' ? value : '';
  }
  return JSON.stringify(node.data, null, 2);
}

function errorMessage(code: string, t: (zh: string, vars?: Record<string, string | number>) => string): string {
  if (code === 'AI_NOT_CONFIGURED') {
    return t('AI 服务未配置，请先在设置里填写服务地址和模型。');
  }
  if (code === 'AI_UNSUPPORTED_NODE') {
    return t('这个节点类型暂不支持 AI 修改。');
  }
  if (code === 'AI_CONTENT_TOO_LARGE') {
    return t('节点内容太大，暂不支持 AI 修改。');
  }
  if (code === 'AI_INVALID_JSON') {
    return t('模型返回的不是有效 JSON，请重试。');
  }
  if (code === 'AI_EMPTY') {
    return t('模型没有返回内容。');
  }
  if (code === 'AI_ABORTED') {
    return t('请求超时或已取消。');
  }
  if (code === 'AI_NETWORK') {
    return t('无法连接到 AI 服务，请检查地址、代理或服务是否启动。');
  }
  if (code.startsWith('AI_HTTP ')) {
    return `${t('请求失败')}：${code.slice(8)}`;
  }
  return t('AI 请求失败。');
}

export function AiAssistant({
  node,
  config,
  onClose,
  onOpenSettings,
  onApply,
}: AiAssistantProps) {
  const { t } = useI18n();
  const [instruction, setInstruction] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle',
  );
  const [proposal, setProposal] = useState<AiProposal | null>(null);
  const [baseText, setBaseText] = useState('');
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    setInstruction('');
    setStatus('idle');
    setProposal(null);
    setBaseText('');
    setError('');
    setApplied(false);
    abortRef.current?.abort();
  }, [node?.id]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const format = node ? contentFormatForNode(node) : null;
  const ready = aiConfigReady(config);
  const currentText = node ? originalContent(node) : '';
  const stale = Boolean(
    proposal && !applied && currentText !== baseText,
  );

  const lines = useMemo(
    () => (proposal ? diffLines(baseText, proposal.text) : []),
    [proposal, baseText],
  );
  const stats = useMemo(() => diffStats(lines), [lines]);
  const changed = Boolean(proposal && proposal.text !== baseText);

  const generate = async () => {
    if (!node || !instruction.trim() || !ready || !format) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 120000);
    setStatus('loading');
    setError('');
    setProposal(null);
    setApplied(false);
    try {
      const next = await requestAiProposal(
        config,
        node,
        instruction,
        controller.signal,
      );
      setProposal(next);
      setBaseText(currentText);
      setStatus('ready');
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : 'AI_UNKNOWN';
      setError(errorMessage(code, t));
      setStatus('error');
    } finally {
      window.clearTimeout(timer);
    }
  };

  const apply = () => {
    if (!node || !proposal || !changed || stale) return;
    if (onApply(node.id, proposal)) setApplied(true);
  };

  return (
    <div
      className="ai-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="ai-panel"
        role="dialog"
        aria-label={t('AI 助手')}
      >
        <header className="ai-head">
          <div className="ai-head-title">
            <span className="ai-mark">
              <Bot size={17} />
            </span>
            <div>
              <strong>{t('AI 助手')}</strong>
              <small>
                {node
                  ? `${t(NODE_LABELS[node.type ?? 'text'] ?? '节点')} · ${nodeTitle(
                      node,
                      t('未命名'),
                    )}`
                  : t('读取节点内容，生成修改提案，确认后写回。')}
              </small>
            </div>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            title={t('关闭 AI 助手')}
          >
            <X size={16} />
          </button>
        </header>

        <div className="ai-body">
          {!node ? (
            <div className="ai-empty">
              <Bot size={28} />
              <strong>{t('先在画布上选中一个节点')}</strong>
              <p>{t('支持文本、便签、Markdown 和结构化设计节点。')}</p>
            </div>
          ) : !format ? (
            <div className="ai-empty">
              <AlertTriangle size={26} />
              <strong>{t('这个节点类型暂不支持 AI 修改。')}</strong>
              <p>{t('媒体、画布和分组节点请直接编辑属性。')}</p>
            </div>
          ) : (
            <>
              <div className="ai-target">
                <span className="ai-target-badge">
                  {format === 'json' ? t('结构节点') : t('文本节点')}
                </span>
                <div>
                  <strong>
                    {nodeTitle(node, t(NODE_LABELS[node.type ?? 'text'] ?? '节点'))}
                  </strong>
                  <small>
                    {format === 'json'
                      ? t('模型会返回完整 JSON，确认后整体替换节点数据。')
                      : t('只修改正文，标题保留。')}
                  </small>
                </div>
              </div>

              {!ready && (
                <div className="ai-warning">
                  <AlertTriangle size={15} />
                  <span>
                    {t('AI 服务未配置，请先在设置里填写服务地址和模型。')}
                  </span>
                  <button className="ghost-button" onClick={onOpenSettings}>
                    <Settings2 size={13} />
                    {t('前往设置')}
                  </button>
                </div>
              )}

              <label className="ai-field">
                <span>{t('修改要求')}</span>
                <textarea
                  value={instruction}
                  onChange={(event) => setInstruction(event.target.value)}
                  placeholder={t(
                    '例如：压缩成三条要点，保留原有语气和专有名词。',
                  )}
                  rows={4}
                />
              </label>

              <div className="ai-actions">
                <button
                  className="primary-button"
                  onClick={() => void generate()}
                  disabled={
                    !ready || !instruction.trim() || status === 'loading'
                  }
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
                  <span>{t('AI 修改已应用，可在需要时撤销。')}</span>
                </div>
              )}

              {proposal && (
                <section className="ai-proposal">
                  <header className="ai-proposal-head">
                    <strong>{t('修改提案')}</strong>
                    <span className="ai-diff-stats">
                      <em className="add">+{stats.added}</em>
                      <em className="remove">-{stats.removed}</em>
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

                  {changed ? (
                    <div className="ai-diff" role="region" aria-label={t('修改提案')}>
                      {lines.map((line, index) => (
                        <div
                          key={`${line.kind}-${index}`}
                          className={`ai-diff-line ${line.kind}`}
                        >
                          <span className="ai-diff-gutter">
                            {line.kind === 'add'
                              ? line.newLine
                              : line.oldLine ?? ''}
                          </span>
                          <span className="ai-diff-sign">
                            {line.kind === 'add'
                              ? '+'
                              : line.kind === 'remove'
                                ? '-'
                                : ' '}
                          </span>
                          <span className="ai-diff-text">
                            {line.text || ' '}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="ai-no-change">{t('内容没有变化。')}</p>
                  )}

                  <div className="ai-proposal-actions">
                    <button
                      className="primary-button"
                      onClick={apply}
                      disabled={!changed || applied || stale}
                    >
                      <Check size={14} />
                      {applied ? t('已应用') : t('应用修改')}
                    </button>
                    <button
                      className="ghost-button"
                      onClick={() => {
                        setProposal(null);
                        setBaseText('');
                        setStatus('idle');
                        setApplied(false);
                      }}
                    >
                      {t('放弃')}
                    </button>
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        <footer className="ai-foot">
          {t(
            'API Key 只保存在本机 localStorage，不写进项目。修改会写入节点内容，不直接改动原始文档。',
          )}
        </footer>
      </section>
    </div>
  );
}
