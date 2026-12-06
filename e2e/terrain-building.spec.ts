import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { openSampleProject } from './helpers';

async function placeNode(
  page: import('@playwright/test').Page,
  label: string,
) {
  await page.getByTitle(/打开节点库/).first().click();
  await page
    .locator('.node-library-item')
    .filter({ hasText: new RegExp(`^${label}`) })
    .first()
    .click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
}

test.describe('空间节点：场地与建筑', () => {
  test.beforeEach(async ({ page }) => {
    await openSampleProject(page);
  });

  test('场地和建筑有各自的编辑器，并能保存到画布', async ({ page }) => {
    await placeNode(page, '场地');
    const terrainEditor = page.getByRole('dialog', { name: '场地编辑器' });
    await expect(terrainEditor).toBeVisible();
    await expect(terrainEditor).toContainText('环境');
    await expect(
      terrainEditor.locator('input[data-field="title"]'),
    ).toHaveValue('新手村');
    await terrainEditor.getByRole('button', { name: '保存' }).click();
    await expect(terrainEditor).toHaveCount(0);

    await placeNode(page, '建筑');
    const buildingEditor = page.getByRole('dialog', { name: '建筑编辑器' });
    await expect(buildingEditor).toBeVisible();
    await expect(buildingEditor).toContainText('建造');
    await expect(
      buildingEditor.locator('input[data-field="title"]'),
    ).toHaveValue('铁匠铺');
    await buildingEditor.getByRole('button', { name: '保存' }).click();
    await expect(buildingEditor).toHaveCount(0);

    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string) as {
      nodes: { type?: string }[];
    };
    expect(canvas.nodes.some((node) => node.type === 'terrain')).toBe(true);
    expect(canvas.nodes.some((node) => node.type === 'building')).toBe(true);
  });
});
