/* 线索卡的状态：卡片和右侧表单共用同一份定义。 */

export type ClueStatus = 'hidden' | 'found' | 'analyzed';

export const CLUE_STATUS: { id: ClueStatus; label: string }[] = [
  { id: 'hidden', label: '未发现' },
  { id: 'found', label: '已发现' },
  { id: 'analyzed', label: '已分析' },
];
