import type { Sprite2DData, SpriteClip } from '../types';

export const DEFAULT_SPRITE_CLIP_ID = 'clip-default';

function clampInt(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

export function makeSpriteClip(patch: Partial<SpriteClip> = {}): SpriteClip {
  return {
    id: patch.id || `clip-${crypto.randomUUID()}`,
    name: patch.name || '动作',
    row: clampInt(patch.row, 0, 0, 512),
    from: clampInt(patch.from, 0, 0, 512),
    count: clampInt(patch.count, 4, 1, 512),
    fps: clampInt(patch.fps, 8, 1, 60),
    loop: patch.loop !== false,
  };
}

/** 旧节点只有 frames / fps / loop，这里统一折算成默认动作。 */
export function normalizeSpriteClips(
  data: Pick<Sprite2DData, 'clips' | 'frames' | 'fps' | 'loop'>,
): SpriteClip[] {
  if (Array.isArray(data.clips) && data.clips.length > 0) {
    return data.clips.map((clip, index) =>
      makeSpriteClip({
        ...clip,
        id: clip.id || `clip-${index}-${crypto.randomUUID()}`,
        name: clip.name || `动作 ${index + 1}`,
      }),
    );
  }

  return [
    {
      id: DEFAULT_SPRITE_CLIP_ID,
      name: '默认动作',
      row: 0,
      from: 0,
      count: clampInt(data.frames, 4, 1, 512),
      fps: clampInt(data.fps, 8, 1, 60),
      loop: data.loop !== false,
    },
  ];
}

export function spriteActiveClip(
  data: Pick<Sprite2DData, 'clips' | 'frames' | 'fps' | 'loop' | 'activeClipId'>,
): SpriteClip {
  const clips = normalizeSpriteClips(data);
  return clips.find((clip) => clip.id === data.activeClipId) ?? clips[0];
}

/** 精灵预览默认最多放大到 8 倍，避免 24×24 的小图被拉到铺满整块画布。 */
export const SPRITE_FIT_MAX_SCALE = 8;

/** 预览缩放档位；0.25–16 倍，1 倍表示一个源像素对应一个 CSS 像素。 */
export const SPRITE_ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 2, 3, 4, 6, 8, 12, 16];

export type SpriteZoom = 'fit' | number;

/**
 * 计算精灵预览的缩放倍数。
 *
 * 适应窗口时限制最大倍数，并且按整数倍放大，避免像素被拉成 19px / 20px
 * 混杂的网格。图比窗口大时允许小于 1 的适应比例。
 */
export function spritePreviewScale(
  stageWidth: number,
  stageHeight: number,
  frameWidth: number,
  frameHeight: number,
  zoom: SpriteZoom = 'fit',
): number {
  const width = Math.max(0, stageWidth);
  const height = Math.max(0, stageHeight);
  const fw = Math.max(1, Math.round(frameWidth));
  const fh = Math.max(1, Math.round(frameHeight));
  const fit = Math.min(width / fw, height / fh);
  const wanted = zoom === 'fit' ? Math.min(fit, SPRITE_FIT_MAX_SCALE) : zoom;
  if (!Number.isFinite(wanted) || wanted <= 0) return 1;
  return wanted >= 1 ? Math.max(1, Math.floor(wanted)) : wanted;
}

/** 图集总行数：动作的最大行号与旧版 frames/columns 推导值取大。 */
export function spriteSheetRows(
  data: Pick<Sprite2DData, 'clips' | 'frames' | 'fps' | 'loop'>,
  columns: number,
): number {
  const safeColumns = Math.max(1, Math.round(columns));
  const clips = normalizeSpriteClips(data);
  const clipRows = Math.max(
    ...clips.map((clip) => {
      const last =
        Math.max(0, clip.row) * safeColumns +
        Math.max(0, clip.from) +
        Math.max(1, clip.count) -
        1;
      return Math.floor(last / safeColumns) + 1;
    }),
    1,
  );
  const legacyRows = Math.ceil(Math.max(1, data.frames ?? 1) / safeColumns);
  return Math.max(clipRows, legacyRows);
}

/** 把动作限制在图集当前列数和合法范围内。 */
export function clampSpriteClip(clip: SpriteClip, columns: number): SpriteClip {
  const safeColumns = Math.max(1, Math.round(columns));
  const from = clampInt(clip.from, 0, 0, safeColumns - 1);
  return {
    ...clip,
    row: clampInt(clip.row, 0, 0, 512),
    from,
    count: clampInt(clip.count, 1, 1, 512),
    fps: clampInt(clip.fps, 8, 1, 60),
  };
}

export function clampSpriteClips(
  clips: SpriteClip[],
  columns: number,
): SpriteClip[] {
  return clips.map((clip) => clampSpriteClip(clip, columns));
}

export function spriteFrameRect(
  clip: SpriteClip,
  frame: number,
  columns: number,
  frameWidth: number,
  frameHeight: number,
): { sx: number; sy: number; sw: number; sh: number; col: number; row: number } {
  const safeColumns = Math.max(1, columns);
  const absolute =
    Math.max(0, clip.row) * safeColumns +
    Math.max(0, clip.from) +
    Math.max(0, Math.round(frame));
  const row = Math.floor(absolute / safeColumns);
  const col = absolute % safeColumns;
  return {
    sx: col * frameWidth,
    sy: row * frameHeight,
    sw: frameWidth,
    sh: frameHeight,
    col,
    row,
  };
}

/** 保存时把当前动作同步回旧字段，旧版阅读器仍然能播一个动作。 */
export function spriteLegacyPatch(
  clips: SpriteClip[],
  activeClipId: string | undefined,
): Pick<Sprite2DData, 'clips' | 'activeClipId' | 'frames' | 'fps' | 'loop'> {
  const active = clips.find((clip) => clip.id === activeClipId) ?? clips[0];
  return {
    clips,
    activeClipId: active.id,
    frames: active.count,
    fps: active.fps,
    loop: active.loop,
  };
}
