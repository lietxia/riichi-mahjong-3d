# Handoff：3D 麻将桌三项视觉修正（调查结论 + 实施指引）

> 生成时间：2026-12-15（Asia/Shanghai）
>
> **实施状态更新（同日）**：三项 3D 修正已实施并通过测试（见文末“已实施修正”）；2D 界面也按调研重做（中央毡面 + 四边座位、牌河 6 张分组、立直牌横置、宝牌 sm 尺寸、余牌大数字、尺寸阶梯修正、按钮层级）。真实浏览器视觉仍待人工确认。
> 本轮**只做调查与交接，不改逻辑代码**。中途尝试写入的王牌布局代码已回退，`src/render/layout.ts` 与 `src/render/layout.test.ts` 恢复到调查前状态（`npx tsc --noEmit` 与 `npx vitest run src/render/layout.test.ts` 均通过）。
> 交接对象：下一位继续实现 3D 视觉的 agent / 会话。请按本文第 3 节逐项实施，并用第 5 节的测试验证。

---

## 1. 用户诉求原文

1. “金属要亮一些，现在看正面是深灰色了。”
2. “麻将牌的牌背，一般是纯绿色，侧面也是一半绿色。你上网搜索一下。”
3. “日本麻将，有个王牌。2 层 × 7 张。你联网搜索一下它的摆法。目前王牌和牌山的摆法不对，你去搜索确认，然后纠正。”

---

## 2. 当前代码基线（重要）

项目：`D:\code\riichi-mahjong`，npm 单包，未初始化 git（本交接后已建仓，见第 6 节）。

相关文件与现状：

| 文件 | 现状 |
| --- | --- |
| `src/render/TableScene.ts` | 牌体材质为银色金属：`MeshStandardNodeMaterial({ color: 0xdfe4ea, roughness: 0.26, metalness: 0.9, envMapIntensity: 1.15 })`；牌背为金属绿 `0x1c5648, roughness 0.34, metalness 0.82`。`renderer.toneMappingExposure = 1.08`。`setupEnvironment()` 用 `PMREMGenerator.fromScene()` 从暗色场景（背景 `0x0a1210` + 低亮度面板）生成环境贴图，`scene.environmentIntensity = 0.95`。每张牌 = 1 个 `ExtrudeGeometry` 牌体 + 正面 SVG 贴图平面 + 背面平面。 |
| `src/render/layout.ts` | `LAYOUT.wallDeadTiles = 14`、`wallLiveTiles = 122`；`getWallSlots()` 中座位 0 的 `stack >= 10` 共 7 墩标为王牌（数量正确）；但 `liveOrder` 按“轮次”在四家之间交错分配，导致余牌减少时四家牌山**均匀缩短**，不符合真实摸牌顺序；所有牌山槽位 `code: null`，**没有翻开的宝牌表示牌**。 |
| `src/render/layout.test.ts` | 5 个测试，覆盖座位旋转、牌朝向、136 槽位/14 王牌、手牌/牌河/副露位置、TableView→槽位。未覆盖王牌分区与真实消耗顺序。 |
| `src/core/types.ts` | `TableView` 含 `doraIndicators: string[]`（已翻开数量 = `doraIndicators.length`），但**没有 kanCount / 王牌边界字段**。 |
| `src/render/tileArt.ts` | SVG 牌面栅格化为透明 CanvasTexture；控制台小牌也用 SVG。 |
| `src/game/store.ts` / `controller.ts` | 规则适配层不依赖 Three.js，可保持不动。 |

验证基线：本交接前 `npm test` 为 8 文件 / 22 测试通过，`npm run build` 通过（主包约 318 KB，3D chunk 约 875 KB）。开发服务曾在 `http://127.0.0.1:5173/` 运行。

---

## 3. 调查结论

### 3.1 金属牌正面发暗的原因与修正方向

