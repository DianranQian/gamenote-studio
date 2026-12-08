/* ------------------------------------------------------------------ */
/* 示例项目的名字与别名                                                  */
/* ------------------------------------------------------------------ */

import type { GameProject } from './project';

export const SAMPLE_FOLDER = 'gamenote-design';
/** 旧版本用过的文件夹名，仍然识别。 */
const LEGACY_SAMPLE_FOLDER = 'GameStudioDesign';
export const SAMPLE_TITLE = '游戏手记 · 自举设计';

export function withSampleAlias(project: GameProject): GameProject {
  if (project.name !== SAMPLE_FOLDER && project.name !== LEGACY_SAMPLE_FOLDER) {
    return project;
  }
  return { ...project, alias: SAMPLE_TITLE };
}

export function displayProjectName(project: GameProject): string {
  return project.alias ?? project.name;
}
