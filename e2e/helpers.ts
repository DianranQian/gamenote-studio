import { expect, type Page } from '@playwright/test';
import {
  readFixtureFile,
  seedFixture,
  stubDirectoryPicker,
  waitForFixtureFile,
} from './fixtures';

/**
 * 等画布真的写进项目。
 *
 * 开启「节点内容文件化」时状态栏显示「已写入内容文件」，
 * 关闭时才是「已保存到画布」；两种都算写盘成功。
 */
export async function expectCanvasSaved(page: Page): Promise<void> {
  await expect(page.locator('.statusbar')).toContainText(
    /已保存到画布|已写入内容文件/,
  );
}

/** 打开应用、接入 fixture 工程、从真实资源生成一张画布。 */
export async function openSampleProject(page: Page): Promise<void> {
  await stubDirectoryPicker(page);
  await page.addInitScript(() => {
    localStorage.setItem('gamenote-studio.language', 'zh');
  });
  await page.goto('/');
  await seedFixture(page);
  await page.reload();

  // 顶栏项目按钮：窄窗口下文字会隐藏，按 title 找最稳。
  await page.getByRole('banner').getByTitle(/^项目管理/).click();
  await page.getByRole('button', { name: '接入示例文件夹' }).click();
  await expect(page.locator('.manager-backdrop')).toHaveCount(0);

  await page.getByTitle('用当前项目里的真实资源生成一张设计画布').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(16, {
    timeout: 30_000,
  });
  await expect(page.locator('.statusbar')).toContainText('16 个节点');
  // 画布文件是后台异步写盘的，等文件真的落盘再继续。
  await waitForFixtureFile(page, 'canvas.gnote.json', 30_000);
}

type CanvasNode = {
  id: string;
  type?: string;
  data: Record<string, unknown> & {
    __content?: { path: string; format: 'md' | 'json' };
  };
};

/**
 * 读节点的完整内容。
 *
 * 开启「节点内容文件化」后，正文或结构化数据搬进 nodes/<id>.md|.json，
 * 画布里只剩 `__content` 引用；关闭时直接内联在画布 JSON。
 */
export async function readNodeData(
  page: Page,
  node: CanvasNode,
  bodyKey = 'body',
): Promise<Record<string, unknown>> {
  const marker = node.data.__content;
  if (!marker) return node.data;
  const raw = await waitForFixtureFile(page, marker.path);
  if (marker.format === 'md') {
    // .md 文件末尾统一补一个换行，比较时去掉。
    return { ...node.data, [bodyKey]: raw.replace(/\n$/, '') };
  }
  return { ...node.data, ...(JSON.parse(raw) as Record<string, unknown>) };
}

/** 从画布里按类型找第一个节点。 */
export function findCanvasNode(
  canvas: { nodes: CanvasNode[] },
  type: string,
): CanvasNode | undefined {
  return canvas.nodes.find((node) => node.type === type);
}

export { readFixtureFile };
