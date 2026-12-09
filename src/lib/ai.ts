/* ------------------------------------------------------------------ */
/* AI 助手：本地配置、请求与提案解析                                     */
/*                                                                     */
/* 只支持两种协议：                                                     */
/*   - Ollama        POST /api/chat                                    */
/*   - OpenAI 兼容   POST /v1/chat/completions                         */
/*                                                                     */
/* API Key 只存在本机 localStorage，不写进项目文件。                     */
/* ------------------------------------------------------------------ */

import type { AppNode } from '../types';
import {
  contentFormatForNode,
  markdownBodyKeyFor,
  type NodeContentFormat,
} from './node-files';

export type AiProvider = 'ollama' | 'openai';

export type AiConfig = {
  provider: AiProvider;
  baseUrl: string;
  model: string;
  apiKey: string;
  temperature: number;
};

export type AiProposal = {
  format: NodeContentFormat;
  /** 展示与 diff 用的完整文本。 */
  text: string;
  /** 结构化节点解析后的数据。 */
  data?: Record<string, unknown>;
  model: string;
};

export type Translate = (
  zh: string,
  vars?: Record<string, string | number>,
) => string;

/** 把 AI 请求的错误码转成用户能看懂的一句话。 */
export function aiErrorMessage(code: string, t: Translate): string {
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

export const AI_STORAGE_KEY = 'gamenote-studio.ai';

export const OLLAMA_DEFAULT_URL = 'http://127.0.0.1:11434';
export const OPENAI_DEFAULT_URL = 'https://api.openai.com/v1';

export const DEFAULT_AI_CONFIG: AiConfig = {
  provider: 'ollama',
  baseUrl: OLLAMA_DEFAULT_URL,
  model: 'llama3.1',
  apiKey: '',
  temperature: 0.4,
};

const MAX_CONTENT_CHARS = 80_000;

function clampTemperature(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AI_CONFIG.temperature;
  return Math.min(1, Math.max(0, value));
}

export function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(AI_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AiConfig>;
    return {
      provider: parsed.provider === 'openai' ? 'openai' : 'ollama',
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim()
          : DEFAULT_AI_CONFIG.baseUrl,
      model:
        typeof parsed.model === 'string'
          ? parsed.model.trim()
          : DEFAULT_AI_CONFIG.model,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      temperature: clampTemperature(Number(parsed.temperature)),
    };
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAiConfig(config: AiConfig): void {
  try {
    localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // 存不下也不影响本次使用。
  }
}

export function aiConfigReady(config: AiConfig): boolean {
  return Boolean(config.baseUrl.trim() && config.model.trim());
}

function trimBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

function openAiUrl(baseUrl: string, path: string): string {
  let base = trimBaseUrl(baseUrl);
  if (!/\/v\d+$/i.test(base)) base = `${base}/v1`;
  return `${base}${path}`;
}

function ollamaUrl(baseUrl: string, path: string): string {
  return `${trimBaseUrl(baseUrl)}${path}`;
}

async function readErrorMessage(response: Response): Promise<string> {
  const text = await response.text().catch(() => '');
  if (!text) return `HTTP ${response.status}`;
  try {
    const parsed = JSON.parse(text) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error && typeof parsed.error.message === 'string') {
      return parsed.error.message;
    }
    if (typeof parsed.message === 'string') return parsed.message;
  } catch {
    // 不是 JSON，直接截断原文。
  }
  return text.slice(0, 300);
}

/** 去掉模型偶尔加上的 ``` 围栏。 */
function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith('```')) return trimmed;
  return trimmed
    .replace(/^```[^\n]*\n?/, '')
    .replace(/\n?```$/, '')
    .trim();
}

function parseJsonProposal(text: string): Record<string, unknown> {
  const cleaned = stripCodeFence(text);
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const candidate =
    start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    throw new Error('AI_INVALID_JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('AI_INVALID_JSON');
  }
  return parsed as Record<string, unknown>;
}

function nodeContentForPrompt(node: AppNode): {
  format: NodeContentFormat;
  bodyKey: string | null;
  content: string;
  title: string;
} {
  const format = contentFormatForNode(node);
  if (!format) throw new Error('AI_UNSUPPORTED_NODE');
  const data = node.data as Record<string, unknown>;
  const bodyKey = format !== 'json' ? markdownBodyKeyFor(node) : null;
  const content =
    format !== 'json'
      ? typeof data[bodyKey ?? 'body'] === 'string'
        ? String(data[bodyKey ?? 'body'])
        : ''
      : JSON.stringify(data, null, 2);
  if (content.length > MAX_CONTENT_CHARS) throw new Error('AI_CONTENT_TOO_LARGE');
  const title = typeof data.title === 'string' ? data.title : '';
  return { format, bodyKey, content, title };
}

