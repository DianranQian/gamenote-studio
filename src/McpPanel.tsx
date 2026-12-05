import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Cable,
  Check,
  Copy,
  FileJson,
  FolderOpen,
  Loader2,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { useI18n } from './lib/i18n';

export type McpSyncStatus =
  | 'off'
  | 'idle'
  | 'reading'
  | 'writing'
  | 'conflict'
  | 'error'
  | 'noproject';

type ClientId = 'claude' | 'cursor' | 'vscode';

type McpPanelProps = {
  projectName: string;
  projectPath: string;
  onChangeProjectPath: (value: string) => void;
  serverPath: string;
  onChangeServerPath: (value: string) => void;
  canvasPath: string;
  autoSync: boolean;
  onToggleAutoSync: (next: boolean) => void;
  status: McpSyncStatus;
  lastSyncAt: string;
  pending: boolean;
  busy: boolean;
  onReload: () => void;
  onWrite: () => void;
  onDismiss: () => void;
  onClose: () => void;
};

const CLIENTS: { id: ClientId; label: string }[] = [
  { id: 'claude', label: 'Claude Desktop' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'vscode', label: 'VS Code' },
];

const TOOL_NAMES = [
  'read_canvas',
  'read_node',
  'create_node',
  'draw_design',
  'connect_nodes',
  'update_node',
  'delete_node',
  'list_node_types',
];

function clientConfig(
  client: ClientId,
  serverPath: string,
  projectPath: string,
): string {
  const server = serverPath.trim() || '<gamenote-studio>/mcp/server.ts';
  const project = projectPath.trim() || '<项目文件夹>';
  if (client === 'vscode') {
    return JSON.stringify(
      {
        servers: {
          gamenote: {
            type: 'stdio',
            command: 'node',
            args: [server, project],
          },
        },
      },
      null,
      2,
    );
  }
  return JSON.stringify(
    {
      mcpServers: {
        gamenote: {
          command: 'node',
          args: [server, project],
        },
      },
    },
    null,
    2,
  );
}

function describeStatus(
  status: McpSyncStatus,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  switch (status) {
    case 'off':
      return t('实时同步已关闭');
    case 'reading':
      return t('正在从磁盘读取…');
    case 'writing':
      return t('正在写入磁盘…');
    case 'conflict':
      return t('磁盘和编辑器都有改动');
    case 'error':
      return t('同步遇到问题');
    case 'noproject':
      return t('先接入项目文件夹');
    default:
      return t('等待智能体写入');
  }
}

/**
 * MCP 协作面板：告诉用户怎么把外部智能体接上，并控制磁盘 ↔ 草稿的同步。
 */
