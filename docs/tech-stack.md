# 技术栈调研与选型（Phase 0）

> 调研日期：2026-12-15  
> 状态：已完成调研、选型与最小技术验证；核心适配层、2D 测试台（见 6.5）与程序化 3D 自动麻将桌（见 6.6）已实现；真实浏览器 GPU 视觉/性能回归待做。  
> 配套文档：[README.md](../README.md)、[炫酷 3D 表现技术路线](visual-tech-route.md)

## 0. 结论摘要

1. **没有可直接复用的「完整立直规则 + 3D 网页 + WebGPU + 中文」开源项目。** 最接近的组合是：
   - 规则：`kobalab/majiang-core`（MIT，JS，成熟且仍在维护）
   - 3D 参考：`saki-mahjong`（Three.js 网页日麻，但未声明许可证、非 WebGPU）与 `autotable`（Three.js 牌桌，代码 MIT）
   - WebGPU 可行性：`wernerburat/webgpu-mahjong-demo`（Babylon.js + WebGPU，但 2023 年 10 月后未再更新、无完整规则）
   - 素材：`FluffyStuff/riichi-mahjong-tiles`（CC0 牌面）
2. **推荐技术栈**：
   - Vite 8 + TypeScript 7 + React 19（只做 HUD）+ Zustand 5
   - Three.js 0.187 `WebGPURenderer` + TSL + `RenderPipeline`；WebGPU 不可用时自动回退 WebGL2；炫酷表现路线见 [visual-tech-route.md](visual-tech-route.md)
   - `@kobalab/majiang-core` 1.4.1 + `@kobalab/majiang-ai` 1.3.0，放在强类型适配层之后；AI 放 Web Worker
   - Vitest 5 + Playwright 1.66；pnpm workspace；Node 26 LTS（或 24 LTS）
3. **最大风险**：
   - Three.js `WebGPURenderer` 官方仍标为实验状态，且 WebGPU 在 Firefox 等浏览器上的支持仍不完整/未进入 Baseline → **WebGL2 回退是硬要求**。
   - `majiang-core` 是 CommonJS、无 TypeScript 类型、日文文档、回调式对局流程 → 必须先做适配层 Spike，设定明确的 go/no-go。
   - 规则映射（返点/顺位马、三荣、西入、包、流し満貫等）必须冻结成可测试的规则表，不能靠默认值“差不多”。
4. **后续 Spike 的 go/no-go 核心问题**：
   - 浏览器里 `WebGPURenderer` 能否稳定渲染牌桌（含阴影、贴图、交互）？WebGL2 回退是否同样可用？
   - 选择性 Bloom、一个 TSL 粒子/光柱与一个镜头推拉能否在 WebGPU 下工作，并在 WebGL2 下可接受降级？
   - `majiang-core` 能否在浏览器中支持“人类异步操作 + AI Worker + 种子牌山 + 可重放”？
   - 若任一为否，是否有明确备选方案（WebGLRenderer 或自研 TS 规则内核）？

## 1. 调研方法

- 通过 GitHub REST API 检索仓库、读取仓库元数据、README、`package.json`、目录树与源码；通过 jsDelivr 读取部分原始文件。
- 通过 npm registry 查询 2026-12-15 当天的 `latest` 版本；通过官方 Three.js 手册与 web-platform-dx 查询 WebGPU 能力与兼容性。
- 在临时目录（`.spike`，已清理）安装候选包，做了三项最小验证：AI 自动对局、Vite 生产打包、`three/webgpu` 导出检查。
- 星数、更新时间、许可证均为 2026-12-15 的快照；许可证信息以仓库元数据与 README 为准，不构成法律意见。
- GitHub 仓库搜索 `riichi mahjong 3d` 与 `mahjong webgpu` 在调研日各只命中 1 个仓库，说明“立直麻将 + 3D + WebGPU”的交叉方向缺少成熟项目；因此把调研扩展到规则引擎、牌桌模拟器、WebGPU 渲染 Demo 与素材库。

## 2. GitHub 参考项目

### 2.1 规则内核与 AI