**原因**：PBR 中 `metalness = 0.9` 的金属**几乎没有漫反射**，亮度主要来自环境贴图反射。当前 `setupEnvironment()` 构造的环境场景背景是 `0x0a1210`（近黑），面板亮度也只有 1.3~2.4 倍，再叠加 `scene.environmentIntensity = 0.95` 与 `toneMappingExposure = 1.08`，反射能量很低，所以牌体呈深灰色。这不是 SVG 贴图的问题——SVG 只是透明字形叠加层，下面露出的就是暗金属牌体。

**权威依据**：
- Three.js 文档明确说明 `MeshStandardNodeMaterial` 使用 `EnvironmentNode` 实现基于 PMREM 的 PBR 环境映射，并遵循 `Scene.environment` / `Scene.environmentIntensity`：[MeshStandardNodeMaterial - three.js docs](https://threejs.org/docs/pages/MeshStandardNodeMaterial.html)、[中文镜像](https://threejs.org.cn/docs/pages/MeshStandardNodeMaterial.html)。
- 官方建议金属材质始终指定环境贴图：[MeshStandardMaterial - three.js docs](https://threejs.org/docs/pages/MeshStandardMaterial.html)。
- 社区结论一致：仅靠直接光无法让金属发亮，必须有明亮环境：[StackOverflow: Metal Material with MeshStandardMaterial in three.js](https://stackoverflow.com/questions/43493206/metal-material-with-meshstandardmaterial-in-three-js)。

**建议修正（任选组合，按实测调）**：
1. 提高环境亮度：把 PMREM 场景的顶光面板改为接近白色且强度 4~8，侧光 2~4，背景提到 `0x2a3a34` 左右；`scene.environmentIntensity` 提到 `1.5~2.5`。
2. `renderer.toneMappingExposure` 从 `1.08` 提到 `1.25~1.6`（注意别把牌面 SVG 烧白；SVG 层是 `toneMapped = false`，不受影响）。
3. 牌体基色从 `0xdfe4ea` 提到接近纯白 `0xf5f7f9`；`metalness` 可降到 `0.65~0.8` 让少量漫反射参与，避免纯金属在暗处死黑。
4. 可加极低强度 `emissive`（如 `0x1a1f24`, `emissiveIntensity 0.15~0.3`）抬暗部，但不要盖住反射。
5. 若 WebGPU 下 `PMREMGenerator.fromScene()` 不可用或效果差，回退方案：用明亮的 `RoomEnvironment` 风格面板场景，或直接给材质 `envMap` 指定一张高亮渐变贴图。
6. 验证方式：真实浏览器里看牌体正面是否为明亮银白/香槟金，而不是深灰；侧面与牌背见 3.2。

### 3.2 麻将牌背面与侧面的双色结构

**结论（用户描述正确）**：日麻实体牌是**两层粘合**结构——正面层为象牙白/乳白（现代多为树脂），背面层为**纯绿色**（也有黑色版本）；从侧面看，靠近正面的一半是白色，靠近背面的一半是绿色，即“侧面一半绿色”。牌背整体是纯绿色平面，不是金属绿渐变。

**权威依据**：
- Wikipedia“Mahjong tiles”的 Construction 一节说明实体牌由正面与背面两层构成，背面常为绿色或黑色：[Mahjong tiles - Wikipedia (Construction)](https://en.wikipedia.org/wiki/Mahjong_tiles#Construction)，[日文版「麻雀牌」](https://ja.wikipedia.org/wiki/%E9%BA%BB%E9%9B%80%E7%89%8C)。
- 上游牌面素材仓库 `lietxia/mahjong_graphic` 的 `5z.svg` 等也把牌缘画成灰色细边、牌底白色，与“正面白层 + 背面绿层”的双层观感一致：[lietxia/mahjong_graphic](https://github.com/lietxia/mahjong_graphic)。

**建议实现方向**：
- 把一张牌拆成**两个半厚度的 slab**：前层（白色/浅银，承载 SVG 牌面贴图）+ 后层（纯绿色，作为牌背）。
- 牌背平面材质改为**纯绿色**（如 `0x0f7a52` / `0x116b4a`，`metalness` 可保留较低 0.1~0.3 或直接非金属，重点是“纯绿、不发灰”）。
- 侧面由前后两层自然形成：上半白、下半绿；不要再出现整块银灰侧面。
- 注意 `createTileGeometry()` 当前用 `depth = TILE.T - 2*bevel` 加 bevel 才得到目标厚度 0.44；拆两层时每层的 `depth` 与 `bevel` 要重新计算，并相应更新 `tileFrontZ` / `tileBackZ` 与正面/背面平面的 z 偏移，避免 z-fighting 或缝隙。
- 牌山里的牌是背面朝上，所以视觉上应看到一片纯绿色牌背 + 侧面下缘绿、上缘白；这是校正王牌摆法时要一并观察的点。

### 3.3 日本麻将王牌（王牌 / ワンパイ）正确摆法

**结论**：
- 四人麻将每人把 34 张牌堆成 **17 墩 × 2 层 = 17 列**（每墩上下 2 张）。四家牌山围成方形。
- 开局掷骰定开门位置，从开门处按座位顺序摸牌；**与摸牌起点相反的一端留 7 墩 × 2 层 = 14 张作为王牌**。王牌不参与普通摸牌。
- 14 张的功能分区：
  - **岭上牌 4 张** = 靠活牌一侧的 **2 墩**（上下各 2 张）。
  - **宝牌表示牌 5 张** = 另外 **5 墩的上层**，开局翻开 1 张，每杠一次再翻 1 张，最多 5 张。
  - **里宝牌表示牌 5 张** = 这 5 墩的**下层**，正对各自上层宝牌表示牌，仅在立直和牌时翻开。
- 杠后：取 1 张岭上牌，同时从活牌山末端移 1 张进王牌，始终保持 14 张；活牌总数减少 1。

**权威依据**：
- 日文 Wikipedia「壁牌」条目「王牌」节：[壁牌 - Wikipedia（王牌）](https://ja.wikipedia.org/wiki/%E5%A3%81%E7%89%8C#王牌)。
- 图解教程（17 列×2 层、开门、王牌 7 列）：[麻雀の牌山の作り方｜17列×2段・開門位置・王牌の残し方を図解](https://danceinthememories.hatenablog.com/entry/mahjong-wall-building)。
- 王牌 14 枚内訳（嶺上 4 + ドラ表示 5 + 裏ドラ 5）与位置图：[麻雀の王牌とは？ドラ表示牌・嶺上牌・14枚の内訳を図解](https://danceinthememories.hatenablog.com/entry/mahjong-wanpai)。
- 另一种通俗说明（王牌 = 配牌时切牌处的反面 7 枚 2 段）：[王牌（ワンパイ）とは - キンマweb](https://kinmaweb.jp/mahjong-rule/wanpai)。
- 中文资料（宝牌/岭上牌/14 枚机制）：[麻雀の王牌(ワンパイ)14枚とは？ - JANAI](https://janai-mahjong.com/column/wanpai-explained/)、[王牌（麻将）- 萌娘百科](https://zh.moegirl.org.cn/%E7%8E%8B%E7%89%8C(%E9%BA%BB%E5%B0%86))。

**当前实现的具体错误**（供下一位修正）：
1. 王牌**数量与位置碰巧正确**（座位 0 的 stack 10..16 共 7 墩），但没有做功能分区：岭上牌 2 墩与宝牌/里宝牌 5 墩没有区分，宝牌表示牌从未翻开显示。
2. `getWallSlots()` 的 `liveOrder` 用“轮次”在四家间交错分配，导致四家牌山同时从两端均匀缩短；真实应从开门处沿一条连续路径消耗（先座位 0 活牌段，再依次 1/2/3 家，或按内核 Shan 的实际顺序）。**最可靠的做法**：直接读 `node_modules/@kobalab/majiang-core/lib/*.js` 中 `Shan` 类，按内核实际摸牌顺序定义 `liveOrder`，让视觉与规则一致。
3. `buildTileSlots()` 对王牌槽位一律 `code: null`；应让 `stack 12..16` 的**上层**按 `view.doraIndicators` 顺序显示已翻开的牌（牌面朝上，需 `flatQuat(seat, 0, false)`），其余王牌仍背面朝上；下层里宝牌保持背面。
4. 王牌应位于“摸牌起点相反的一端”。当前固定放在座位 0 右端（stack 10..16），若引擎 `qijia`/开门位置变化，需要让王牌位置与 `createSeededShan` 的开门逻辑对应；至少要保证王牌与活牌在视觉上明显分开（可加金色分隔线/底座标记）。

---

## 4. 建议实施顺序（给下一位 agent）

1. **先修牌体结构与材质**（3.1、3.2）：拆双层 slab、纯绿牌背、提亮环境/曝光/基色。用真实浏览器截图确认“正面亮银/香槟金、侧面半白半绿、牌背纯绿”。
2. **再修王牌布局**（3.3）：按内核 Shan 顺序重排 `liveOrder`；分区岭上/宝牌/里宝牌；让已翻开宝牌显示牌面；王牌与活牌视觉分隔。
3. **补测试**：在 `src/render/layout.test.ts` 中增加：
   - 王牌 7 墩 = 2 岭上 + 5 宝牌/里宝牌；
   - `visibleWallKeys(n)` 消耗顺序符合内核 Shan 的前 n 张；
   - 已翻开宝牌槽位 `code` 正确、法线朝上（牌面朝上），未翻开与里宝牌法线朝下（背面朝上）；
   - 牌体双层几何的厚度/正面背面平面位置正确（可在 Node 下测几何包围盒，无需 WebGL）。
4. **回归**：`npm test`（当前 8 文件 / 22 测试）、`npm run build`、真实浏览器刷新看画面。

> 注意：本交接文档只给方向，不含可直接粘贴的完整实现。下一位 agent 需要自行读取 `src/render/TableScene.ts`、`src/render/layout.ts`、`src/render/tileArt.ts` 后编码。

---

## 5. 文件与代码位置索引

- 牌体几何：`src/render/TableScene.ts` → `createTileGeometry()`（约 105 行）、`setupTiles()`（约 659 行）、`createTileRecord()`（约 701 行）。
- 环境/曝光：`src/render/TableScene.ts` → `createRenderer()`（`toneMappingExposure`，约 241 行）、`setupEnvironment()`（约 336 行）、`setupLights()`（约 385 行）。
- 牌山布局：`src/render/layout.ts` → `LAYOUT`（约 11 行）、`getWallSlots()`（约 152 行）、`visibleWallKeys()`（约 199 行）、`buildTileSlots()`（约 251 行）。
- 牌面 SVG / 控制台：`src/render/tileArt.ts`、`public/assets/tiles/svg/`（37 张）、`src/core/tileAssets.ts`。
- 视图数据：`src/core/types.ts` → `TableView`（`remainingTiles`、`doraIndicators` 等）。
- 规则内核摸牌顺序参考：`node_modules/@kobalab/majiang-core/lib/` 中的 `Shan`；适配层 `src/core/riichiEngine.ts` → `createSeededShan`。

---

## 6. Git 仓库与推送状态

本交接文档写完后执行：
- `git init`（当前目录 `D:\code\riichi-mahjong`），使用现有 `.gitignore`（忽略 `node_modules/`、`dist/`、`.npm-cache/`、`.vite/`、`*.log`）。
- 用 `gh repo create <name> --public --source=. --remote=origin --push` 新建公开仓库并推送。
- 仓库命名建议：`riichi-mahjong-3d`（若已被占用则换名）。
- GitHub 账号：`lietxia`，`gh` 已认证（`repo` scope），git user 为 `lietxia_amd <lietxia+amd@gmail.com>`。

---

## 7. 参考链接汇总

**牌 / 牌背结构**
- https://en.wikipedia.org/wiki/Mahjong_tiles#Construction
- https://ja.wikipedia.org/wiki/%E9%BA%BB%E9%9B%80%E7%89%8C
- https://github.com/lietxia/mahjong_graphic

**王牌 / 牌山**
- https://ja.wikipedia.org/wiki/%E5%A3%81%E7%89%8C#王牌
- https://danceinthememories.hatenablog.com/entry/mahjong-wall-building
- https://danceinthememories.hatenablog.com/entry/mahjong-wanpai
- https://kinmaweb.jp/mahjong-rule/wanpai
- https://janai-mahjong.com/column/wanpai-explained/
- https://zh.moegirl.org.cn/%E7%8E%8B%E7%89%8C(%E9%BA%BB%E5%B0%86)

**Three.js 金属 / 环境光**
- https://threejs.org/docs/pages/MeshStandardNodeMaterial.html
- https://threejs.org/docs/pages/MeshStandardMaterial.html
- https://threejs.org/manual/pages/webgpurenderer
- https://stackoverflow.com/questions/43493206/metal-material-with-meshstandardmaterial-in-three-js

---

## 8. 已实施修正（2026-12-15）

### 3D 三项

- **金属亮度**（`TableScene.ts`）：PMREM 环境背景 `0x0a1210 → 0x39463f`，顶光强度 `2.4 → 6.5`、侧光 `1.3~1.7 → 3.2~4.0`；`scene.environmentIntensity 0.95 → 1.65`；`toneMappingExposure 1.08 → 1.38`；牌体基色 `0xdfe4ea → 0xf7f9fb`、`metalness 0.9 → 0.68`、`envMapIntensity 1.15 → 1.6`，加极低 `emissive` 抬暗部。
- **双色牌体**（`TableScene.ts`）：`createTileGeometry()` 改为 `createTileSlabGeometry(thickness, bevel)`，拆成前白后绿两片半厚 slab（各 `TILE.T/2`，bevel 0.022），前片银白金属、后片纯绿 `0x0f9b63`（`metalness 0.42`）；牌背平面用纯绿材质，侧面自然形成半白半绿。`TileRecord` 增加 `backBody`。
- **王牌布局**（`layout.ts`）：`LAYOUT` 增加 `wallDeadStackStart/stacks/rinshanStacks/doraStackStart/doraStacks`；`WallSlot` 增加 `deadIndex`；按内核 `Shan._pai` 建立映射（岭上 0..3、宝牌 4..8、里宝牌 9..13）；活牌消耗顺序改为从紧贴王牌的座位 0 stack 9 开始，经 3→2→1 绕桌一周；`buildTileSlots()` 让已翻开的宝牌表示牌（王牌 5 墩上层）显示牌面并朝上，里宝牌与未翻开仍背面；`TableScene.setupTable()` 在王牌下加金色标记带。
- 新增 2 个布局测试（王牌分区映射、消耗顺序）与宝牌朝上断言；全量 25 测试通过。

### 2D 界面（联网参考后重做）

参考来源：[kobalab/Majiang](https://github.com/kobalab/Majiang)（MIT，DOM 牌桌、河 6 张分组、立直牌旋转、摸切降透明）、[majsoul-vision](https://github.com/sdtafxy/majsoul-vision)（雀魂几何）、[saki-mahjong](https://github.com/chaseyun-ai/saki-mahjong)（2D/2.5D/3D 与大字演出）、[kobalab UI 设计系列](https://blog.kobalab.net/entry/2026/04/09/081902)。

- `styles.css .table`：3 列卡片网格 → 毡面牌桌（深绿径向渐变 + 双金边 + 内阴影），四座位围桌；底部玩家用 `column-reverse` 让牌河朝内、手牌朝外。
- `SeatPanel.tsx`：牌河每 6 张插入 `.river__break`；`.river__tiles .tile--riichi` 旋转 90°（立直宣言牌横置）。
- `CenterPanel.tsx` / `styles.css`：宝牌表示牌 xs → sm，余牌改「大数字 + 小字」；中央面板缩为毡面上方紧凑 HUD；操作按钮加金底层级与淡入。
- `styles.css`：牌尺寸阶梯修正为 xs22 / sm28 / md40 / lg50（原 md > lg 倒挂）；手牌 gap 5→8、摸牌分隔 8→14；对手暗牌 gap 3→2；移动端断点保留堆叠布局。
- 新增牌河分组的 SSR 单测；全量 25 测试通过。
