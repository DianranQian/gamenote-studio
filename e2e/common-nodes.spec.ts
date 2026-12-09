import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { clickTopbarMenu, findCanvasNode, openSampleProject } from './helpers';

/** 开启内容文件化后，结构化节点的数据在 nodes/<类型>/*.json 里。 */
async function savedNodeData(page: import('@playwright/test').Page, type: string) {
  const raw = await readFixtureFile(page, 'canvas.gnote.json');
  const parsed = JSON.parse(raw as string);
  const node = findCanvasNode(parsed, type);
  const marker = (node?.data as { __content?: { path: string } } | undefined)
    ?.__content;
  if (!marker) return node?.data;
  const content = await readFixtureFile(page, marker.path);
  return JSON.parse(content as string);
}

/** 往画布中心放一个节点；放完等它出现。 */
async function placeNode(page: import('@playwright/test').Page, label: RegExp) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item').filter({ hasText: label }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
}

test.describe('通用节点：附件 / 待办 / 倒计时', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('待办清单勾选后会保存完成状态', async ({ page }) => {
    await placeNode(page, /^待办清单/);
    const node = page.locator('.react-flow__node-checklist').first();
    await expect(node).toBeVisible();
    await expect(node.locator('.checklist-row')).toHaveCount(3);
    await expect(node.locator('.node-head-hint')).toHaveText('1/3');

    await node
      .locator('.checklist-row')
      .first()
      .locator('input[type=checkbox]')
      .check();
    await expect(node.locator('.node-head-hint')).toHaveText('2/3');

    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const saved = (await savedNodeData(page, 'checklist')) as {
      items: { done: boolean }[];
    };
    expect(saved.items.filter((item) => item.done)).toHaveLength(2);
  });

  test('待办清单可以直接加条目和删条目', async ({ page }) => {
    await placeNode(page, /^待办清单/);
    const node = page.locator('.react-flow__node-checklist').first();
    await node.locator('.checklist-add').click();
    await expect(node.locator('.checklist-row')).toHaveCount(4);

    const last = node.locator('.checklist-row').last();
    await last.locator('.checklist-text-input').fill('补一版截图');
    await expect(last.locator('.checklist-text-input')).toHaveValue('补一版截图');

    await last.hover();
    await last.locator('.checklist-remove').click();
    await expect(node.locator('.checklist-row')).toHaveCount(3);
  });

  test('附件节点按类型预览，检查器可替换和清除', async ({ page }) => {
    await placeNode(page, /^文件附件/);
    const node = page.locator('.react-flow__node-file').first();

    // 图片：缩略图 + 类型徽章。
    await node
      .locator('input[type=file]')
      .setInputFiles('examples/gamenote-design/assets/images/sprite-walk.png');
    await expect(node.locator('.file-name-input')).toHaveValue(
      'sprite-walk.png',
    );
    await expect(node.locator('.file-badge')).toHaveText('PNG');
    await expect(node.locator('.file-preview')).toBeVisible();

    // 检查器：文件名、来源与大小。
    if (!(await page.locator('.inspector').isVisible())) {
      await page.getByTitle('检查器').click();
    }
    const inspector = page.locator('.inspector');
    await expect(inspector.locator('.inspector-file-name')).toHaveText(
      'sprite-walk.png',
    );
    await expect(inspector.locator('.inspector-source-path')).toHaveText(
      '本地文件 · 未关联项目路径',
    );

    // 换成文本文件：预览消失，显示扩展名与大小。
    await node.locator('input[type=file]').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hello world'),
    });
    await expect(node.locator('.file-preview')).toHaveCount(0);
    await expect(node.locator('.file-kind')).toContainText('TXT');
    await expect(node.locator('.file-kind')).toContainText('11 B');

    // 清除后回到空状态。
    await inspector.getByRole('button', { name: '清除文件' }).click();
    await expect(node.locator('.file-empty')).toBeVisible();
    await expect(node.locator('.file-name-input')).toHaveCount(0);
  });

  test('待办清单：优先级、日期、缩进排序与批量编辑', async ({ page }) => {
    await placeNode(page, /^待办清单/);
    const node = page.locator('.react-flow__node-checklist').first();
    const rows = node.locator('.checklist-row');
    await expect(rows).toHaveCount(3);

    // 完成态：删除线 + 变灰。
    await rows.nth(1).locator('input[type=checkbox]').check();
    await expect(rows.nth(1)).toHaveClass(/is-done/);
    const decoration = await rows
      .nth(1)
      .locator('.checklist-text-input')
      .evaluate((el) => getComputedStyle(el).textDecorationLine);
    expect(decoration).toContain('line-through');

    // 优先级：普通 → 高。
    const priority = rows.first().locator('.checklist-priority');
    await priority.click();
    await expect(priority).toHaveClass(/is-high/);

    // 截止日期。
    await rows.first().locator('.checklist-due').click();
    await rows.first().locator('.checklist-date').fill('2026-12-31');
    await rows.first().locator('.checklist-date').press('Enter');
    await expect(rows.first().locator('.checklist-due')).toHaveText('12-31');

    // Tab 缩进成子任务。
    const textInput = rows.first().locator('.checklist-text-input');
    await textInput.click();
    await textInput.press('Tab');
    await expect(rows.first()).toHaveClass(/depth-1/);

    // Alt+↓ 调整顺序。
    const firstText = await rows.first().locator('.checklist-text-input').inputValue();
    await rows.first().locator('.checklist-text-input').press('Alt+ArrowDown');
    await expect(
      rows.first().locator('.checklist-text-input'),
    ).not.toHaveValue(firstText);

    // 右侧批量编辑：一次贴入多条，保留 [x] 完成标记。
    if (!(await page.locator('.inspector').isVisible())) {
      await page.getByTitle('检查器').click();
    }
    const bulk = page.locator('.inspector-bulk');
    await bulk.fill('- [ ] 甲\n- [x] 乙\n丙');
    await page.getByRole('button', { name: '应用到清单' }).click();
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('.checklist-text-input')).toHaveValue('甲');
    await expect(rows.nth(1).locator('.checklist-text-input')).toHaveValue('乙');
    await expect(rows.nth(1)).toHaveClass(/is-done/);
    await expect(rows.nth(2).locator('.checklist-text-input')).toHaveValue('丙');
  });

  test('倒计时按日期显示剩余天数并支持标记完成', async ({ page }) => {
    await placeNode(page, /^日期倒计时/);
    const node = page.locator('.react-flow__node-deadline').first();
    const card = node.locator('.deadline-node');
    await expect(node).toBeVisible();
    await expect(card.locator('.deadline-main strong')).toContainText('还有');

    const future = new Date();
    future.setDate(future.getDate() + 30);
    // 用本地日历拼日期：toISOString 是 UTC，晚上会差一天。
    const iso = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
    await card.locator('.deadline-date-input').fill(iso);
    await expect(card.locator('.deadline-main strong')).toHaveText('还有 30 天');

    await card.getByRole('button', { name: '标记完成' }).click();
    await expect(card).toHaveClass(/tone-done/);
  });

  test('附件节点可直接编辑文件名，并显示未关联提示', async ({ page }) => {
    await placeNode(page, /^文件附件/);
    const node = page.locator('.react-flow__node-file').first();
    await expect(node).toBeVisible();
    // 空状态直接告诉用户怎么加文件，不再只显示一行占位符。
    await expect(node.locator('.file-empty')).toContainText('点击选择文件');
    await expect(node.locator('.file-path')).toHaveCount(0);
    await node.locator('.file-empty').click();
    await node.locator('input[type=file]').setInputFiles({
      name: '设计文档.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 test'),
    });
    await expect(node.locator('.file-badge')).toHaveText('PDF');

    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const parsed = JSON.parse(raw as string);
    expect(findCanvasNode(parsed, 'file')!.data.name).toBe('设计文档.pdf');
  });
});