| 项目 | 快照（2026-12-15） | 技术 / 定位 | 许可证 | 结论 |
| --- | --- | --- | --- | --- |
| [kobalab/majiang-core](https://github.com/kobalab/majiang-core) | 82 stars；v1.4.1（2026-04-12）；无运行时依赖 | JavaScript（CommonJS），手牌/牌山/牌河/对局流程/向听/和了拆分/符点/役种/规则配置 | MIT | **首选规则内核候选**，需适配层 |
| [kobalab/majiang-ai](https://github.com/kobalab/majiang-ai) | v1.3.0；依赖 `majiang-core ^1.3.4` | `Majiang.Player` 的具体 AI 实现，`電脳麻将` 使用 | MIT | **MVP AI 首选**，放 Worker |
| [kobalab/Majiang](https://github.com/kobalab/Majiang)（電脳麻将） | 748 stars；最近推送 2026-10-20 | HTML5 + JS 完整日麻应用，包含 2D UI、AI、联机服务器等子包 | MIT | 证明内核可在浏览器运行；也是 MIT 生态参考 |
| [smly/RiichiEnv](https://github.com/smly/RiichiEnv) | 117 stars；最近推送 2026-12-12 | Rust 内核 + Python 绑定 + WASM + TypeScript 2D/3D Viewer；四人/三人；MJAI/Mortal 兼容 | Apache-2.0 | 规则测试向量与未来强 AI 参考；体量与工具链复杂度高，不作 MVP 依赖 |
| [MahjongRepository/mahjong](https://github.com/MahjongRepository/mahjong) | 502 stars；最近推送 2026-12-14 | Python 手牌计算库（向听、和了、符点）；README 称已在 2600 万+ 四人和 840 万+ 三人天凤牌谱上验证 | MIT | 外部校验器（oracle）与测试参考，不进入浏览器运行时 |
| [livewing/mahjong-calc](https://github.com/livewing/mahjong-calc) | 80 stars；最近推送 2025-02-18 | TypeScript + React PWA，立直麻将点数计算器 | MIT | 算点展示与规则 UI 参考；不是完整对局引擎 |
| [Equim-chan/Mortal](https://github.com/Equim-chan/Mortal) | 1643 stars；最近推送 2025-09-28 | Rust + 深度强化学习日麻 AI | AGPL-3.0 | 未来强 AI 方向；许可证与部署成本不适合 MVP |

**`majiang-core` 的已确认细节**

- 导出类：`Shoupai`、`Shan`、`He`、`Board`、`Game`、`Player`、`Util`（向听与和了计算）、`rule`。
- 规则可配置项很完整，`lib/rule.js` 包含：
  - 点数：`配給原点`、`順位点`、`連風牌は2符`
  - 赤牌/食断/食替：`赤牌`、`クイタンあり`、`喰い替え許可レベル`
  - 局数：`場数`、`途中流局あり`、`流し満貫あり`、`ノーテン宣言あり`、`ノーテン罰あり`、`最大同時和了数`、`連荘方式`、`トビ終了あり`、`オーラス止めあり`、`延長戦方式`
  - 立直/宝牌：`一発あり`、`裏ドラあり`、`カンドラあり`、`カン裏あり`、`カンドラ後乗せ`、`ツモ番なしリーチあり`、`リーチ後暗槓許可レベル`
  - 役满：`役満の複合あり`、`ダブル役満あり`、`数え役満あり`、`役満パオあり`、`切り上げ満貫あり`
- 源码确认的集成注意点：
  - `package.json` 为 CommonJS（`main: lib/index.js`），没有 `types` 字段，仓库中也没有 `.d.ts`。
  - `Shan` 构造时直接用 `Math.random()` 洗牌；`Game.kaiju()` 未传起家时也用 `Math.random()`。要做种子/重放，适配层需自行构造牌山或临时替换随机源。
  - `Game` 通过 `Player.action(msg, callback)` 异步回调驱动，使用 `setTimeout` 与 `dwell`/`wait`；不是纯同步 reducer。
  - 测试数据量较大：`test/data/hule.json` 约 3.5 MB、`script.json` 约 1.1 MB、四份 `xiangting_*.json` 各约 0.9 MB，适合做回归与差分测试（MIT）。
- 单维护者、日文文档、回调式 API、无类型声明是主要集成成本；但其规则覆盖与成熟度明显高于从零实现。

### 2.2 3D 与网页客户端

| 项目 | 快照（2026-12-15） | 技术栈 | 许可证 | 可借鉴 / 注意事项 |
| --- | --- | --- | --- | --- |
| [chaseyun-ai/saki-mahjong](https://github.com/chaseyun-ai/saki-mahjong) | 0 stars；最近推送 2026-12-05 | TypeScript 5.9 + Vite 6 + Three.js 0.170 + Vitest + `@pixiv/three-vrm`；无 UI 框架 | **未声明** | 最接近目标的 3D 网页日麻：3D/2.5D/2D 牌桌、牌河/副露/手牌/牌山、切牌/鸣牌/立直/和牌动画、规则引擎与表现分离。使用 `THREE.WebGLRenderer`（非 WebGPU）。`table3d.ts` 约 354 KB，整体含 65 个角色、49 个能力，复杂度高。**无许可证：代码、角色模型、牌面、字体、音频均不可复制**，仅作架构与体验参考 |
| [pwmarcz/autotable](https://github.com/pwmarcz/autotable) | 98 stars；最近推送 2025-11-15 | TypeScript + Three.js 0.179 + Parcel + jQuery/Bootstrap；WebSocket 服务端 | 代码 MIT；牌图 **CC BY-NC-SA** | 联机牌桌模拟器（不自动判规则）。`Thing`（牌/棒/标记）、`Slot`（位置）、`Setup`、`MainView`、`ThingGroup`（InstancedMesh）拆分清晰，适合学习 3D 牌桌数据模型与批量渲染。不要使用其非商用牌图 |
| [wernerburat/webgpu-mahjong-demo](https://github.com/wernerburat/webgpu-mahjong-demo) | 1 star；最近推送 2023-10-06 | TypeScript + Vue 3 + Pinia + Vite 4 + Babylon.js 6（core/gui/havok/inspector） | **未声明** | 以 `WebGPUEngine`（Babylon.js）渲染麻将牌与桌面的 Demo，包含牌面贴图与 GLB 模型；没有完整对局规则，2023 年 10 月后未再更新。仅用于证明 WebGPU 渲染麻将牌可行，不复制代码/素材 |
| [eitaar/driichi](https://github.com/eitaar/driichi) | 0 stars；最近推送 2026-12-01 | Rust 工作区 + 权威服务端；前端 React 19.3 + Vite 8.3 + TS 7.0.2 + Three.js 0.186 + `@react-three/fiber` 9.4.2 + Zustand 5.0.12 + GSAP + PixiJS | MIT | 人类 / mjai bot / MCP LLM 混桌、服务端权威合法操作、回放与 benchmark。**前端版本组合（React 19 + Vite 8 + TS 7 + Three 0.186）与本项目高度接近**，可作联机架构与工程化参考；未发现 WebGPU 路径 |
| [smly/RiichiEnv](https://github.com/smly/RiichiEnv) | 117 stars；最近推送 2026-12-12 | Rust 内核 + PyO3 + WASM + TypeScript Viewer（esbuild/Vitest） | Apache-2.0 | 其 3D 回放 Viewer 与 WASM 桥接可参考；规则与测试覆盖强，但 Python/RL 优先，不适合作为本项目的直接前端依赖 |

### 2.3 素材

| 项目 | 快照 | 许可证 | 结论 |
| --- | --- | --- | --- |
| [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) | 625 stars；最近推送 2024-06-15 | README 明确为 **Public Domain（CC0）** | 普通版与黑色版 SVG/PNG，含万、筒、索、字牌与赤牌；**牌面首选素材**，可预生成图集 |
| `kobalab/Majiang` 的牌图与音声 | 见其 README 致谢 | 来自第三方网站，条款需单独核对 | 不直接复制；若要使用须逐项确认许可 |
| `autotable` 牌图 | 见其 README | CC BY-NC-SA（非商用） | 不使用 |
| 雀魂、天凤等商业产品 | 闭源 | 版权/商标 | 只做体验基准，不使用名称、Logo、角色、语音、美术 |

### 2.4 调研结论

- **没有“下载即用”的完整方案**。`saki-mahjong` 是最接近的成品，但不能合法复用且不是 WebGPU；`webgpu-mahjong-demo` 只证明渲染可行；`autotable` 不自动判规则；`majiang-core` 提供成熟规则但完全没有 3D。
- **最短路径是组合**：MIT 规则内核 + 自研强类型适配层 + 自研 3D 表现层 + CC0 牌面。
- **许可证风险要前置管理**：MIT/Apache-2.0 代码保留声明即可；无许可证项目一律不复制；非商用素材不使用。

## 3. 技术栈对比与决策

### 3.1 渲染层

| 方案 | WebGPU | WebGL2 回退 | 生态与可控性 | 主要风险 | 结论 |
| --- | --- | --- | --- | --- | --- |
| **Three.js 0.187 `WebGPURenderer` + TSL** | 原生 WebGPU 后端 | 自动回退到 WebGL2 后端，`forceWebGL` 可强制 | 生态最大；3D 牌桌/牌类示例多；直接控制场景图、材质、动画 | 官方仍标实验；旧 `ShaderMaterial` / `onBeforeCompile` / `EffectComposer` 不适用；版本迭代快 | **采用** |
| Babylon.js 9.x WebGPU | 引擎级 WebGPU 支持成熟，PBR/GUI/物理齐全 | 有 WebGL 回退 | 功能全，但更重；需要学习整套引擎 API | 本项目不需要物理/完整引擎；麻将牌桌参考少且现有 Demo 较旧 | 备选；若未来要强 PBR/物理或 WebGPU-only 可重新评估 |
| 原生 WebGPU | 完全控制、最高上限 | 需自行实现 WebGL2 路径 | 需要自己处理数学库、材质、阴影、拾取、后期 | 工作量与风险过大，偏离游戏目标 | 不采用 |
| Three.js `WebGLRenderer` 仅 WebGL2 | 无 | 本身就是 WebGL2 | 最成熟稳定 | 不满足“最好支持 WebGPU”的目标 | 仅作为最终降级备选；注意材质系统与 `WebGPURenderer` 不同，切换不是零成本 |

**官方资料确认的 Three.js 事实（r187）**

- 入口：`import * as THREE from 'three/webgpu'`；TSL 从 `three/tsl` 导入。
- `WebGPURenderer` 默认使用 WebGPU 后端；不可用时自动回退 WebGL2；`forceWebGL: true` 可强制 WebGL2。
- 初始化是异步的：使用 `setAnimationLoop()` 时会在首帧前自动初始化；若自己管理 `requestAnimationFrame` 或需要在初始化阶段使用，必须 `await renderer.init()`。
- 不支持基于 `ShaderMaterial`、`RawShaderMaterial`、`onBeforeCompile()` 的自定义材质；不支持旧的 `EffectComposer`，应使用配套的 Node Material 与 TSL 后处理栈。
- 官方手册仍称其处于 “experimental state”，并提示可能缺少特性或在某些场景下 `WebGLRenderer` 性能更好；同时 `WebGLRenderer` 仍在维护，但新功能主要集中在 `WebGPURenderer`。
- 本地验证：`three@0.187.0` 的 `three/webgpu` 入口导出 `WebGPURenderer`、`MeshStandardNodeMaterial` 等；**不导出 `WebGLRenderer`**；`three/tsl` 有 819 个导出。Vite 8.4.3 可正常打包。

**决策**：采用 Three.js `WebGPURenderer`，但按“实验性依赖”管理：

- 精确锁定 `three@0.187.0`；升级前阅读 Migration Guide 并跑双后端冒烟。
- 不使用旧 `ShaderMaterial` / `EffectComposer` 写法；自定义效果统一用 TSL/Node Material。
- MVP 不做重型后处理；优先保证牌面可读性、阴影与流畅度。
- 渲染器工厂统一封装 WebGPU/WebGL2 初始化、失败重试、后端标识与 `forceWebGL` 开关。
- 如果 3D 表现层 Spike 发现 `WebGPURenderer` 在目标设备上不可用或阻塞，则降级到 `WebGLRenderer`（需要重写材质/后处理）或重新评估 Babylon.js；这是明确的决策门，而不是无限期修补。

### 3.2 UI 与状态管理

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| **React 19 + Zustand 5（只做 HUD）** | 生态成熟、组件化、测试方便；团队协作成本低；Driichi 等同类项目已验证相近版本组合 | 包体比原生大；需要约束“不要用 React state 驱动每帧渲染” | **采用** |
| 原生 TypeScript + DOM（Saki / Autotable 风格） | 包体最小、完全可控、无框架重渲染 | 菜单/设置/结算等 UI 样板代码多；团队协作与可访问性成本高 | 备选；若后续发现 React 包体或复杂度不划算可局部替换 |
| Vue 3 / Svelte 5 | 轻量、响应式好、开发体验好 | 与当前选定的 Three/React 生态和参考项目一致性较弱 | 不采用；除非团队更熟悉 |

**约束**

- React 只管理：主菜单、设置、HUD（局况、分数、宝牌、操作按钮）、结算弹窗、调试面板。
- 3D 场景由 `apps/web/src/render/TableScene` 直接管理；不把 Three 对象放进 React state。
- 不使用 `@react-three/fiber` 作为核心渲染层：Driichi 用了 R3F，但本项目要优先保证 `WebGPURenderer` + TSL + 自定义动画队列的可控性；R3F 对 WebGPU 渲染器的支持与版本耦合需要额外验证，收益不足以抵消风险。
- Zustand 只保存 UI 需要的派生视图；引擎每帧/每步事件直接驱动 `TableScene` 与动画队列，不经过 React 重渲染。

### 3.3 规则内核

| 方案 | 规则完整度 | 集成成本 | 许可证 | 结论 |
| --- | --- | --- | --- | --- |
| **`@kobalab/majiang-core` 适配层** | 高：完整对局流程、向听、和了拆分、符点、役种、丰富规则开关；電脳麻将长期使用 | 中：CommonJS、无类型、日文文档、回调模型；需写类型与桥接 | MIT | **首选；已用于 2D 测试台（见 6.5），继续补边角用例** |
| 自研 TypeScript 内核 | 取决于投入；可完全类型化、事件溯源、规则定制 | 高：役种/符点/振听/杠/流局/包等边界多，测试量大 | 自有 | 备选；若适配失败则启动，用 `majiang-core`/`mahjong` 测试数据做差分 |
| RiichiEnv（Rust → WASM） | 高；四人/三人；已有 WASM 与测试 | 高：Rust 工具链、WASM 构建、协议适配、包体与调试成本 | Apache-2.0 | 不作 MVP 依赖；适合未来需要统一服务端/ML 生态时评估 |
| `livewing/mahjong-calc` | 仅点数计算 | 中 | MIT | 参考算点逻辑与 UI，不作为对局引擎 |

**为什么先用 `majiang-core` 而不是直接自研**

- 立直麻将的难点不是“摸一张打一张”，而是役种组合、符数、振听、立直后暗杠、抢杠、岭上开花、杠宝牌/里宝牌、双荣/三荣、流局听牌、包（责任支付）等边角。
- `majiang-core` 已经在真实产品中运行多年，且有大量测试数据；直接自研的隐性成本很高。
- 适配层可以隔离其 API 与类型缺陷；若未来要替换内核，只要适配层接口与事件模型稳定，3D 表现层与 UI 不需要重写。

**适配层契约（目标接口草案；2D 测试台已落地一版，持续演进）**

```ts
// src/core 未来对表现层暴露的稳定接口（草案）
interface RiichiEngine {
  startMatch(options: { seed: string; rule: RulePreset; humanSeat?: number }): MatchView;
  getView(seat: Seat): PlayerView;          // 只含该座位可见信息
  getLegalActions(seat: Seat): LegalAction[];
  submitAction(seat: Seat, action: LegalAction): void;
  onEvent(listener: (event: GameEvent) => void): () => void;
  exportReplay(): ReplayLog;                 // seed + commands + events
}
```

适配层必须解决的具体问题：

1. **类型**：为 `majiang-core` 写本地 `.d.ts` 或使用 `zod`/手写类型做边界校验；禁止 `any` 泄漏到 UI/渲染层。
2. **规则映射**：把中文/英文的 `RulePreset` 映射到 `Majiang.rule()` 的日文键；单独处理配给原点/返点/顺位马、连庄、延长战、最大同时和了数等语义差异（见 5.5）。
3. **种子与随机**：不直接依赖 `Math.random()`；由适配层提供种子 RNG 并构造牌山/起家，确保同一 seed + 同一操作序列可重放。
4. **异步玩家**：人类座位通过 `Player.action(msg, callback)` 挂起，等待 UI 操作；AI 座位当前在主线程返回操作，Worker 化待做；需验证不会因 `dwell`/`wait`/`setTimeout` 自动跳过或卡死。
5. **事件与视图**：把 `Game` 的 `kaiju/qipai/zimo/dapai/fulou/gang/gangzimo/kaigang/hule/pingju/jieju` 等消息转换为带 `seq` 的领域事件和每座位 `PlayerView`；隐藏信息必须过滤。
6. **节奏控制**：引擎可能跑得比动画快；展示层使用事件队列，按需节流/等待动画完成；不能把引擎 `setTimeout` 当作动画时钟。
7. **重放**：记录 seed 与每个决策（含 AI 决策），在 Node 与浏览器中可重放同一局；用于回归测试与未来牌谱功能。
8. **非法操作防御**：UI 只展示合法操作，但适配层仍需校验；为未来联机服务端权威做准备。

**适配层验收清单（2D 测试台主流程已验证，未勾选项待补）**

- [x] Node/Vitest 中可创建引擎并跑完一场四 AI 东风战（含人类自动操作、局间暂停与终局结算）。
- [ ] 人类座位可无限期等待输入；AI 座位通过 Worker 返回操作，不阻塞主线程（人类挂起已实现；Worker 待做）。
- [x] 固定 seed 牌山可复现（同一 seed 两次构造牌山一致）；完整操作序列重放与事件日志待补。
- [x] 提示生成覆盖：自摸/荣和/立直、吃/碰/明杠/暗杠/加杠、抢杠、九种九牌、跳过、鸣牌后切牌（`HumanPlayer` 单测）；整局自动对局覆盖切牌/鸣牌/局间暂停/终局。
- [ ] 边角规则全量用例：立直/一发/里宝牌、抢杠整局触发、振听、流局听牌、双荣/三荣、包（パオ）、四杠散了等仍需逐条补齐。
- [x] 主流程适配通过，不启动自研内核；保留 fork/自研 TS 内核作为后续备选。

### 3.4 AI

| 方案 | 强度 | 运行成本 | 许可证 | 结论 |
| --- | --- | --- | --- | --- |
| **`@kobalab/majiang-ai` 1.3.0** | 具备牌效与押引/防守逻辑，明显强于随机出牌（未做强度基准测试） | 纯 JS，CPU 计算；本地实测一场东风战约 8.5 秒（Node，单线程，仅参考） | MIT | **MVP 采用**；最终放 Web Worker，当前 2D 测试台暂在主线程 |
| 自研简单牌效 AI | 低-中 | 低 | 自有 | 作为降级/快速模拟用 |
| Mortal（Rust/RL） | 很强 | 重；需要额外推理环境与模型 | AGPL-3.0 | 未来评估；许可证与部署复杂，不进 MVP |

**实现要点**

- 每个 AI 座位一个 Worker（或一个 Worker 管理多个 AI 实例），主线程只收发消息。
- Worker 只接收该 AI 座位的可见信息；不能把对手手牌/牌山塞进 Worker 消息。
- 给 AI 设置思考时间上限与“快速模式”；动画播放与 AI 思考并行，但不得让 AI 结果先于当前动画状态泄露。
- 先做 Worker 协议与超时/异常回退（回退到合法随机或简单牌效），避免 Worker 失败导致对局卡死。
- 大批量规则模拟时，AI 较慢：可用更快的随机/简单策略跑不变量测试，用 `majiang-ai` 跑少量高质量回归对局。

### 3.5 构建、测试与质量

| 工具 | 版本（2026-12-15） | 用途与说明 |
| --- | --- | --- |
| Node.js | 26 LTS（或 24 LTS） | Vite 8 要求 `^20.19.0 \|\| >=22.12.0`；不要以 Node 27 alpha 为基线 |
| pnpm | 12.x（latest 12.29.0） | workspace 与 lockfile；当前机器不可用，可用 npm workspaces 过渡 |
| TypeScript | 7.0.2 | strict；Driichi 已用 TS 7.0.2 + Vite 8.3 + React 19.3，组合可行 |
| Vite | 8.4.3 | 本地已验证可打包 `three/webgpu` + `majiang-core` |
| `@vitejs/plugin-react` | 6.3.1 | peer 要求 Vite `^8.0.0`；其他 peer 为可选 |
| React / React DOM | 19.3.1 | HUD；`@types/react` 19.3.4、`@types/react-dom` 19.3.0 |
| Zustand | 5.1.0 | UI 派生状态 |
| Three.js / `@types/three` | 0.187.0 | `three/webgpu` + `three/tsl` |
| Vitest | 5.1.2 | 规则、适配层、布局/数学单测 |
| Playwright | 1.66.0 | E2E、截图、WebGL2 自动冒烟；WebGPU 需 GPU 环境或手工矩阵 |
| Biome | 2.6.11 | 格式化 + lint；类型检查仍由 `tsc --noEmit` 负责 |
| Web Audio API | 浏览器内置 | 音频播放；首次用户手势后解锁 AudioContext |

**测试金字塔**

1. **规则单测**：牌编码、向听、和了拆分、役种、符、点数、振听、流局、终局；用 `majiang-core` 的测试数据与自建用例，必要时与 `MahjongRepository/mahjong` 做差分（Python 仅用于开发期验证）。
2. **不变量模拟**：大量随机/简单 AI 对局检查牌数守恒、分数守恒、无非法动作、事件序列合法、重放一致。
3. **适配层集成测试**：人类挂起输入、AI Worker 响应、种子重放、视图隐藏信息。
4. **表现层单测**：座位坐标变换、牌河/手牌/副露布局、相机预设、动画队列时序（不依赖 WebGL/WebGPU 上下文）。
5. **E2E**：配牌 → 切牌 → 立直 → 和了/流局 → 下一局/终局；强制 WebGL2 后端跑通；WebGPU 在支持的环境中冒烟。
6. **性能与视觉**：记录 FPS、draw call、GPU 内存、首屏包体；牌桌截图对比（后期）。

### 3.6 联机（后续阶段）

- MVP 不实现联机，但协议与状态边界按“可迁移到服务端”设计。
- 推荐权威服务端模型：服务端持有完整对局状态，校验操作，按座位下发过滤后的视图与事件；客户端只做输入与表现。
- 参考 `kobalab/majiang-server`（MIT，WebSocket）或自建 Node + `ws` / Colyseus / Cloudflare Durable Objects；`driichi` 的 Rust 权威服务端可作为架构参考。
- 传输层与领域协议分离：本地 `GameController` 与远程 `RemoteGameController` 暴露相同接口；先做房间/断线重连/观战的基础设计，不在 MVP 中实现。

## 4. WebGPU 方案与风险

### 4.1 浏览器支持（2026-12 快照）

根据 web-platform-dx（Web features explorer，WebGPU 条目，2026-12-15 访问）：

- Chrome 144（桌面）、Chrome Android 121、Edge 144 支持；Safari 26 / iOS 26 支持。
- **Firefox：web-platform-dx 截至 2026-12 仍列为未支持**（部分平台/版本可能已可启用，但未进入 Baseline）；WebGPU 的 Baseline 可用性自 2026 年 1 月起被 Firefox 阻塞。
- 因此 **不能假设用户一定有 WebGPU**；WebGL2 回退是 MVP 的必需路径。

**运行时策略**

```ts
// 概念代码
const forceWebGL = params.get('renderer') === 'webgl' || settings.forceWebGL;
const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL });
await renderer.init();

// 实际后端：WebGPUBackend / WebGLBackend（r187 源码确认的布尔标识）
const isWebGPU = renderer.backend?.isWebGPUBackend === true;
```

- 页面显示当前后端（WebGPU / WebGL2）；设置项与 `?renderer=webgl` 可强制切换。
- `navigator.gpu` 不存在或 `renderer.init()` 失败时，捕获错误并重试 `forceWebGL: true`；仍失败则显示可读的降级提示，而不是白屏。
- 不要用 WebGPU 计算着色器实现规则或 AI；渲染层不需要 compute 才能成立。
- WebGPU 设备丢失（device lost）时提示刷新/回退 WebGL2；MVP 可先做最小处理。

### 4.2 Three.js WebGPURenderer 使用规范

```ts
import * as THREE from 'three/webgpu';
import { texture, uv } from 'three/tsl';

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(width, height);
renderer.setAnimationLoop(render);
document.body.appendChild(renderer.domElement);
await renderer.init(); // 自管 RAF 或在初始化阶段使用时必须
```

- **锁定版本**：`three@0.187.0`；升级时先跑 `forceWebGL` 与 WebGPU 双路径冒烟，阅读 Migration Guide。
- **材质**：使用 `MeshStandardNodeMaterial` / `MeshPhysicalNodeMaterial` 等 Node Material；自定义着色器用 TSL，不写 GLSL 的 `ShaderMaterial`。
- **后处理**：基础对局只开选择性 Bloom + 调色；SSR/GTAO/DoF 等按质量档位与演出开启；使用 `RenderPipeline` + TSL，不要引入旧 `EffectComposer` 示例。详见 [炫酷 3D 表现技术路线](visual-tech-route.md)。
- **异步初始化**：先 `await renderer.init()` 再创建依赖 GPU 的资源；加载/初始化期间显示 loading 状态。
- **资源释放**：切换对局/卸载页面时释放 geometry、material、texture、render target；建立统一 dispose 流程。
- **上下文丢失**：监听 canvas/webgpu 错误；WebGL2 回退路径同样需要处理 context lost。

> 选择性 Bloom、SSR/GTAO/DoF、TSL Compute 粒子、镜头/墨书/音效演出、质量档位与「炫酷性价比」排序，见 [炫酷 3D 表现技术路线](visual-tech-route.md)。

### 4.3 3D 场景方案

**牌与牌桌**

- 牌尺寸比例建议 `宽 : 高 : 厚 ≈ 1 : 1.35 : 0.7`（参考实体日麻牌约 26 × 34 × 19 mm）。
- 牌体：`RoundedBoxGeometry`（three/addons）或倒角 `ExtrudeGeometry`；手牌、牌河、牌山、副露共用同一几何体。
- 牌面：预生成图集（37 面 = 34 种牌 + 3 张赤五；另加牌背/空白），建议 2048×2048 或按 8×5 网格排布；牌面与牌体分开映射或使用材质组。牌面源优先 FluffyStuff CC0。
- 材质：象牙白牌体、红/黑/绿牌面字色；牌背用青绿或深色；`MeshStandardNodeMaterial` 或 `MeshPhysicalNodeMaterial`，避免高成本清漆/透射。
- 光照：半球光 + 一盏带阴影的方向光 + 简单环境光/环境贴图；`ACESFilmicToneMapping`；DPR 上限 2。阴影贴图桌面 2048、移动端 1024 或关闭。
- 场景：桌面、桌框、四家座位组（按 `(seat - localSeat + 4) % 4` 旋转 90°）、中央信息区、牌山/王牌、牌河、手牌、副露、立直棒/本场棒。参考 Saki/Autotable 的座位本地坐标与 slot 思路。

**渲染批次（MVP 先简单，后优化）**

- 136 张牌，每张一个 `Group`（牌体 + 牌面），约 136–272 个 draw call；桌面/牌山/牌河共享几何与材质。这个量级在桌面 GPU 上通常不是瓶颈，但需要在 3D Spike 实测。
- 如果移动端或低端设备吃紧：按牌种/牌背合并为 `InstancedMesh`（Autotable 的 `ThingGroup` 思路），或使用 `BatchedMesh`；交互与动画通过每张牌的变换矩阵更新。
- 不要一开始就上 GPU 粒子/复杂后处理；先保证 60fps 与可读性。

**镜头与交互**

- 默认：高位斜俯视（类似 2.5D），保证自己的手牌、牌河、对手副露都清晰；可选低角度 3D（沉浸）与近俯视（近似 2D）。
- 自己的手牌在屏幕下方，放大且正向；摸到的牌单独放在右侧或略微抬起；对手手牌牌背朝向镜头。
- 点击/触摸切牌：指针拾取（Raycaster）或按屏幕空间槽位映射；悬停抬起、选中高亮；移动端保证触控目标足够大。
- 操作按钮（吃/碰/杠/立直/荣和/自摸/跳过/九种九牌）由 React HUD 绘制，不放进 3D 场景；倒计时与可用动作来自引擎视图。
- 视角切换、跳过动画、动画速度、后端切换放在设置面板。

**动画**

- 不引入物理引擎；用自研轻量 Tween/Timeline（或 `@tweenjs/tween.js`，MIT）做位置/旋转/缩放/透明度插值；旋转用四元数 slerp。
- 事件 → 表现队列：配牌（逐张飞入/立起）、摸牌、切牌（落到牌河）、鸣牌（飞入副露）、立直（横置宣言牌 + 立直棒）、杠（翻宝牌）、和了（倒牌/聚光灯/点数结算）、流局。
- 支持“跳过/加速”和 `prefers-reduced-motion`；引擎状态与动画状态分离，动画未播完时禁止下一操作或按设计排队。
- 动画细节（出牌手感、微晃、音效对点）放到 Phase 3；MVP 先把语义和时序做对。

**音频**

- 使用 Web Audio API；首次用户手势后解锁；音效资源与牌面一样走 CC0/自制/明确许可；MVP 可先做基础点击/切牌/和了音效，语音后置。

### 4.4 性能预算（初始目标，3D Spike 实测后调整）

| 指标 | 桌面目标 | 移动端目标 |
| --- | --- | --- |
| 帧率 | 1080p 下 60fps（GTX 1050/RX 560 级别或更好） | 中端机 30–60fps（降阴影/DPR） |
| draw call | < 300（不含后处理） | < 200 |
| 首屏 JS（gzip） | ≤ 400 KB，AI Worker/非首屏面板按需加载 | 同上，必要时进一步拆分 |
| 首屏资源（含模型/贴图/音频） | ≤ 20 MB，主题/高清贴图懒加载 | ≤ 10–15 MB，低清档 |
| 贴图 | 单张 ≤ 2048²，图集优先 | 可降 1024² |
| DPR | ≤ 2 | ≤ 1.5–2，可设置 |
| 内存/资源 | 对局切换可释放；无持续增长 | 同上 |

> 本地最小打包结果：`three/webgpu` + `majiang-core` 单 chunk 约 857.86 KB（gzip 232.78 KB），尚未包含 React、UI 与游戏代码。首屏预算需要在 3D 阶段重新测量并做代码分割。

### 4.5 验证矩阵

| 环境 | 后端 | 验证内容 | 自动化 |
| --- | --- | --- | --- |
| Chrome / Edge 桌面（Windows/macOS） | WebGPU | 初始化、牌桌渲染、阴影、交互、和了动画、后端标识 | 手工 + 可选 GPU CI |
| Safari 26+（macOS/iOS） | WebGPU | 同上；重点看纹理、阴影、触摸 | 手工 |
| Firefox | WebGL2 回退 | 自动回退、渲染、交互、性能 | Playwright（WebGL2） |
| Chrome Android | WebGPU / WebGL2 | 触摸、性能、内存、布局 | 手工 / 真机 |
| Headless Chromium CI | WebGL2 | 核心流程 E2E、截图、控制台错误 | Playwright |
| 无 GPU / 禁用 WebGPU | WebGL2 | `navigator.gpu` 缺失时回退 | 自动化 mock/启动参数 |

> 本地曾尝试用 headless Chrome 做 WebGPU 冒烟，但受当前沙箱限制 Chrome 进程无法启动（crashpad `OpenProcess` 被拒绝），**没有得出 WebGPU 运行时结论**；3D Spike 需在非受限环境或手工浏览器中完成。

## 5. 规则范围与测试策略

### 5.1 建议默认规则预设

| 规则项 | 建议默认 | 备注 |
| --- | --- | --- |
| 人数 | 4 人 | 三麻不在 MVP |
| 场次 | 东风战、半庄 | 半庄为默认；东风战便于快速测试 |
| 配给原点 | 25,000 | 与 `majiang-core` 默认一致 |
| 返点 | 30,000 | 需确认引擎的返点/顺位马计算语义，适配层显式实现 |
| 顺位马 | +15 / +5 / -5 / -15 | 建议值；需与返点一起验证结算公式 |
| 赤宝牌 | 万/筒/索 5 各 1 枚 | `赤牌: { m: 1, p: 1, s: 1 }` |
| 食断 | 有 | `クイタンあり: true` |
| 后付 | 有 | 引擎规则项中没有单独开关；需确认默认允许并用用例覆盖 |
| 食替 | 现物食替禁止 | `喰い替え許可レベル: 0` |
| 连风牌符 | 2 符（如采用） | `連風牌は2符` 可配置；需冻结 |
| 途中流局 | 有 | 九种九牌、四风连打、四杠散了、四家立直等；按引擎支持逐项核对 |
| 流し満貫 | 有 | 需测试 |
| 包（パオ） | 有 | 大三元/大四喜；需测试责任支付 |
| 最大同时和了数 | 2（双荣有，三荣流局） | `最大同時和了数: 2`；需确认三荣处理符合预设 |
| 连庄方式 | 听牌连庄 | `連荘方式: 2`（テンパイ連荘）；需确认与目标规则一致 |
| トビ終了 | 有 | 点数 < 0 结束 |
| オーラス止め | 有 | 需确认“和了止め/听牌止め”细节 |
| 延长战/西入 | 待冻结 | `延長戦方式` 默认 1（サドンデス）；需明确是否西入、是否连庄优先 |
| 一発 / 裏宝牌 / 杠宝牌 / 杠裏 | 均有 | 对应开关均开启 |
| 役满复合 / 双倍役满 / 数え役满 | 有 / 有 / 有 | 按常见规则；需冻结 |
| 切り上げ満貫 | 无 | 默认关闭；若采用需显式开启 |

> 注意：`majiang-core` 的 `順位点` 与“返点（オカ）”的语义需要读实现并用算例验证；上面的 25,000/30,000/+15/+5/-5/-15 是产品目标，不是对内核默认行为的直接假设。

### 5.2 MVP 规则清单

- **牌**：34 种 × 4 张 + 3 张赤五；136 张；14 张王牌（宝牌指示牌、里宝牌指示牌、岭上牌）。
- **流程**：起家、配牌、摸牌、切牌、立直/双立直、一发、吃、碰、明杠、暗杠、加杠、抢杠、岭上开花、海底/河底、宝牌/里宝牌/杠宝牌/杠里宝牌。
- **和了**：自摸、荣和、双荣、三荣流局（按预设）、振听（舍牌/同巡/立直）、多面听、七对子、国士无双、九莲宝灯等特殊形。
- **役种**：标准 1–6 番役、役满与复合役满、累计役满、数え役满（按预设）、天和/地和等；逐项与测试用例绑定。
- **符/点**：符计算（底符、门清荣和、刻子、杠、雀头、听牌形、自摸等）、满贯/跳满/倍满/三倍满/役满、本场 300 点、立直棒 1000 点、供托、包（责任支付）、终局顺位点。
- **流局/终局**：听牌罚符、未听牌罚符、途中流局、流し満貫、连庄、トビ終了、オーラス止め、延长战（按预设）。
- **UI 辅助（可选但推荐）**：听牌/待牌提示、宝牌计数、危险牌提示仅作为辅助开关，不改变规则。

### 5.3 不在 MVP / 待后续

- 三人麻将（三麻）、自定义规则编辑器、大会模式、段位/匹配/账号。
- 牌谱回放 UI（数据与导出能力先保留）、牌谱分享、观战。
- Mortal 级强 AI、AI 难度选择（MVP 可先统一使用 `majiang-ai` 强度）。
- VRM 角色、语音、桌布/牌背商城、复杂特效。
- 完整无障碍（屏幕阅读器全流程）与多语言；MVP 保证中文界面、基础键盘操作与可读性。

### 5.4 测试策略

1. **规则正确性**
   - 为役种、符、点数建立表驱动测试；优先复用 `majiang-core` 的测试数据（MIT）并补充中文注释用例。
   - 用 `MahjongRepository/mahjong`（Python，开发期）或 `majiang-core` 自身作为 oracle 做差分测试；对差异逐条定位是规则预设差异还是 bug。
   - 重点边界：立直后暗杠、抢杠、振听解除、双荣/三荣、包、本场/供托、终局顺位点、双倍役满、数え役满。
2. **对局不变量**
   - 随机/简单 AI 大量对局：牌总数守恒、公开牌与手牌一致、点数总和守恒、无非法动作、事件序列单调、同一 seed 重放一致。
   - `majiang-ai` 回归：少量高质量对局，检查不崩溃、决策合法、时间可接受；不在 CI 中跑大量慢对局。
3. **适配层**
   - 人类座位挂起/恢复、AI Worker 超时/异常、隐藏信息过滤、规则预设映射、重放。
4. **表现层**
   - 布局数学（座位旋转、牌河索引、手牌排序、副露排列）与动画队列的纯函数单测；无需真实 GPU。
5. **E2E 与视觉**
   - Playwright 强制 WebGL2 跑核心流程；WebGPU 在支持环境冒烟；截图回归放在 Phase 3。
6. **性能**
   - 记录 FPS、draw call、JS 堆、GPU 资源；每次大改前后对比。

### 5.5 规则映射注意事项

- `majiang-core` 使用日文键名与日麻术语；适配层需维护一份中/英/日映射表与单元测试。
- 源码确认（`Game.jieju`）：终局顺位点按 `(defen - 30000) / 1000 + 順位点[i]` 计算，第 1 名再吸收其余三人的差额；返点固定按 30000 处理。因此 `配給原点=25000`、`順位点=['15.0','5.0','-5.0','-15.0']` 可以表达“25000 起点、30000 返点、+15/+5/-5/-15 顺位马”，无需再改返点字段；仍建议保留算例测试。
- `最大同時和了数`（1/2/3）与三荣流局、头跳的关系要测试；不同平台规则不同。
- `連荘方式`（0–3）、`延長戦方式`（0–3）、`オーラス止めあり` 组合决定终局行为；需冻结目标组合。
- `喰い替え許可レベル` 0/1/2、`リーチ後暗槓許可レベル` 0/1/2 是常见争议点；默认值与测试必须明确。
- `役満の複合あり`、`ダブル役満あり`、`数え役満あり`、`切り上げ満貫あり` 会影响点数上限与结算；按目标规则显式配置。
- 适配层不应把 `majiang-core` 的默认值直接当成产品规则；`RulePreset` 必须显式列出所有关键开关。

## 6. 本地环境与验证记录

### 6.1 环境检查（2026-12-15）

| 项 | 结果 |
| --- | --- |
| 工作区 | `D:\code\riichi-mahjong`，调研开始时为空目录 |
| Node.js | `v27.0.0-alpha.0.0.0`（alpha，不建议作为项目基线） |
| npm | `12.2.3`；默认缓存路径出现 EPERM，改用项目内临时缓存后可访问 registry |
| pnpm | 命令存在但无输出/不可用；`corepack` 未安装 |
| Rust | `rustc 1.100.0` 可用（未来若评估 RiichiEnv 或 Mortal 会用到） |
| 浏览器 | Chrome 与 Edge 已安装；GPU 为 NVIDIA GeForce GTX 1080 |
| 推荐基线 | Node.js 26 LTS（或 24 LTS）+ pnpm 12.x（或 npm workspaces） |

### 6.2 最小验证（临时 `.spike`，验证后已清理）

1. **规则内核 + AI**
   - 安装 `@kobalab/majiang-core@1.4.1`、`@kobalab/majiang-ai@1.3.0`。
   - 使用四个 AI 玩家 + `Majiang.Game.do_sync()` 跑通一场**东风战（場数 1，共 4 局）**，耗时约 8.5 秒（Node 27 alpha，单线程），无异常；输出顺位与点数。
   - 说明：AI 为同步计算，一场 4 局约 8.5 秒；这验证了“内核 + AI”可工作，也说明 AI 放 Worker 的必要性。未完成完整半庄（場数 2）的批量模拟（20 场脚本因耗时被中止，不是失败）。
2. **Vite 打包**
   - 入口同时导入 `three/webgpu` 与 `@kobalab/majiang-core`，使用 Vite 8.4.3 生产构建成功：17 个模块，单 chunk 857.86 KB（gzip 232.78 KB），构建约 359 ms。
   - 证明 CommonJS 的 `majiang-core` 可被 Vite 8 处理，`three/webgpu` 可正常打包；同时提示需要代码分割（chunk > 500 KB 警告）。
3. **`three/webgpu` 导出**
   - `WebGPURenderer`：function；`MeshStandardNodeMaterial`：function；`WebGLRenderer`：undefined（`three/webgpu` 入口不导出它）；`three/tsl`：819 个导出。
4. **浏览器 WebGPU 冒烟（未完成）**
   - 尝试 headless Chrome 启动本地页面，但 Chrome 进程在沙箱中因 crashpad `OpenProcess` 被拒绝而无法启动，`--dump-dom` 无输出；**未获得 WebGPU 运行时结果**。
   - 因此浏览器级 WebGPU/WebGL2 渲染、Node Material、阴影留待 3D Spike 验证；React 集成已在 2D 测试台中通过 jsdom/SSR 验证（见 6.5）。

### 6.3 尚未验证的事项

- 真实浏览器中的 `WebGPURenderer` 初始化、渲染、阴影、贴图、交互、性能和 WebGL2 回退（已用模拟渲染器测试场景初始化/同步/回退，但未做真实 GPU 画面与帧率验证）。
- 真实浏览器中的 2D UI 视觉/交互回归（当前沙箱无法启动 headless Chrome/Edge，改用 jsdom 与组件服务端渲染验证）。
- 完整半庄（8 局以上）与全量规则测试；三荣流局、包、四杠散了等边角规则尚未逐一用例覆盖。
- AI Worker 化；当前 3D/2D 均在主线程运行 AI（种子牌山、人类异步输入与局间暂停已接入）。
- 移动端性能与触摸体验。
- 许可证最终确认与 `THIRD_PARTY_NOTICES.md`。

### 6.4 环境建议

- 正式开发前安装 Node.js 26 LTS（或 24 LTS），避免 Node 27 alpha；使用 nvm-windows/fnm/volta 等版本管理器。
- 安装 pnpm（官方独立安装脚本或 `npm i -g pnpm`），在 `package.json` 写入 `packageManager` 并提交 lockfile。
- 若 npm 仍出现默认缓存权限问题，可临时使用项目内缓存或修复缓存目录 ACL；不要把缓存目录提交进仓库。
- CI 使用 Node LTS + pnpm；将规则测试、适配层测试、WebGL2 E2E 作为必需项；WebGPU 冒烟可按 runner 能力设为可选/定时任务。

### 6.5 2D 核心测试台实现记录（2026-12-15）

- **实现范围**：单包 npm 项目（Vite 8 + React 19 + TypeScript 7 + Zustand 5），不引入 Three.js；规则内核 `@kobalab/majiang-core@1.4.1` + `@kobalab/majiang-ai@1.3.0`。
- **核心适配层** `src/core/riichiEngine.ts`：
  - `PausableGame`：在每局结束（`Game.last()` 的 `delay` 回调）暂停，等待 UI「继续」后再进入下一局或终局结算。
  - `HumanPlayer`：基于 `Majiang.Player` 的合法操作计算，生成 `self`（自摸/立直/暗杠/加杠/九种九牌/切牌）、`response`（荣和/吃/碰/明杠/跳过）、`afterCall`（鸣牌后切牌）、`chankan`（抢杠）提示；动作编码与内核一致（如 `p9_*` 表示摸切立直）。
  - 种子牌山：自实现 `mulberry32` 随机源与 `createSeededShan`，按内核 `Shan` 的牌山构成洗牌；`qijia` 默认由同一 RNG 决定。AI 源码不含 `Math.random`，因此同一 seed + 同一操作序列可复现整局。
  - `GameView` → `TableView`：只向 UI 暴露允许信息（人类手牌真实牌码，AI 手牌仅返回暗牌数量）；包含牌河、副露、宝牌表示牌/当前宝牌、余牌、本场、供托、自风/庄家、当前行动者。
  - 结算：累计 `hule` / `pingju` 事件，构造 `RoundResult`（役种中文名、符/番/役满、收支、当前点数、和牌手牌与里宝牌表示牌）与终局 `FinalSummary`。
- **2D 测试界面** `src/ui/*`：四家面板（手牌/暗牌、副露、牌河）、中央局况与宝牌、提示与操作按钮、局结算/终局弹层；CSS 文字牌面；支持东风战/半庄选择、AI 速度切换与「新对局」。
- **验证结果**：
  - `npm test`（2D 阶段当时）：4 个测试文件、11 个测试通过；后续加入 3D 与 SVG 素材后为 8 个文件、22 个测试（见 6.6）。覆盖牌码/副露解析、种子牌山确定性、HumanPlayer 四类提示（自摸/立直、荣和/吃碰杠/跳过、抢杠、九种九牌）、固定种子完整东风战自动对局（含局间暂停与终局）、组件服务端渲染、jsdom 点击切牌与 AI 接管。
  - `npm run build`：TypeScript 通过，Vite 构建通过；2D 应用 JS 约 310 KB（gzip 约 96 KB），CSS 约 12 KB。
  - `npm run dev`：本地 Vite 服务返回页面（HTTP 200）；真实浏览器渲染未能自动化（沙箱限制 headless Chrome/Edge）。
- **尚未完成**：AI Worker、真实浏览器视觉回归、半庄与边角规则全量用例；3D 表现层见 6.6。

### 6.6 3D 自动麻将桌实现记录（2026-12-15）

- **实现范围**：在现有单包项目中加入 `three@0.187.0`，3D 场景通过动态 `import()` 按需加载，2D 模式不加载 Three.js；默认在浏览器进入 3D，可随时切回 2D 测试台。
- **3D 场景** `src/render/TableScene.ts`：
  - 使用 `three/webgpu` 的 `WebGPURenderer` + `MeshStandardNodeMaterial` / `MeshBasicNodeMaterial`；WebGPU 初始化失败时自动以 `forceWebGL: true` 重试，`backend.isWebGPUBackend` 决定 HUD 显示 `WebGPU` 或 `WebGL2`。
  - 程序化自动麻将桌：圆角桌体与四边框、金线、CanvasTexture 桌布、中央控制台（动态 CanvasTexture 显示局况/本场/供托/余牌/宝牌表示牌）、骰子、立直棒、四角指示灯、地面与环形氛围灯。
  - 136 张牌：`ExtrudeGeometry` 倒角牌体 + 牌面/牌背平面；桌布/控制台/骰子由 CanvasTexture 程序化绘制，无外部 3D 模型。
  - **牌面 SVG 与金属材质（2026-12-15 追加）**：
    - 牌面改用 [lietxia/mahjong_graphic](https://github.com/lietxia/mahjong_graphic) 的透明背景 SVG，共 37 张，放在 `public/assets/tiles/svg/` 并按引擎牌码重命名；上游透明目录缺 `5z`，由 `SVG/5z.svg` 移除牌底矩形得到透明边框版。许可为 M+ FONT LICENSE（允许商用/修改/再分发），详见 `public/assets/tiles/README.md` 与 `THIRD_PARTY_NOTICES.md`。
    - 2D：`Tile.tsx` 用 `<img>` 叠加 SVG 字形，CSS 牌底改为银色金属渐变；5z 显示为金属空白牌 + 灰色边框。
    - 3D：`TableScene.init` 并行 `fetch` 37 个 SVG，经 `Image` + canvas 栅格化为 256×352 透明 CanvasTexture，作为透明叠加层贴在牌体正面（保留 SVG 原始红/黑/绿字形）；单个失败时回退程序化字形绘制。中央控制台宝牌小牌同样使用 SVG 画布。
    - 牌体/牌背改为金属 PBR 材质：`MeshStandardNodeMaterial`，银色牌体 `metalness 0.9 / roughness 0.26 / envMapIntensity 1.15`，金属绿牌背 `metalness 0.82 / roughness 0.34`；通过 `PMREMGenerator.fromScene` 生成程序化环境贴图（暖色顶光 + 青色/橙色侧光）提供金属反射，失败时回退直接光照。
  - 牌山 136 槽位 = 122 张活牌 + 14 张王牌；活牌按轮次交错显示，余牌减少时四家牌山均衡缩短；王牌固定在座位 0 末端。
  - 布局数学 `src/render/layout.ts`：座位 yaw 旋转、手牌/摸牌/牌河/副露/牌山位置、世界四元数；手牌在座位本地 +Z 方向立起，牌河/副露平放，立直宣言牌横置，牌山背面朝上。
  - 状态驱动动画：新一局清空并重建牌槽位，手牌/暗牌从牌山飞出、骰子旋转落下；摸牌从牌山飞出；切牌从手牌飞入牌河；鸣牌从牌河飞入副露；悬停/可打牌抬起；新牌缩放淡入；镜头轨道旋转/滚轮缩放/双击复位。
  - 交互：`Raycaster` 只拾取人类手牌/摸牌；可打牌由 `src/core/legal.ts` 的 `resolveDiscardAction` 判断，点击后回调 React 走同一 `controller.discard` 路径；拖动超过阈值则视为旋转镜头而非点击。
- **React 集成** `src/ui/Table3D.tsx`、`Table3DHud.tsx`、`ActionBar.tsx`：3D 画布 + 悬浮 HUD（局况/宝牌/后端标识/座位卡/操作栏/视角复位）；3D 初始化失败时显示错误层并可一键切回 2D 或重试；2D/3D 共用操作提示与按钮组件。
- **验证结果**：
  - `npm test`：8 个测试文件、22 个测试通过。新增 `src/render/layout.test.ts`（座位旋转、牌朝向、136 槽位与可见数量、手牌/摸牌/牌河/副露位置、TableView→槽位）、`src/render/tableScene.test.ts`（模拟 WebGPURenderer：初始化、WebGPU 后端、牌槽位同步、帧循环、新一局重建、销毁；WebGPU 失败→WebGL2 回退）、`src/core/legal.test.ts`（摸切/立直动作编码）与 `src/core/tileAssets.test.ts`（37 个引擎牌码与 SVG 文件完整、URL 生成）。
  - `npm run build`：TypeScript 通过，Vite 构建通过；主包约 318 KB（gzip 约 98 KB），3D 动态 chunk 约 875 KB（gzip 约 239 KB），CSS 约 17.6 KB（gzip 约 4.6 KB）；37 张 SVG 已复制到 `dist/assets/tiles/svg/`。3D chunk > 500 KB 警告符合预期（Three.js 体积）。
  - `npm run dev`：Vite 可正常返回页面、转换 `TableScene.ts` / `Table3D.tsx` 模块，并提供 `/assets/tiles/svg/*.svg`（HTTP 200）。
- **尚未完成/未验证**：
  - 真实浏览器 GPU 画面与帧率（当前沙箱无法启动 headless Chrome/Edge；模拟渲染器测试覆盖了逻辑路径，但不验证 SVG 栅格化、金属反射、PMREM 环境贴图、着色器/光照/阴影视觉效果）。
  - 逐事件精确动画时间线（当前为状态 diff 的近似过渡）；和牌倒牌/聚光、立直/杠/役满专属演出、音效。
  - 选择性 Bloom、TSL 粒子/光柱、SSR/DoF 等炫酷表现层；移动端双指缩放/质量档位；AI Worker。

## 7. 风险清单

| 风险 | 影响 | 可能性 | 缓解措施 / 触发条件 |
| --- | --- | --- | --- |
| Three.js `WebGPURenderer` 实验性、API 变动 | 高：渲染异常或升级破坏 | 中 | 精确锁定 0.187.0；只用 Node Material/TSL 的稳定子集；双后端冒烟；阅读 Migration Guide；保留 WebGLRenderer 降级方案 |
| Firefox 等不支持 WebGPU | 中：部分用户无法用 WebGPU | 高 | 自动回退 WebGL2；不以 compute/WebGPU 独占能力设计玩法；CI 测回退 |
| `majiang-core` 无类型、CJS、回调模型、日文文档 | 高：适配层工期与 bug | 中 | 写 `.d.ts` 与边界校验；主流程适配已完成；继续补边角用例；失败则自研 TS 内核或用其他方案 |
| 规则映射/默认值不一致 | 高：算错点数、终局错误 | 高 | 显式 `RulePreset`；算例与差分测试；冻结规则表；不在 UI 里硬编码规则 |
| 隐藏信息泄露（对手手牌/牌山） | 高：作弊/体验破坏 | 中 | 视图过滤；AI Worker 只拿自己视角；测试中检查消息载荷；联机服务端同样过滤 |
| AI 阻塞主线程或超时 | 中：掉帧/卡死 | 中 | Web Worker、超时回退、可调速度、快速模式；实测思考耗时 |
| 首屏包体过大 | 中：加载慢 | 中 | 代码分割、懒加载设置/回放/AI Worker、按需加载贴图；监控 gzip 体积 |
| WebGPU 自动化测试困难 | 中：回归覆盖不足 | 高 | WebGL2 自动化 + WebGPU 手工矩阵/GPU runner；纯函数单测覆盖布局与动画逻辑 |
| 素材/许可证问题 | 高：无法发布 | 中 | 只用 CC0/自制/明确许可素材；不复制无许可证项目；`THIRD_PARTY_NOTICES.md`；发布前审计 |
| 范围蔓延（角色、VRM、联机、强 AI） | 高：MVP 延期 | 高 | 严格按 Phase 2 范围；角色/联机/强 AI 后置；每个 Phase 有退出标准 |
| 移动端性能/触控体验差 | 中：可用性下降 | 中 | DPR 上限、阴影降级、实例化/合批、触控目标与布局早测；中端机验证 |
| 单人维护的规则内核长期风险 | 中：未来无更新 | 低-中 | 适配层隔离；测试数据留存；必要时 fork（MIT）维护或替换内核 |

## 8. 待确认问题

1. **项目名称与代码许可证**：是否采用 MIT？正式名称是什么？
2. **规则默认值**：返点/顺位马（25,000/30,000/+15,+5,-5,-15？）、三荣流局、西入/延长战、オーラス止め、双倍役满、数え役满、切り上げ満贯、连风牌符。
3. **AI 强度与速度**：MVP 统一使用 `majiang-ai` 是否可接受？是否需要难度档位/思考时间设置？
4. **目标设备**：桌面优先还是移动端也要重点支持？最低浏览器/GPU 基线是什么？
5. **联机优先级**：是否确定放到 MVP 之后？若需要联机，倾向自建 Node 服务、Cloudflare Durable Objects，还是复用 `majiang-server` 思路？
6. **视觉方向**：默认高位 2.5D 视角，还是更低角度的沉浸 3D？牌桌风格偏写实还是简洁现代？
7. **素材与音频**：牌面直接用 FluffyStuff CC0 并做统一风格化，还是另请美术/自制？音效与 BGM 的来源与许可证？
8. **语言与术语**：界面中文；日麻术语（立直/一发/振听/宝牌）是否附中文解释或采用国内常用译名？

## 9. 参考链接

**规则 / AI / 客户端**

- [kobalab/majiang-core](https://github.com/kobalab/majiang-core)（v1.4.1，MIT）
- [kobalab/majiang-ai](https://github.com/kobalab/majiang-ai)（v1.3.0，MIT）
- [kobalab/Majiang（電脳麻将）](https://github.com/kobalab/Majiang)（MIT）
- [smly/RiichiEnv](https://github.com/smly/RiichiEnv)（Apache-2.0）
- [eitaar/driichi](https://github.com/eitaar/driichi)（MIT）
- [MahjongRepository/mahjong](https://github.com/MahjongRepository/mahjong)（MIT）
- [livewing/mahjong-calc](https://github.com/livewing/mahjong-calc)（MIT）
- [Equim-chan/Mortal](https://github.com/Equim-chan/Mortal)（AGPL-3.0）
- [chaseyun-ai/saki-mahjong](https://github.com/chaseyun-ai/saki-mahjong)（未声明许可证）
- [pwmarcz/autotable](https://github.com/pwmarcz/autotable)（代码 MIT；牌图 CC BY-NC-SA）
- [wernerburat/webgpu-mahjong-demo](https://github.com/wernerburat/webgpu-mahjong-demo)（未声明许可证）

**素材**

- [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)（Public Domain / CC0）

**官方文档 / 浏览器支持**

- [Three.js Manual · WebGPURenderer](https://threejs.org/manual/#en/webgpurenderer)
- [Three.js Docs · WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html)
- [Three.js Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- [web-platform-dx · WebGPU](https://web-platform-dx.github.io/web-features-explorer/features/webgpu/)
- [MDN · WebGPU API](https://developer.mozilla.org/docs/Web/API/WebGPU_API)
- [caniuse · WebGPU](https://caniuse.com/webgpu)

**npm registry（2026-12-15 查询）**

- `three@0.187.0`、`vite@8.4.3`、`typescript@7.0.2`、`react@19.3.1`、`react-dom@19.3.1`、`zustand@5.1.0`、`vitest@5.1.2`、`@vitejs/plugin-react@6.3.1`、`@types/three@0.187.0`、`@types/react@19.3.4`、`@types/react-dom@19.3.0`、`playwright@1.66.0`、`@biomejs/biome@2.6.11`、`@kobalab/majiang-core@1.4.1`、`@kobalab/majiang-ai@1.3.0`、`@babylonjs/core@9.40.0`
