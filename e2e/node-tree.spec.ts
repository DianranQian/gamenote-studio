import { expect, test } from '@playwright/test';
import { seedFixture, stubDirectoryPicker } from './fixtures';
import { openSideNav } from './helpers';

/**
 * 节点树：只表示当前画布的层级（parentId），
 * 和「画布树」（画布文档）与「资源库」（物理文件）互不混淆。
 */
const canvas = {
  format: 'gamenote/canvas',
  version: 1,
  title: '节点树测试',
  updatedAt: new Date().toISOString(),
  nodes: [
    {
      id: 'group-1',
      type: 'group',
      position: { x: 120, y: 120 },
      style: { width: 420, height: 340 },
      data: { label: '第一章' },
      zIndex: 0,
    },
    {
      id: 'child-1',
      type: 'text',
      parentId: 'group-1',
      extent: 'parent',
      position: { x: 60, y: 80 },
      style: { width: 200, height: 110 },
      data: { title: '开场白', body: '' },
    },
    {
      id: 'loose-1',
      type: 'text',
      position: { x: 700, y: 160 },
      style: { width: 200, height: 110 },
      data: { title: '散落的卡片', body: '' },
    },
  ],
  edges: [{ id: 'edge-1', source: 'group-1', target: 'loose-1' }],
};

const indentOf = (locator: ReturnType<typeof test.info> extends never ? never : any) =>
  locator.evaluate((el: HTMLElement) =>
    Number(getComputedStyle(el).paddingLeft.replace('px', '')),
  );

