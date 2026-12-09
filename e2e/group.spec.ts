import { expect, test } from '@playwright/test';
import { seedFixture, stubDirectoryPicker } from './fixtures';

/** 分组子节点连到组外时，连线应裁剪到分组边框，而不是从卡片直接穿出去。 */
test('分组对外连线从外框出发', async ({ page }) => {
  await stubDirectoryPicker(page);
  await page.addInitScript(() => {
    localStorage.setItem('gamenote-studio.language', 'zh');
  });
  await page.goto('/');
  const canvas = {
    format: 'gamenote/canvas',
    version: 1,
    title: '分组连线测试',
    updatedAt: new Date().toISOString(),
    nodes: [
      {
        id: 'group-1',
        type: 'group',
        position: { x: 260, y: 140 },
        style: { width: 380, height: 320 },
        data: { label: '设计原型' },
        zIndex: 0,
      },
      {
        id: 'child-1',
        type: 'text',
        parentId: 'group-1',
        extent: 'parent',
        position: { x: 70, y: 90 },
        style: { width: 220, height: 120 },
        data: { title: '本游戏设计的起点', body: '' },
      },
      {
        id: 'out-1',
        type: 'text',
        position: { x: 820, y: 240 },
        style: { width: 220, height: 120 },
        data: { title: '世界生成设计', body: '' },
      },
    ],
    edges: [
      { id: 'e1', source: 'child-1', target: 'out-1', type: 'floating' },
    ],
  };
  await seedFixture(page, {
    'canvas.gnote.json': { text: JSON.stringify(canvas) },
  });
  await page.reload();
  await page.locator('.statusbar-project').click();
  await page.getByRole('button', { name: /接入文件夹/ }).click();
  await expect(page.locator('.project-menu')).toHaveCount(0);

  /*
   * 分组框本身占主序号 1；组内成员不占全局序号；
   * 从组内连出去的组外节点继承为 1.1，不管它在画布哪个位置。
   */
  await expect(
    page.locator('.react-flow__node-group .node-index'),
  ).toHaveText('1');
  const indexes = await page
    .locator('.react-flow__node-text .node-index')
    .allInnerTexts();
  expect(indexes).toEqual(['1.1']);

  // 子卡片右边缘在 x≈550，分组外框右边缘在 x≈640。
  // 连线起点应越过外框，而不是从子卡片边界出发。
  const d = await page
    .locator('.react-flow__edge path')
    .last()
    .getAttribute('d');
  const startX = Number(/M\s*(-?[\d.]+)/.exec(d ?? '')?.[1]);
  expect(startX).toBeGreaterThan(620);
  expect(startX).toBeLessThan(660);

  // 群组可以直接整理成思维导图：自动解组并按连线排版，不再要求先手动解组。
  page.once('dialog', (dialog) => void dialog.accept());
  // 思维导图整理是低频动作，收在顶栏「更多操作」菜单里。
  await page.getByTitle(/^更多操作/).click();
  // 排版方向收在二级菜单里：先悬停父项，再点具体方向。
  await page.getByRole('menuitem', { name: /整理成思维导图/ }).hover();
  await page.getByRole('menuitem', { name: /右向树/ }).click();
  await expect(page.locator('.react-flow__node-group')).toHaveCount(0);
  await expect(page.locator('.react-flow__node')).toHaveCount(2);
});