function buildMessages(
  node: AppNode,
  instruction: string,
): { system: string; user: string; format: NodeContentFormat } {
  const { format, content, title } = nodeContentForPrompt(node);

  if (format !== 'json') {
    return {
      format,
      system:
        'You are the writing assistant inside GameNote Studio, a local-first design workspace. ' +
        'Revise the node text exactly as the user asks. ' +
        'Reply with only the complete revised text: no explanation, no preamble, no code fences. ' +
        'Keep the original language unless the instruction says otherwise. ' +
        'Preserve Markdown formatting when the input is Markdown. ' +
        'Do not invent facts or change details the instruction did not mention.',
      user:
        `Node type: ${node.type ?? 'text'}\n` +
        (title ? `Title: ${title}\n` : '') +
        `Instruction:\n${instruction}\n\n` +
        `Current content:\n<<<\n${content}\n>>>`,
    };
  }

  return {
    format,
    system:
      'You edit structured design nodes stored as JSON inside GameNote Studio. ' +
      'Apply the requested change and reply with only valid JSON: no explanation, no markdown fences. ' +
      'Keep the same top-level shape, keys, types, and ids unless the user explicitly asks to change them. ' +
      'Return the complete JSON object, not a diff.',
    user:
      `Node type: ${node.type ?? 'custom'}\n` +
      `Instruction:\n${instruction}\n\n` +
      `Current JSON:\n<<<\n${content}\n>>>`,
  };
}

type ChatMessage = { role: 'system' | 'user'; content: string };

async function chatCompletion(
  config: AiConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  let url: string;
  let body: Record<string, unknown>;

  if (config.provider === 'openai') {
    if (config.apiKey.trim()) {
      headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    }
    url = openAiUrl(config.baseUrl, '/chat/completions');
    body = {
      model: config.model.trim(),
      messages,
      temperature: clampTemperature(config.temperature),
      stream: false,
    };
  } else {
    url = ollamaUrl(config.baseUrl, '/api/chat');
    body = {
      model: config.model.trim(),
      messages,
      stream: false,
      options: { temperature: clampTemperature(config.temperature) },
    };
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('AI_ABORTED');
    }
    throw new Error('AI_NETWORK');
  }

  if (!response.ok) {
    const detail = await readErrorMessage(response);
    throw new Error(`AI_HTTP ${response.status}: ${detail}`);
  }

  const payload = (await response.json().catch(() => null)) as
    | {
        choices?: { message?: { content?: unknown } }[];
        message?: { content?: unknown };
      }
    | null;

  const raw =
    config.provider === 'openai'
      ? payload?.choices?.[0]?.message?.content
      : payload?.message?.content;

  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('AI_EMPTY');
  }
  return raw;
}

export async function requestAiProposal(
  config: AiConfig,
  node: AppNode,
  instruction: string,
  signal?: AbortSignal,
): Promise<AiProposal> {
  if (!aiConfigReady(config)) throw new Error('AI_NOT_CONFIGURED');
  const { system, user, format } = buildMessages(node, instruction.trim());
  const raw = await chatCompletion(
    config,
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    signal,
  );

  if (format === 'json') {
    const data = parseJsonProposal(raw);
    return {
      format,
      text: JSON.stringify(data, null, 2),
      data,
      model: config.model,
    };
  }

  return {
    format,
    text: stripCodeFence(raw),
    model: config.model,
  };
}

export type AiTestResult = {
  message: string;
  models: string[];
};

export async function testAiConnection(
  config: AiConfig,
): Promise<AiTestResult> {
  if (!aiConfigReady(config)) throw new Error('AI_NOT_CONFIGURED');

  const headers: Record<string, string> = {};
  if (config.provider === 'openai' && config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }
  const url =
    config.provider === 'openai'
      ? openAiUrl(config.baseUrl, '/models')
      : ollamaUrl(config.baseUrl, '/api/tags');

  let response: Response;
  try {
    response = await fetch(url, { headers });
  } catch {
    throw new Error('AI_NETWORK');
  }
  if (!response.ok) {
    const detail = await readErrorMessage(response);
    throw new Error(`AI_HTTP ${response.status}: ${detail}`);
  }
  const payload = (await response.json().catch(() => null)) as
    | {
        data?: { id?: string }[];
        models?: { name?: string }[];
      }
    | null;
  const models =
    config.provider === 'openai'
      ? (payload?.data ?? [])
          .map((item) => item.id)
          .filter((id): id is string => Boolean(id))
      : (payload?.models ?? [])
          .map((item) => item.name)
          .filter((name): name is string => Boolean(name));

  return {
    message: models.length ? `${models.length} models` : 'connected',
    models,
  };
}