export function McpPanel({
  projectName,
  projectPath,
  onChangeProjectPath,
  serverPath,
  onChangeServerPath,
  canvasPath,
  autoSync,
  onToggleAutoSync,
  status,
  lastSyncAt,
  pending,
  busy,
  onReload,
  onWrite,
  onDismiss,
  onClose,
}: McpPanelProps) {
  const { t } = useI18n();
  const [client, setClient] = useState<ClientId>('claude');
  const [copied, setCopied] = useState<'config' | 'prompt' | null>(null);
  const [advanced, setAdvanced] = useState(false);

  const config = useMemo(
    () => clientConfig(client, serverPath, projectPath),
    [client, projectPath, serverPath],
  );

  const prompt = useMemo(
    () =>
      [
        t('请先读取本项目 {path}，理解已有设计。', { path: canvasPath }),
        t(
          '然后调用 gamenote MCP 的 draw_design，一次画完节点和连线：节点用合适的类型，连线写清关系。',
        ),
        t('不要删除我没有要求删除的节点；完成后告诉我新增了哪些节点和连线。'),
      ].join('\n'),
    [canvasPath, t],
  );

  const copy = async (kind: 'config' | 'prompt') => {
    const text = kind === 'config' ? config : prompt;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div
      className="settings-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="settings-panel mcp-panel" role="dialog" aria-label={t('MCP 协作')}>
        <header className="settings-head">
          <div>
            <strong>
              <Cable size={16} />
              {t('MCP 协作')}
            </strong>
            <span>
              {t('让 Claude、Cursor、VS Code 里的智能体直接画节点和连线。')}
            </span>
          </div>
          <button className="icon-button" onClick={onClose} title={t('关闭 MCP 协作')}>
            <X size={16} />
          </button>
        </header>

        <div className="settings-body mcp-body">
          <section className="setting-section">
            <header className="setting-section-head">
              <FileJson size={15} />
              <div>
                <strong>{t('磁盘同步')}</strong>
                <small>
                  {projectName
                    ? t('当前项目：{name} · {path}', {
                        name: projectName,
                        path: canvasPath,
                      })
                    : t('还没有接入项目文件夹，只能查看 MCP 配置。')}
                </small>
              </div>
            </header>

            <div className={`mcp-status ${status}`}>
              <span className="mcp-status-dot" aria-hidden />
              <div>
                <strong>{describeStatus(status, t)}</strong>
                <small>
                  {lastSyncAt
                    ? t('最近同步：{time}', { time: lastSyncAt })
                    : t('还没有同步记录')}
                </small>
              </div>
              {pending && (
                <div className="mcp-status-actions">
                  <button className="primary-button" onClick={onReload} disabled={busy}>
                    {t('载入磁盘版本')}
                  </button>
                  <button className="ghost-button" onClick={onDismiss} disabled={busy}>
                    {t('保留我的改动')}
                  </button>
                </div>
              )}
            </div>

            <label className="mcp-toggle">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(event) => onToggleAutoSync(event.target.checked)}
              />
              <span>
                <strong>{t('实时同步')}</strong>
                <small>
                  {t(
                    '开启后，编辑器安静 1.5 秒自动写回项目文件；外部智能体改文件时自动载入。',
                  )}
                </small>
              </span>
            </label>

            <div className="mcp-actions">
              <button className="ghost-button" onClick={onReload} disabled={busy || !projectName}>
                <RefreshCw size={14} className={busy && status === 'reading' ? 'spin' : ''} />
                {t('从磁盘载入')}
              </button>
              <button className="ghost-button" onClick={onWrite} disabled={busy || !projectName}>
                {busy && status === 'writing' ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <Save size={14} />
                )}
                {t('立即写入磁盘')}
              </button>
            </div>

            <p className="mcp-note">
              {t(
                '智能体写的是项目里的 canvas.gnote.json。两边同时编辑会冲突：这里只在编辑器没有未保存改动时自动载入。',
              )}
            </p>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Bot size={15} />
              <div>
                <strong>{t('接入智能体')}</strong>
                <small>
                  {t('在 MCP 客户端里加一段配置；模型就会看到游戏手记的工具。')}
                </small>
              </div>
            </header>

            <label className="mcp-field">
              <span>{t('游戏手记源码目录')}</span>
              <input
                value={serverPath}
                onChange={(event) => onChangeServerPath(event.target.value)}
                placeholder="/path/to/gamenote-studio"
                spellCheck={false}
              />
            </label>
            <label className="mcp-field">
              <span>{t('项目文件夹')}</span>
              <input
                value={projectPath}
                onChange={(event) => onChangeProjectPath(event.target.value)}
                placeholder="/path/to/your-project"
                spellCheck={false}
              />
            </label>

            <div className="setting-segment mcp-clients">
              {CLIENTS.map((item) => (
                <button
                  key={item.id}
                  className={client === item.id ? 'active' : ''}
                  onClick={() => setClient(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mcp-code">
              <pre>{config}</pre>
              <button className="ghost-button mcp-copy" onClick={() => void copy('config')}>
                {copied === 'config' ? <Check size={13} /> : <Copy size={13} />}
                {copied === 'config' ? t('已复制') : t('复制配置')}
              </button>
            </div>

            <p className="mcp-note">
              {t('配置里的路径要换成你电脑上的绝对路径；Windows 请使用双反斜杠。')}
            </p>

            <details
              className="mcp-advanced"
              open={advanced}
              onToggle={(event) => setAdvanced((event.target as HTMLDetailsElement).open)}
            >
              <summary>
                <Settings2 size={13} />
                {t('可用工具')}
              </summary>
              <div className="mcp-tools">
                {TOOL_NAMES.map((name) => (
                  <code key={name}>{name}</code>
                ))}
              </div>
              <p className="mcp-note">
                {t('智能体通常先 read_canvas，再用 draw_design 一次画出整张设计。')}
              </p>
            </details>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Sparkles size={15} />
              <div>
                <strong>{t('给智能体的一句话')}</strong>
                <small>{t('把这段连同设计需求一起发给它。')}</small>
              </div>
            </header>
            <div className="mcp-code">
              <pre className="mcp-prompt">{prompt}</pre>
              <button className="ghost-button mcp-copy" onClick={() => void copy('prompt')}>
                {copied === 'prompt' ? <Check size={13} /> : <Copy size={13} />}
                {copied === 'prompt' ? t('已复制') : t('复制提示')}
              </button>
            </div>
          </section>

          <section className="mcp-safety">
            <AlertTriangle size={14} />
            <div>
              <strong>{t('边界')}</strong>
              <p>
                {t(
                  'MCP 只碰项目目录里的画布和 nodes/ 内容文件；不会读取网络、不会上传数据，也不会绕过编辑器的校验。',
                )}
              </p>
            </div>
          </section>

          <footer className="mcp-foot">
            <FolderOpen size={13} />
            {t('如果智能体没有写权限，先确认它启动时拿到的是同一个项目文件夹。')}
          </footer>
        </div>
      </section>
    </div>
  );
}
