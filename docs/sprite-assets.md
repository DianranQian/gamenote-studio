# 精灵资产：引用项目里的真实图片

游戏手记的精灵节点有两条存图路线：

| 路线 | 数据放在哪 | 适合 |
| --- | --- | --- |
| 内嵌 | `sprite2d.src` 存 base64 data URL | 从系统里临时拖进来的单张图 |
| 引用 | `sprite2d.ref = { projectId, path }` | 项目里已有的 `assets/images/*.png`、开源素材包 |

从左侧「资源库」把项目里的 PNG 拖到精灵节点上，默认走**引用**：画布里只记录路径，不复制整张图。节点和编辑器会按需把文件读成图片，所以换图、重新导出图集后不用再往画布 JSON 里塞一遍 base64。

## 图集参数

精灵节点按「列 × 行」切图：

- `columns`：图集列数。
- `frameWidth` / `frameHeight`：单帧像素尺寸。
- `clips[]`：每个动作一行，字段是 `row`、`from`、`count`、`fps`、`loop`。
- 像素图用最近邻缩放，不做平滑。

这些参数足以描述常见的角色行走图、道具图集和 UI 图标表。一个动作取同一行的一段连续帧；帧数超过行宽时会继续到下一行。

## 用开源素材

可以直接用 CC0 / 开源素材包，推荐来源：

- [Kenney](https://kenney.nl/assets)：大量 CC0 游戏素材，适合角色、道具、UI。
- [OpenGameArt](https://opengameart.org/)：筛选 CC0 或对应许可的 2D 图集。

使用前确认素材的许可，并把 `LICENSE` / `CREDITS` 一起放进项目（例如 `assets/images/CREDITS.md`）。仓库本身的 MIT 许可不覆盖你引入的第三方美术资源。

## 示例

`examples/gamenote-design/assets/images/sprite-walk.png` 是一张 168×24 的七格图集，每格 24×24：第 0 格待机，第 1–6 格是跑步循环。示例画布里的「精灵行走图」节点只保存了引用和切图参数：

```json
{
  "ref": { "projectId": "...", "path": "assets/images/sprite-walk.png" },
  "columns": 7,
  "frameWidth": 24,
  "frameHeight": 24,
  "clips": [
    { "id": "clip-idle", "name": "待机", "row": 0, "from": 0, "count": 1 },
    { "id": "clip-run", "name": "跑步", "row": 0, "from": 1, "count": 6 }
  ],
  "activeClipId": "clip-run"
}
```

这张图集来自 CC0 的 Generic RPG Pack（Vaca Roxa / Bakudas，角色美术 Gabe Fern），来源和许可见 `examples/gamenote-design/assets/images/CREDITS.md`。

把项目文件夹换到别的机器后，只要相对路径还在，精灵节点就能继续显示。
