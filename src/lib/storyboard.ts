/* ------------------------------------------------------------------ */
/* 分镜数据                                                            */
/*                                                                     */
/* 新格式是 frames（有序的帧）；旧版把镜头存成 DiagramData 的 items，    */
/* 这里在读的时候兼容转换，不丢用户已经画好的镜头。                      */
/* ------------------------------------------------------------------ */

import type { StoryboardFrame } from '../types';

function isFrame(value: unknown): value is StoryboardFrame {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    typeof (value as StoryboardFrame).id === 'string' &&
    typeof (value as StoryboardFrame).title === 'string'
  );
}

/** 读出分镜帧：优先 frames，旧数据从 items 转换。 */
export function readFrames(data: unknown): StoryboardFrame[] {
  const bag = (data ?? {}) as { frames?: unknown; items?: unknown };
  if (Array.isArray(bag.frames)) return bag.frames.filter(isFrame);
  if (Array.isArray(bag.items)) {
    return (bag.items as { id?: string; label?: string; note?: string }[]).map(
      (item, index) => ({
        id: item.id ?? `frame-${index}`,
        title: item.label ?? '',
        note: item.note,
      }),
    );
  }
  return [];
}

/** 所有镜头时长加起来，列表和状态栏都用它。 */
export function totalSeconds(frames: StoryboardFrame[]): number {
  return frames.reduce(
    (sum, frame) =>
      sum + (typeof frame.seconds === 'number' ? frame.seconds : 0),
    0,
  );
}

/** 新增一帧的默认值：编号自动往后排。 */
export function createFrame(index: number): StoryboardFrame {
  return {
    id: `frame-${crypto.randomUUID()}`,
    title: `镜头 ${String(index + 1).padStart(2, '0')}`,
    shotSize: '中景',
    cameraMove: '固定',
    seconds: 3,
    dialogue: '',
    sound: '',
  };
}
