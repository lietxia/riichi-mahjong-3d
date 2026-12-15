# Third-Party Notices

本项目使用或参考的第三方组件与素材：

| 组件 / 素材 | 用途 | 许可 | 链接 |
| --- | --- | --- | --- |
| `@kobalab/majiang-core` | 立直麻将规则内核 | MIT | https://github.com/kobalab/majiang-core |
| `@kobalab/majiang-ai` | AI 对手 | MIT | https://github.com/kobalab/majiang-ai |
| `three` | 3D 渲染（WebGPURenderer / WebGL2 回退） | MIT | https://github.com/mrdoob/three.js |
| `react` / `react-dom` | HUD 与界面 | MIT | https://github.com/facebook/react |
| `zustand` | 前端状态管理 | MIT | https://github.com/pmndrs/zustand |
| `lietxia/mahjong_graphic` | 麻将牌面 SVG | M+ FONT LICENSE（允许商用、修改、再分发，无担保） | https://github.com/lietxia/mahjong_graphic |

## 牌面素材说明

- 牌面 SVG 来自 `lietxia/mahjong_graphic` 的 `Vectors 矢量图/SVG(透明背景 Transparent background)/` 目录，重命名为本项目牌码；`z5.svg`（白板）由上游 `SVG/5z.svg` 移除牌底矩形得到。
- 上游说明部分图形来自 `SyaoranHinata/I.Mahjong`（基于 GL-MahjongTile）。
- 详细许可文本见 `public/assets/tiles/README.md` 与上游 `LICENSE`。

## 未使用的参考项目

- `saki-mahjong`（未声明许可证）仅作架构与体验参考，未复制代码、牌面、模型、字体或音频。
- `autotable` 代码为 MIT，但牌图为 CC BY-NC-SA；本项目未使用其牌图。
- `webgpu-mahjong-demo`（未声明许可证）仅作技术可行性参考，未复制代码或素材。