test.describe('节点树', () => {
  test.beforeEach(async ({ page }) => {
    await stubDirectoryPicker(page);
    await page.addInitScript(() => {
      localStorage.setItem('gamenote-studio.language', 'zh');
    });
    await page.goto('/');
    await seedFixture(page, {
      'canvas.gnote.json': { text: JSON.stringify(canvas) },
    });
    await page.reload();
    await page.locator('.statusbar-project').click();
    await page.getByRole('button', { name: /接入文件夹/ }).click();
    await expect(page.locator('.project-menu')).toHaveCount(0);
    await expect(page.locator('.react-flow__node')).toHaveCount(3);
    await openSideNav(page, '场景');
  });

  test('按层级缩进，分组在前、成员在后，且不出现文件后缀', async ({
    page,
  }) => {
    const tree = page.locator('.side-nav .node-tree-panel');
    await expect(tree).toBeVisible();

    const groupRow = tree.locator('.node-tree-row', { hasText: '第一章' });
    const childRow = tree.locator('.node-tree-row', { hasText: '开场白' });
    await expect(groupRow).toHaveCount(1);
    await expect(childRow).toHaveCount(1);

    // 缩进能看出父子：成员比分组深一层。
    expect(await indentOf(childRow)).toBeGreaterThan(await indentOf(groupRow));

    // 节点树里绝不出现路径或后缀。
    const text = await tree.innerText();
    expect(text).not.toContain('.md');
    expect(text).not.toContain('.json');
    expect(text).not.toContain('canvases/');
  });

  test('父节点可折叠，子节点带树形辅助线且高亮不撑满全宽', async ({
    page,
  }) => {
    const tree = page.locator('.side-nav .node-tree-panel');
    const groupRow = tree.locator('.node-tree-row', { hasText: '第一章' });
    const childRow = tree.locator('.node-tree-row', { hasText: '开场白' });

    // 分组后面还有根节点，所以成员用 ├ 贯穿线；没有 └ 收口。
    await expect(tree.locator('.node-tree-guide.is-elbow')).toHaveCount(1);
    await expect(tree.locator('.node-tree-guide.is-last')).toHaveCount(0);

    // 箭头折叠 / 展开整棵子树。
    await groupRow.locator('.node-tree-toggle').click();
    await expect(childRow).toHaveCount(0);
    await groupRow.locator('.node-tree-toggle').click();
    await expect(childRow).toHaveCount(1);

    // 选中高亮只画在缩进后的内容块里，不撑满整行。
    const rowBox = await childRow.boundingBox();
    const itemBox = await tree
      .locator('.node-tree-item', { hasText: '开场白' })
      .boundingBox();
    expect(itemBox!.x).toBeGreaterThan(rowBox!.x + 8);
  });

  test('连线在树里显示为关联行，并能打开关系图谱', async ({ page }) => {
    const tree = page.locator('.side-nav .node-tree-panel');
    // 一条连线两个方向各一行：分组里是 →，目标里是 ←。
    await expect(tree.locator('.node-tree-related-row')).toHaveCount(2);
    const outgoing = tree.locator('.node-tree-related-row', {
      hasText: '散落的卡片',
    });
    await expect(outgoing).toContainText('→');
    await expect(
      tree.locator('.node-tree-related-row', { hasText: '第一章' }),
    ).toContainText('←');

    // 关联行同样能选中画布里的目标节点。
    await outgoing.click();
    await expect(
      page
        .locator('.react-flow__node')
        .filter({ hasText: '散落的卡片' })
        .first(),
    ).toHaveClass(/selected/);

    // 面板头的图谱入口打开完整关系图谱。
    await tree.getByTitle('关系图谱').click();
    await expect(
      page.getByRole('dialog', { name: '关系图谱' }),
    ).toBeVisible();
  });

  test('点画布节点高亮树节点，点树选中画布元素', async ({ page }) => {
    const row = page.locator('.side-nav .node-tree-row', {
      hasText: '散落的卡片',
    });

    // 画布 → 树。
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '散落的卡片' })
      .first()
      .click();
    await expect(row).toHaveClass(/active/);

    // 树 → 画布。
    await page.locator('.side-nav .node-tree-row', { hasText: '第一章' }).click();
    await expect(
      page.locator('.react-flow__node-group.is-selected, .react-flow__node-group.selected'),
    ).toHaveCount(1);
    await expect(row).not.toHaveClass(/active/);
  });

  test('把卡片拖进分组：树里立刻沉到分组下面', async ({ page }) => {
    const tree = page.locator('.side-nav .node-tree-panel');
    const groupRow = tree.locator('.node-tree-row', { hasText: '第一章' });
    const loose = tree.locator('.node-tree-row', { hasText: '散落的卡片' });

    // 起点：卡片在根层，缩进和分组一致。
    const groupIndent = await indentOf(groupRow);
    expect(await indentOf(loose)).toBe(groupIndent);

    /*
     * Playwright 的 dragTo 不产生真正的 HTML5 dataTransfer，
     * 这里在页面里构造 DataTransfer 并依次派发 dragstart / dragover / drop。
     */
    await page.evaluate(() => {
      const rowOf = (text: string) =>
        Array.from(
          document.querySelectorAll<HTMLElement>('.node-tree-row'),
        ).find((row) => row.textContent?.includes(text));
      const source = rowOf('散落的卡片');
      const target = rowOf('第一章');
      if (!source || !target) throw new Error('节点树行没找到');
      const data = new DataTransfer();
      data.setData('application/x-gamenote-node', 'loose-1');
      source.dispatchEvent(
        new DragEvent('dragstart', { dataTransfer: data, bubbles: true }),
      );
      target.dispatchEvent(
        new DragEvent('dragover', { dataTransfer: data, bubbles: true }),
      );
      target.dispatchEvent(
        new DragEvent('drop', { dataTransfer: data, bubbles: true }),
      );
      source.dispatchEvent(
        new DragEvent('dragend', { dataTransfer: data, bubbles: true }),
      );
    });

    // 层级变了：卡片挂到分组下面，缩进深一层。
    await expect
      .poll(async () => indentOf(loose), { timeout: 5000 })
      .toBeGreaterThan(groupIndent);
  });
});