test.describe('领域模块', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('关闭游戏研发模块后节点库不再列出角色卡，画布节点仍保留', async ({
    page,
  }) => {
    const before = page.locator('.react-flow__node');
    const count = await before.count();

    await clickTopbarMenu(page, '设置');
    const moduleRow = page
      .locator('.setting-module')
      .filter({ hasText: '游戏研发' });
    await moduleRow.locator('input').uncheck();
    // 画布上本来就有游戏节点时，设置页会说明数据保留。
    await expect(moduleRow.locator('input')).not.toBeChecked();
    await page.getByTitle('关闭设置').click();

    await expect(page.locator('.react-flow__node')).toHaveCount(count);
    await page.getByTitle(/打开节点库/).first().click();
    await expect(
      page.locator('.node-library-item').filter({ hasText: /^角色卡/ }),
    ).toHaveCount(0);
    await expect(
      page.locator('.node-library-item').filter({ hasText: /^文本/ }),
    ).toHaveCount(1);

    // 偏好会留在本机，刷新后仍然不显示。
    await page.reload();
    await page.getByTitle(/打开节点库/).first().click();
    await expect(
      page.locator('.node-library-item').filter({ hasText: /^角色卡/ }),
    ).toHaveCount(0);
  });

  test('全部启用后节点库恢复完整', async ({ page }) => {
    await clickTopbarMenu(page, '设置');
    for (const name of ['游戏研发', '产品设计', '媒体预览', '自定义模组']) {
      await page
        .locator('.setting-module')
        .filter({ hasText: name })
        .locator('input')
        .uncheck();
    }
    await page.getByRole('button', { name: '全部启用' }).click();
    await page.getByTitle('关闭设置').click();

    await page.getByTitle(/打开节点库/).first().click();
    await expect(
      page.locator('.node-library-item').filter({ hasText: /^角色卡/ }),
    ).toHaveCount(1);
    await expect(
      page.locator('.node-library-item').filter({ hasText: /^自定义模组/ }),
    ).toHaveCount(1);
  });
});
