/* 镜头语言的共享词汇：画布卡片和右侧表单用同一份，避免两边不一致。 */

export const SHOT_SIZES = [
  '大远景',
  '远景',
  '全景',
  '中景',
  '近景',
  '特写',
  '大特写',
  '过肩',
] as const;

export const CAMERA_MOVES = [
  '固定',
  '推',
  '拉',
  '摇',
  '移',
  '跟',
  '升降',
  '手持',
] as const;

/** 分镜按电影常用的 24 帧估算帧数。 */
export const SHOT_FPS = 24;

export function formatShotSeconds(seconds: number | undefined): string {
  const safe =
    typeof seconds === 'number' && Number.isFinite(seconds)
      ? Math.max(0, seconds)
      : 0;
  return `${safe.toFixed(1)}s · ${Math.round(safe * SHOT_FPS)} 帧`;
}
