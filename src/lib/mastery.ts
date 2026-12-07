/* 问答卡的掌握程度：三个状态，界面和右侧表单共用。 */

export type Mastery = 'new' | 'shaky' | 'known';

export const MASTERY_LEVELS: { id: Mastery; label: string }[] = [
  { id: 'new', label: '未掌握' },
  { id: 'shaky', label: '模糊' },
  { id: 'known', label: '已掌握' },
];
