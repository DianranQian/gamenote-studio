/* ------------------------------------------------------------------ */
/* 自动更新偏好：先只记录开关和通道，真正的安装器更新后续接入。          */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = 'gamenote-studio.updates.v1';

export type UpdateChannel = 'stable' | 'beta';

export type UpdatePrefs = {
  autoCheck: boolean;
  channel: UpdateChannel;
  source: string;
};

export const UPDATE_CHANNELS: {
  id: UpdateChannel;
  label: string;
  hint: string;
}[] = [
  {
    id: 'stable',
    label: '稳定版',
    hint: '只跟进正式发布的版本',
  },
  {
    id: 'beta',
    label: '测试版',
    hint: '愿意更早试用新功能',
  },
];

export const DEFAULT_UPDATE_SOURCE =
  'https://github.com/DianranQian/gamenote-studio/releases';

const DEFAULTS: UpdatePrefs = {
  autoCheck: true,
  channel: 'stable',
  source: DEFAULT_UPDATE_SOURCE,
};

export function loadUpdatePrefs(): UpdatePrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<UpdatePrefs>;
    return {
      autoCheck:
        typeof parsed.autoCheck === 'boolean'
          ? parsed.autoCheck
          : DEFAULTS.autoCheck,
      channel: parsed.channel === 'beta' ? 'beta' : 'stable',
      source:
        typeof parsed.source === 'string' && /^https?:\/\//i.test(parsed.source)
          ? parsed.source
          : DEFAULTS.source,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveUpdatePrefs(prefs: UpdatePrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // 隐私模式下只保留当前会话。
  }
}
