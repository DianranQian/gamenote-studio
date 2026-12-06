import { expect, test } from '@playwright/test';
import {
  readFixtureFile,
  writeFixtureFile,
} from './fixtures';
import { expectCanvasSaved, openSampleProject } from './helpers';

/**
 * P3-1：未知节点先保证不丢数据。
 *
 * 这里模拟一个未来节点包提供的节点类型：当前版本不认识它，
 * 但打开、显示、保存都应该保留原始 type 和 data。
 */
test.describe('节点包基础', () => {
  test('未知节点显示缺少节点包，并原样保存回画布', async ({ page }) => {
    await openSampleProject(page);

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    canvas.nodes.push({
      id: 'future-node',
      type: 'future-pack-node',
      position: { x: 40, y: 40 },
      style: { width: 320, height: 220 },
      data: {
        packId: 'studio.example.future',
        kind: 'timeline-plus',
        schemaVersion: 3,
        title: '未来节点',
        custom: { nested: true, count: 7 },
      },
    });
    await writeFixtureFile(
      page,
      'canvas.gnote.json',
      `${JSON.stringify(canvas, null, 2)}\n`,
    );

    await page.getByTitle('MCP 协作').click();
    await expect(page.locator('.mcp-panel')).toBeVisible();
    await page.getByRole('button', { name: '从磁盘载入' }).click();

    await expect(page.locator('.react-flow__node')).toHaveCount(17);
    const missing = page.locator('.missing-node').first();
    await expect(missing).toBeVisible();
    await expect(missing).toContainText(
      'studio.example.future:timeline-plus',
    );

    await page.getByTitle('关闭 MCP 协作').click();
    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const after = JSON.parse(
      (await readFixtureFile(page, 'canvas.gnote.json')) as string,
    );
    const future = after.nodes.find(
      (node: { id?: string }) => node.id === 'future-node',
    );
    expect(future).toBeTruthy();
    expect(future.type).toBe('future-pack-node');
    expect(future.data.custom).toEqual({ nested: true, count: 7 });
    expect(future.data.packId).toBe('studio.example.future');
  });
});
