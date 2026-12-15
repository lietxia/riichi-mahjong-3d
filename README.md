# 立直麻将 3D

> 在浏览器里打一场真正的 3D 立直麻将：WebGPU 优先，WebGL2 自动回退。

**当前状态：核心、2D 测试台与 3D 自动麻将桌已实现（默认 3D，WebGPU 优先 / WebGL2 回退）。**  
已接入 `@kobalab/majiang-core` + `@kobalab/majiang-ai`，完成人类操作提示、局间暂停、结算、2D 测试台，以及 3D 自动麻将桌（牌山/手牌/牌河/副露/中央控制台/骰子/立直棒/自动发牌动画/可点击 3D 手牌；牌面使用 [lietxia/mahjong_graphic](https://github.com/lietxia/mahjong_graphic) 的 SVG，牌体为前银白后纯绿的双层金属 PBR 材质），并通过 25 个测试与生产构建。完整的调研与选型见 [docs/tech-stack.md](docs/tech-stack.md)；炫酷 3D 表现路线见 [docs/visual-tech-route.md](docs/visual-tech-route.md)；本轮修正调查与实施记录见 [handoff.md](handoff.md)。

## 当前可玩内容（3D 自动麻将桌 + 2D 测试台）

- 启动后自动开始东风战：你（玩家 0）对阵 3 个 `majiang-ai` AI。
- **默认 3D 自动麻将桌**：程序化生成的自动麻将机桌体、四家牌山/手牌/牌河/副露、中央控制台（局况、余牌、宝牌表示牌、骰子、立直棒）、可旋转/缩放镜头。
- **3D 操作**：点击 3D 手牌切牌（悬停抬起、可打牌高亮）；拖动旋转、滚轮缩放、双击或按钮复位；右下角 HUD 操作按钮与 2D 相同。
- **自动演出**：开局牌山展开 + 骰子动画 + 手牌从牌山飞出；摸牌从牌山飞出；切牌从手牌飞入牌河；鸣牌飞入副露；立直宣言牌横置；局间/终局过渡。
- **3D 渲染**：Three.js `WebGPURenderer`，WebGPU 可用时走 WebGPU，否则自动回退 WebGL2；HUD 显示当前后端，可在 3D/2D 间切换。
- **牌面与材质**：牌面使用 `lietxia/mahjong_graphic` 的透明背景 SVG；3D 牌体为前银白后纯绿的双层金属 PBR 材质（侧面半白半绿，符合实体牌结构），带 PMREM 环境反射；2D/3D 共用同一套牌面图形。
- **王牌与牌山**：王牌为座位 0 右端 7 墩 × 2 层 = 14 张（2 墩岭上牌 + 5 墩宝牌/里宝牌），已翻开的宝牌表示牌正面朝上显示；活牌从开门处沿桌绕行消耗，顺序与内核 `Shan` 一致。
- **操作提示**：立直（金色高亮选择要立直的牌）、自摸、荣和、吃、碰、明杠/暗杠/加杠、抢杠、九种九牌、跳过。
- 显示四家分数、自风/庄家、手牌/对手暗牌、牌河、副露、宝牌表示牌与当前宝牌、余牌、本场、供托。
- 每局结束弹出结算（役种、符/番、本局收支、当前点数）；点击「继续」进入下一局；终局显示顺位、最终点数与顺位点。
- 可切换东风战/半庄与 AI 速度；「新对局」会生成并显示随机种子。
- 种子牌山：同一 seed + 同一操作序列可复现同一局；AI 本身不使用随机数。
- **2D 测试台保留并改版**：可切换回 2D 界面，用于调试/降级；布局参考 [kobalab/Majiang](https://github.com/kobalab/Majiang) 与雀魂改为「中央毡面 + 四边座位」，牌河每 6 张分组、立直宣言牌横置、宝牌 sm 尺寸、余牌大数字；规则、提示、结算与 3D 共用同一适配层。
- 当前 3D 是**程序化低模原型**：桌体/控制台/骰子为程序化几何，桌布/控制台/骰子为 CanvasTexture；牌面使用 `mahjong_graphic` 的透明背景 SVG，牌体为带环境反射的金属材质；无外部 3D 模型，无 Bloom/SSR/TSL 粒子与音效（下一阶段）。

## 这是什么

目标形态是一个开箱即玩的网页版四人立直麻将（日本麻将）：

- **真 3D 牌桌**：136 张立体麻将牌、牌山与王牌、牌河、副露、立直棒、本场棒，以及摸牌、切牌、鸣牌、和牌动画。
- **炫酷演出**：和风霓虹电影感；选择性泛光、PBR 牌面、墨书大字、镜头推拉与和牌特写、光柱/粒子/冲击波；按设备分档，可跳过、可关闭。
- **完整日麻体验**：立直、一发、里宝牌、杠宝牌、振听、流局听牌、本场与供托、符/番/点数结算，三个 AI 对手。
- **WebGPU 优先**：基于 Three.js `WebGPURenderer`，支持 WebGPU 的浏览器走 WebGPU，不支持时自动回退 WebGL2，而不是直接白屏。
- **打开即玩**：先做单机离线对局；联机、牌谱回放、三人麻将等放在后续阶段。
- **可读性优先的 3D**：计划默认采用高位斜俯视的 2.5D 风格镜头（类似主流日麻游戏），在发牌、立直、和牌时切电影镜头；可切换低角度 3D 和俯视视角。

暂定名「立直麻将 3D」，正式名称待定。

## 目标规则

目标为**四人立直麻将**。当前 3D/2D 共用的规则预设在 `src/core/rulePresets.ts`，默认值如下：

| 项目 | 建议默认值 |
| --- | --- |
| 人数 / 场次 | 4 人；东风战、半庄 |
| 起点 / 返点 / 顺位马 | 25,000 / 30,000 / +15、+5、-5、-15（已按内核 `jieju` 公式验证） |
| 赤宝牌 / 食断 / 后付 | 万筒索各 1 枚 / 有 / 有 |
| 食替 | 现物食替禁止 |
| 和了 | 双荣有，三荣流局，无头跳 |
| 流局 | 听牌罚符；途中流局、流し満貫、包（パオ）纳入完整规则目标 |
| 结束 | トビ終了、オーラス和了止め；当前测试预设无西入/延长（`延長戦方式=0`），后续可调 |
| 计分 | 符、番、满贯～役满、累计役满、本场、供托、立直棒 |
| 振听 | 舍牌振听、同巡振听、立直振听 |

> 规则边界（例如三荣是否流局、双倍役满是否启用、西入条件）仍需逐条用例覆盖；当前只验证了东风战主流程与常见和了/鸣牌，边角规则测试仍在补充。

## 范围

**MVP（首个可玩版本）**

- 四人东风战与半庄，玩家 vs 3 个 AI，本地离线运行。
- 标准立直麻将规则、役种、符点与结算，由规则内核与测试清单保证。
- 完整对局循环：配牌、摸切、立直、吃碰杠、和了、流局、连庄、终局。
- 3D 牌桌与基础动画；点击/触摸切牌；鸣牌、和了、立直等操作按钮；分数与局况 HUD。
- WebGPU 渲染 + 自动 WebGL2 回退；后端标识与手动切换（便于测试）。
- 桌面浏览器为主，移动端保证基础可操作与可读性。
- 对局种子与操作/事件日志（先用于调试与重放，回放界面后续再做）。

**MVP 不做**

- 实时联机、账号、段位、匹配、观战。
- 三人麻将（三麻）、自定义规则编辑器、大会模式。
- 牌谱回放界面（只保留数据和底层能力）。
- VRM 角色、语音、桌布/牌背商城、强 AI（Mortal 级别）。
- 完整的无障碍与多语言；MVP 先保证中文界面和基础键盘操作。

## GitHub 调研结论

截至 2026-12-15，**没有可以直接拿来即用的「完整立直规则 + 3D 网页 + WebGPU + 中文」开源项目**。但有三类高质量参考，可以组合出最短路径：

| 项目 | 技术 / 类型 | 许可证 | 对本项目的意义 |
| --- | --- | --- | --- |
| [kobalab/majiang-core](https://github.com/kobalab/majiang-core) + [majiang-ai](https://github.com/kobalab/majiang-ai) | JavaScript 规则引擎与 AI，`電脳麻将` 的内核 | MIT | **首选规则内核**：对局流程、向听、和了拆分、符点、役种与可配置规则都已成熟；需加 TypeScript 适配层 |
| [chaseyun-ai/saki-mahjong](https://github.com/chaseyun-ai/saki-mahjong) | TypeScript + Vite + Three.js 0.170，3D/2.5D/2D 网页日麻 | 未声明 | **最接近的 3D 网页日麻成品**：可学习牌桌布局、镜头、动画和规则/表现分离；无许可证，代码与素材均不可复制 |
| [pwmarcz/autotable](https://github.com/pwmarcz/autotable) | TypeScript + Three.js 0.179 + WebSocket，联机牌桌模拟器 | 代码 MIT；牌图 CC BY-NC-SA | 学习 `thing / slot` 模型、`InstancedMesh` 批量渲染、3D 牌桌与服务端拆分；不要使用其非商用牌图 |
| [wernerburat/webgpu-mahjong-demo](https://github.com/wernerburat/webgpu-mahjong-demo) | Vue 3 + Babylon.js 6 + WebGPU，麻将牌渲染 Demo | 未声明 | 证明 WebGPU 麻将牌渲染可行；2023 年 10 月后未再更新，无完整规则，仅作技术 Demo 参考 |
| [smly/RiichiEnv](https://github.com/smly/RiichiEnv) | Rust 内核 + Python + WASM + TypeScript 2D/3D Viewer | Apache-2.0 | 规则测试向量、三人/四人规则与强 AI 方向参考；体量与工具链复杂度高，不作为 MVP 依赖 |
| [eitaar/driichi](https://github.com/eitaar/driichi) | Rust 权威服务端 + React 19 / Three.js（R3F）前端 | MIT | 联机与服务端权威架构参考；其前端组合（React 19、Vite 8、TS 7、Zustand）与本项目接近 |
| [lietxia/mahjong_graphic](https://github.com/lietxia/mahjong_graphic) | 立直麻将矢量图 / PNG，多风格、透明背景 SVG | M+ FONT LICENSE（允许商用/修改/再分发） | **当前牌面素材**：`public/assets/tiles/svg/` 下 37 张牌面 SVG，叠加在金属牌体上 |
| [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) | 立直麻将牌面 SVG / PNG，普通版与黑色版 | Public Domain（CC0） | 备选牌面素材，可直接使用并二次加工 |
| [kobalab/Majiang](https://github.com/kobalab/Majiang)（電脳麻将） | HTML5 + JavaScript 完整日麻应用 | MIT | 验证 `majiang-core` 在浏览器中的可行性；2D UI 与联机服务器可作参考 |
| [MahjongRepository/mahjong](https://github.com/MahjongRepository/mahjong) | Python 手牌计算库（向听、和了、符点） | MIT | 外部校验器（oracle）与测试用例参考，不进入浏览器运行时 |
| [livewing/mahjong-calc](https://github.com/livewing/mahjong-calc) | TypeScript + React PWA 点数计算器 | MIT | 算点 UI 与规则展示参考，不是完整对局引擎 |
| [Equim-chan/Mortal](https://github.com/Equim-chan/Mortal) | Rust + 深度强化学习日麻 AI | AGPL-3.0 | 未来强 AI 方向；许可证与部署成本不适合 MVP |

更完整的对比、许可证提醒和逐项分析见 [docs/tech-stack.md](docs/tech-stack.md)。

## 炫酷表现技术路线（SearXNG 调研）

在完成基础技术选型后，又用 SearXNG 检索了 2026 年的 WebGPU/Three.js 表现技术与同类 3D 麻将项目，结论是：**「炫酷」主要靠渲染管线组合、镜头语言和演出节奏，而不是堆满屏后处理。**

- **视觉方向**：推荐「和风霓虹电影感」——深夜雀庄、黑漆牌桌、暖灯笼 + 青色霓虹边光、象牙白 PBR 牌面、金/赤点缀；「月下赛博和风」作为赛季/终局主题，「番剧/漫画风」留给后续角色路线。
- **管线**：Three.js `WebGPURenderer` + TSL + `RenderPipeline`（MRT）；选择性 Bloom 只让立直棒、赤宝牌、宝牌指示牌、和牌大字等自发光元素泛光；SSR、GTAO、DoF、运动模糊按档位与演出开启；TSL Compute 粒子做金粉、纸花、墨尘、光带。
- **优先级**：先做镜头运动/缓动/微震屏/音效对点、选择性 Bloom、墨书大字与和牌倒牌/聚光；再做光柱/冲击波/拖光/金粉，以及 SSR、GPU 粒子、DoF；手模/VRM 角色、GTAO/SSGI、物理装饰后置。
- **性能**：Ultra / High / Standard / Low 四档；普通对局只开 Bloom + 调色，重效果只在演出或高质量档开启；WebGL2 回退关闭 compute/SSR 等重能力；目标 60fps、首屏资源 < 20 MB。
- **可读性红线**：牌面永远清晰；所有特效可分级、可跳过、可关闭，并尊重 `prefers-reduced-motion`。

完整调研、官方示例清单、分阶段落地和「炫酷性价比」排序见 [docs/visual-tech-route.md](docs/visual-tech-route.md)。

## 技术栈

| 层 | 选择 | 版本（2026-12-15 查询） | 说明 |
| --- | --- | --- | --- |
| 运行时 | Node.js 26 LTS（或 24 LTS） | — | Vite 8 要求 `^20.19.0 \|\| >=22.12.0`；不要以当前机器的 Node 27 alpha 为基线 |
| 包管理 | npm（当前单包） | npm 12.2.3 | 当前实现为单包项目；`pnpm workspace` / `packages/*` 是 3D 阶段的可选拆分 |
| 语言 | TypeScript（strict） | 7.0.2 | 规则内核通过适配层获得完整类型 |
| 构建 | Vite + `@vitejs/plugin-react` | 8.4.3 / 6.3.1 | 已验证 Vite 8 可打包 `three/webgpu` + 规则内核 |
| UI | React + Zustand | 19.3.1 / 5.1.0 | React 只负责 HUD、菜单、设置；不进入 60fps 渲染热路径 |
| 3D | Three.js `WebGPURenderer` + Node Material | 0.187.0 | 3D 自动麻将桌；金属牌体 + SVG 牌面叠加 + PMREM 环境反射；WebGPU 优先，自动回退 WebGL2；TSL/RenderPipeline、Bloom/SSR/VFX 待下一阶段 |
| 规则内核 | `@kobalab/majiang-core`（MIT） | 1.4.1 | 已接入并通过 `src/core/riichiEngine.ts` 适配层隔离 |
| AI | `@kobalab/majiang-ai`（MIT） | 1.3.0 | 已接入；当前 3D/2D 均在主线程运行，后续迁移 Web Worker |
| 测试 | Vitest + jsdom（当前）；Playwright（后续 E2E） | 5.1.2 / 29.0.0 / 1.66.0（规划） | 规则/适配层单测、组件渲染、jsdom 交互；3D 阶段再加浏览器 E2E |
| 质量 | `tsc --noEmit`（当前）；Biome（后续） | 2.6.11（规划） | 当前用 TypeScript 严格检查；格式化/lint 工具后续接入 |
| 音频 | Web Audio API | — | 先做轻量音频管理器，不引入重型音频引擎 |
| 联机（后续） | 权威服务端 + WebSocket | — | 本地引擎视图/事件协议保持一致，后续可迁移到服务端 |

**关键取舍**

- **渲染用 Three.js，不用 R3F 作为核心**：React 只画 HUD，3D 场景由独立 `TableScene` 直接管理。这样对 `WebGPURenderer`、材质和自定义动画队列的控制更直接，也避免 React 重渲染影响帧率。
- **规则先用成熟内核，不自研全套规则**：立直麻将最容易出错的是役种、符点、振听、杠宝牌与流局边界。当前已用 MIT 的 `majiang-core` 跑通 2D 测试台与 3D 自动麻将桌；若后续遇到内核无法覆盖的规则或定制需求，再考虑 fork/自研 TypeScript 内核，并用其测试数据做差分校验。
- **WebGPU 是优先项，不是硬依赖**：Three.js 官方手册目前仍把 `WebGPURenderer` 标为实验状态；WebGPU 在 Firefox 等浏览器上的支持仍不完整（截至 2026-12，web-platform-dx 仍列为未支持、未进入 Baseline）。因此从第一天就保留 WebGL2 回退和双后端测试。
- **炫酷靠组合，不靠堆效果**：选择性泛光 + 自发光 + 镜头运动 + 墨书大字 + 少量高质量粒子/冲击波，优先于全屏重后处理；所有效果按档位开关，先保证牌面清晰和 60fps。
- **3D 先程序化、先自动麻将桌**：不依赖外部 3D 模型，桌体/牌体/控制台用 Three.js 几何，桌布/控制台用 CanvasTexture，牌面用 `mahjong_graphic` SVG 叠加在金属牌体上；先保证 136 张牌、四家布局、自动发牌/切牌/鸣牌演出与可玩性，再换精细美术。
- **AI 最终必须离开主线程**：本地验证中，四个 AI 同步跑完一场东风战约 8.5 秒；当前 3D/2D 仍把 `majiang-ai` 放在主线程（AI 回合可能有短暂卡顿），后续迁移到 Web Worker。
- **2D 测试台保留为快速验证/降级**：CSS 文字牌面、简单面板布局；当 3D 初始化失败或需要调试规则时可直接切回 2D。

## 架构

```mermaid
flowchart LR
  subgraph HUD["React HUD（非热路径）"]
    UI["菜单 / 分数 / 操作按钮"]
    Store["Zustand 视图 Store"]
  end

  subgraph ORCH["对局编排"]
    Ctl["GameController"]
    Core["src/core<br/>规则适配层 + 类型 + 种子 RNG"]
    AI["majiang-ai<br/>当前主线程 · Worker 规划"]
  end

  subgraph RENDER["Three.js 表现层"]
    Presenter["表现队列 / 事件映射"]
    Scene["TableScene<br/>WebGPURenderer → WebGL2 回退"]
  end

  UI <--> Store
  Store <--> Ctl
  Ctl <--> Core
  Core <--> AI
  Ctl --> Presenter --> Scene
```

**核心原则**

1. **规则与表现分离**：`src/core` 不依赖 Three.js、React 或 DOM；UI 只消费视图与合法操作提示，不自己计算“能不能和”“几张符”。
2. **事件驱动，可复现**：当前已支持种子牌山与视图快照；带序号的事件日志、操作日志与完整回放 UI 待后续补齐。
3. **单一权威状态**：单机时权威状态在本地 `core`；联机时移到服务端，前端仍消费同样的视图/事件协议。
4. **隐藏信息隔离**：HUD、渲染器、AI 只拿到各自允许看到的信息；对手手牌和牌山不进入前端视图（调试模式除外）。
5. **AI 在 Worker（规划）**：最终 AI 只拿自己的视角并在 Worker 异步返回操作；当前 3D/2D 均暂在主线程运行。
6. **后端可切换**：`?renderer=webgl` 或设置项可强制 WebGL2，方便回归测试与低端设备降级。

## 当前目录

```text
.
├─ src/
│  ├─ core/
│  │  ├─ riichiEngine.ts    # 规则内核适配层：PausableGame、HumanPlayer、GameView、视图构建、种子牌山
│  │  ├─ rulePresets.ts     # 映射到 majiang-core 的规则预设
│  │  ├─ tiles.ts           # 牌码/副露解析、中文役种名、按钮标签
│  │  ├─ legal.ts           # 手牌点击 → 切牌/摸切/立直动作编码
│  │  ├─ types.ts           # 视图、合法操作提示、结算、观察者接口
│  │  ├─ tiles.test.ts
│  │  ├─ legal.test.ts
│  │  └─ riichiEngine.test.ts
│  ├─ game/
│  │  ├─ controller.ts      # 启动/新对局/提交操作/继续/速度控制
│  │  └─ store.ts           # Zustand 视图状态
│  ├─ render/
│  │  ├─ TableScene.ts      # 3D 自动麻将桌：WebGPURenderer、牌池、镜头、拾取、状态驱动动画
│  │  ├─ layout.ts          # 座位/手牌/牌河/副露/牌山/槽位布局数学
│  │  ├─ tileArt.ts         # 牌面 SVG 加载/栅格化、桌布、中央控制台、骰子 CanvasTexture
│  │  ├─ layout.test.ts
│  │  └─ tableScene.test.ts # 模拟渲染器下的场景初始化/同步/WebGL2 回退测试
│  ├─ ui/
│  │  ├─ App.tsx            # 3D/2D 视图切换与对局控制
│  │  ├─ Table3D.tsx        # 3D 场景 React 挂载、动态加载与错误处理
│  │  ├─ Table3DHud.tsx     # 3D HUD：座位卡、局况、宝牌、后端标识、操作栏
│  │  ├─ ActionBar.tsx      # 2D/3D 共用操作提示与按钮
│  │  ├─ SeatPanel.tsx      # 四家面板：手牌/暗牌、副露、牌河
│  │  ├─ CenterPanel.tsx    # 局况、宝牌、提示与操作按钮
│  │  ├─ ResultOverlay.tsx  # 局结算与终局顺位
│  │  ├─ Tile.tsx           # 2D CSS 牌面
│  │  ├─ appSmoke.test.ts   # 组件服务端渲染冒烟
│  │  └─ app.dom.test.ts    # jsdom 交互测试
│  ├─ types/majiang.d.ts    # 规则内核/AI 的最小模块声明
│  ├─ main.tsx
│  └─ styles.css
├─ docs/
│  ├─ tech-stack.md
│  └─ visual-tech-route.md
├─ public/assets/tiles/svg/  # 37 张 mahjong_graphic 牌面 SVG（透明背景）
├─ public/assets/tiles/README.md  # 牌面来源与 M+ FONT LICENSE
├─ THIRD_PARTY_NOTICES.md    # 第三方依赖与素材许可
├─ index.html
├─ package.json
├─ tsconfig.json
└─ vite.config.ts
```

3D 场景通过动态 `import()` 按需加载（独立 chunk），2D 模式不会加载 Three.js；后续再考虑 `apps/web` / `packages/*` 拆分与 AI Worker。

## 路线图

- [x] **Phase 0 · 调研与选型**：GitHub 参考项目调研、技术栈对比、风险清单、SearXNG 炫酷表现技术调研、README 与文档。
- [x] **Phase 1 · 核心与 2D 测试台**
  - [x] 接入 `@kobalab/majiang-core` + `majiang-ai`；完成人类操作提示（自摸/荣和/立直/吃碰杠/抢杠/九种九牌/跳过）与 AI 自动行动。
  - [x] 东风战完整循环、局间暂停、结算、终局顺位；支持东风战/半庄、速度切换、种子牌山。
  - [x] 2D 测试界面（四家面板、手牌、暗牌、牌河、副露、宝牌、操作按钮、结算弹层）。
  - [x] 单测/组件渲染/jsdom 交互测试与生产构建。
  - [ ] AI 迁移到 Web Worker（当前 3D/2D 均在主线程）。
  - [ ] 真实浏览器自动化/手工回归（当前沙箱无法启动 headless Chrome/Edge，仅做 jsdom 验证）。
- [ ] **Phase 2 · 3D 自动麻将桌（进行中）**
  - [x] 程序化 3D 自动麻将桌：桌体/牌山/手牌/牌河/副露/中央控制台/骰子/立直棒/轨道相机。
  - [x] 136 张牌槽位、状态驱动移动、发牌/摸牌/切牌/鸣牌基础动画、点击 3D 手牌切牌。
  - [x] WebGPU 优先 + WebGL2 回退 + 后端标识 + 2D 测试台切换。
  - [x] 布局测试 + 模拟渲染器下的场景初始化/同步/回退测试。
  - [ ] 真实浏览器 WebGPU/WebGL2 视觉与性能回归（当前沙箱无法启动 headless Chrome/Edge）。
  - [ ] 视觉 Spike：选择性 Bloom（立直棒/赤宝牌/宝牌）、TSL 粒子/光柱、和牌镜头与墨书大字、质量档位。
- [ ] **Phase 3 · 3D MVP 打磨**
  - 精细桌体/牌面美术（Blender 或 CC0 资产）、更完整的逐事件动画时间线（发牌/摸牌/切牌/鸣牌/立直/杠/和牌/流局）。
  - 基础炫酷演出：选择性 Bloom、和牌倒牌/聚光、光柱/冲击波、镜头推拉；音效与操作反馈。
  - 规则边角用例、AI Worker、移动端基础适配与双后端验证、性能优化（实例化/合批）。
- [ ] **Phase 4 · 打磨 / 联机（可选）**
  - Wow 层：SSR 漆面反射、GTAO、DoF/运动模糊、TSL Compute 粒子、役满专属演出、主题包；音效与语音、动画加速与跳过、无障碍与键盘操作。
  - 牌谱回放、统计、性能优化；权威服务端、房间、断线重连、观战与更强 AI（评估 Mortal 的 AGPL 约束）。

## 快速开始

在项目根目录执行（当前机器使用 npm；`pnpm` 不可用）：

```bash
npm install
npm run dev       # 本地开发，默认 http://127.0.0.1:5173/
npm test          # 单测 + 组件渲染 + jsdom 交互测试
npm run typecheck # tsc --noEmit
npm run build     # 类型检查 + 生产构建
```

## 开发环境

- **推荐基线**：Node.js 26 LTS（或 24 LTS）；当前机器为 Node `v27.0.0-alpha.0.0.0` + npm 12.2.3，`pnpm` 命令不可用，因此当前用 npm 单包运行。Vite 8 要求 Node `^20.19.0 || >=22.12.0`。
- **已验证**：`npm test` 共 8 个测试文件、25 个测试通过（含完整东风战自动对局、HumanPlayer 合法操作提示、3D 布局数学与王牌分区/消耗顺序、模拟渲染器下的 TableScene 初始化/同步/WebGL2 回退、37 张 SVG 资产完整性、组件服务端渲染、牌河分组、jsdom 交互）；`npm run build` 通过（主包约 318 KB / gzip 98 KB；3D 动态 chunk 约 876 KB / gzip 239 KB；CSS 约 18.8 KB / gzip 5 KB）；`npm run dev` 可正常返回页面、3D 模块与 SVG 牌面（HTTP 200）。
- **尚未验证**：真实浏览器 GPU 中的 3D 画面、光照/阴影/材质观感、WebGPU 与 WebGL2 实际帧率（当前沙箱无法启动 headless Chrome/Edge，仅做了模拟渲染器与 jsdom 测试）；半庄完整对局与全部边角规则；AI Worker。

## 已知限制（3D 自动麻将桌 / 2D 测试台）

- 3D 场景是**程序化低模原型**：桌体/控制台/骰子为程序化几何，牌体为金属 PBR 材质并带程序化 PMREM 环境反射，牌面为 `mahjong_graphic` SVG 叠加层；没有外部 3D 模型、Bloom/SSR/TSL 粒子；灯光/金属反射/曝光参数需要真实浏览器里继续调校。
- 真实浏览器 GPU 画面尚未自动验证：已用模拟渲染器测试场景初始化、状态同步、帧循环与 WebGL2 回退，但最终视觉/帧率请在浏览器里实测。
- 3D 动画是状态驱动的近似过渡（新牌从牌山/手牌/牌河飞入），不是逐事件精确动画队列；和牌/立直/役满专属演出、音效尚未实现。
- 3D 仅基础指针操作（拖动旋转、滚轮缩放、双击复位、点击手牌）；未做双指缩放、触控优化与移动端质量档位。
- AI 在主线程运行，AI 连续行动时可能有短暂卡顿；迁移到 Worker 已列入后续收尾。
- 只做了东风战完整自动对局测试；半庄、三荣流局、包（パオ）、四杠散了等边角规则尚未逐一用例覆盖。
- 规则预设当前为无西入/延长（`延長戦方式=0`），后续可配置。
- 没有音效、牌谱回放 UI 与联机；真实浏览器自动化受当前沙箱限制，建议在本机浏览器打开 `http://127.0.0.1:5173/` 手工验证 3D 画面与交互。

## 许可证与素材

- **代码许可证**：建议 MIT，待项目所有者确认后添加 `LICENSE`。
- **规则内核与 AI**：`@kobalab/majiang-core`、`@kobalab/majiang-ai` 为 MIT；分发时保留版权与许可声明。
- **牌面素材**：当前使用 [lietxia/mahjong_graphic](https://github.com/lietxia/mahjong_graphic)（M+ FONT LICENSE，允许商用/修改/再分发；来源与许可见 [public/assets/tiles/README.md](public/assets/tiles/README.md)）；备选 [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)（CC0）。
- **明确不复制的内容**：
  - `saki-mahjong` 未声明许可证（默认保留所有权利），仅作架构与体验参考，不复制代码、牌面、角色模型、字体或音频。
  - `autotable` 的代码是 MIT，但牌图是 CC BY-NC-SA（非商用），本项目不使用其牌图。
  - `webgpu-mahjong-demo` 未声明许可证，不复制其代码与素材。
- **商标与关联**：本项目与雀魂、天凤、M-league 等商业产品或赛事无关，不使用其名称、Logo、角色、语音或美术素材。
- 第三方依赖与素材许可已记录在 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，发布前继续按需补充。

## 文档

- [技术栈调研与选型](docs/tech-stack.md)：参考项目逐项分析、渲染/规则/AI/UI 对比、WebGPU 风险、规则范围、验证记录与待确认问题。
- [炫酷 3D 表现技术路线](docs/visual-tech-route.md)：SearXNG 调研、视觉方向、渲染管线、VFX/镜头/资产路线、质量档位与分阶段落地。
