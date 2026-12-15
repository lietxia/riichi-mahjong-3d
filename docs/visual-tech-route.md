# 炫酷 3D 麻将：表现技术路线（SearXNG 调研）

> 调研日期：2026-12-15  
> 调研方式：SearXNG 实例 `searxng.r-mj.com`（`format=json`），并交叉核对 Three.js r187 官方手册、官方示例与源码。  
> 关联文档：[README.md](../README.md)、[技术栈调研与选型](tech-stack.md)

## 0. 结论摘要

1. **方向**：推荐 **「和风霓虹电影感」（Neo-Wa Cinematic）**——深色漆器牌桌 + 象牙白 PBR 牌面 + 青/金/赤霓虹点缀 + 选择性泛光 + 电影镜头 + 墨迹/粒子/冲击波演出。可读性第一，炫酷第二，但两者都要拉满。
2. **技术底座**：继续用 **Three.js 0.187 `WebGPURenderer` + TSL**，在其上增加 `RenderPipeline`（原 `PostProcessing`）、MRT、选择性 Bloom、SSR、GTAO、DoF、TSL Compute 粒子与 VFX。WebGL2 自动回退，但 compute / SSR 等重效果按档位降级。
3. **最重要的认知**：Three.js r187 的 WebGPU 示例已经提供了从「选择性泛光」到「SSR / GTAO / DoF / 运动模糊 / 体积光 / GPU 粒子 / TSL 火焰与龙卷风」的完整积木。我们不需要造渲染引擎，只需要**组合、调参、做美术与演出设计**。
4. **优先级**：先做「镜头运动 + 选择性 Bloom + 自发光 + 墨书大字 + 切牌/和牌手感」，再上「SSR / GPU 粒子 / DoF / 运动模糊」；GTAO/SSGI、VRM 角色、物理破坏后置。
5. **性能红线**：60fps 优先；质量分 Ultra / High / Standard / Low 四档；首屏资源目标 < 20 MB；移动端低档可关闭后处理与阴影；所有演出可跳过、可降级、尊重 `prefers-reduced-motion`。
6. **Phase 1 必须先验证**：在真实浏览器里跑通「选择性 Bloom + 一个 TSL 粒子/光效 + 一个镜头推拉 + WebGL2 回退」，再决定后续投入。当前沙箱无法启动 headless Chrome，浏览器级验证仍是待办。

## 1. 调研记录

### 1.1 SearXNG 查询与命中情况

- 通过 SearXNG JSON 接口检索了以下主题（部分查询由 DuckDuckGo / Bing 引擎返回）：
  - `Three.js WebGPURenderer postprocessing bloom`
  - `three.js webgpu tsl particles compute shader`
  - `three.js webgpu instancing BatchedMesh performance`
  - `three.js webgpu toon shading outline TSL example`
  - `three.js webgpu SSR screen space reflections example`
  - `three.js webgpu VFX flames tornado particles example`
  - `3D mahjong game rendering techniques PBR tiles`
  - `github 3D mahjong three.js riichi open source`
  - `3D 麻将游戏开发 技术 牌桌`
  - `雀魂 3D 渲染 牌桌 技术`、`麻雀 3D 演出 技術 開発`
  - `WebGPU games showcase Three.js Babylon PlayCanvas 2026`
- 结果质量参差：DuckDuckGo 偶尔 CAPTCHA、Bing 对中文关键词噪声较大；因此**以 Three.js 官方手册/示例/源码为主证据**，第三方文章只作线索。
- 本地插件的 `web_search` 对 SearXNG 请求出现超时/HTTP 522；改用同一实例的 JSON 接口通过 `web_fetch` 完成检索。实例本身可用，但响应不稳定，后续自动化检索建议加缓存与重试。

### 1.2 关键发现

1. **官方后处理管线已经换代**：`WebGPURenderer` 使用 `RenderPipeline`（替换旧 `EffectComposer`），通过 `pass()` 与 TSL 节点组合效果，内置 MRT；示例涵盖 Bloom、选择性 Bloom、SSR、SSR 降噪、SSGI、AO、DoF、运动模糊、Outline、色差、径向模糊、God Rays、Lensflare、Anamorphic、TRAA/SMAA/FXAA、3D LUT 等。
2. **选择性 Bloom 是「炫酷但不糊」的关键**：官方提供 `webgpu_postprocessing_bloom_selective` 与 `bloom_emissive`，可通过 MRT/emissive 只让立直棒、宝牌、和牌文字、霓虹边缘发光，而不是整屏泛白。
3. **TSL 可以覆盖材质与 VFX**：Fresnel 边缘光、Toon、Dissolve、Hologram、Fresnel + 扫描线等都可以用节点材质完成；`MeshToonNodeMaterial` + gradientMap + 官方 outline 后处理（参考 `webgpu_materials_toon`、`webgpu_postprocessing_outline`）可做番剧风。
4. **GPU 粒子/VFX 已有官方样例**：`webgpu_compute_particles`、`webgpu_tsl_compute_attractors_particles`、`webgpu_tsl_vfx_flames`、`webgpu_tsl_vfx_tornado`、`webgpu_tsl_vfx_linkedparticles`、`webgpu_compute_particles_fluid/rain/snow` 等，适合做金粉、纸花、墨迹、火花、光带、旋风。
5. **WebGPU 的差异化能力在 compute 与高级后处理**：compute 粒子、MRT、SSR/SSGI/GTAO 等是 WebGPU 档位的主要卖点；WebGL2 回退只能支持 TSL 的基础路径与受限 compute（transform feedback 简单场景），复杂 compute 特性需降级或关闭。
6. **性能预算比效果数量更重要**：2026 年的 Web 游戏实践建议先定帧预算（16.6ms、250 draw calls、60 万三角形、350 MB 贴图内存作为中档参考），再做动态分辨率（0.65–1.0）与首屏体积控制（首玩 < 20 MB）。这些是行业经验值，不是硬性标准，但值得写进项目预算。
7. **同类 3D 麻将项目**：
   - `saki-mahjong` 的 3D 牌桌代码约 354 KB，包含发牌、摸切、鸣牌、立直、和牌、水/风/星空/闪电/墨书大字/VRM 角色等大量演出，证明「Web 端 3D 日麻演出」可行，但也说明全量演出工程量巨大；其无许可证，只可参考思路。
   - `cymheart/3DMahjong`（Unity）强调「麻将机抽象 + 命令驱动动作 + 消息驱动 + 规则层」，动作与规则解耦、可录制回放；这与我们的 `事件 → 表现队列` 架构一致。
   - `wangchaozhi/3DChinese-Mahjong`（Godot 4.7）用脚本程序化生成 136 张牌、3D 牌桌、UI 与音效，说明「程序化 3D 麻将」可作为零美术起步方案。

## 2. 视觉方向

| 方向 | 关键词 | 优点 | 成本 / 风险 | 建议 |
| --- | --- | --- | --- | --- |
| **A. 和风霓虹电影感（Neo-Wa Cinematic）** | 深夜雀庄、黑漆牌桌、暖灯笼、青色霓虹边光、象牙白牌面、金/赤点缀、选择性泛光、镜头推拉 | 高级、酷、适合 WebGPU 后处理；不需要角色版权；可读性好 | 需要较好的灯光/环境贴图与调色；SSR/泛光调参要克制 | **默认方向** |
| B. 月下赛博和风 | 雨夜、霓虹招牌、湿地面反射、全息 HUD、樱花/雨粒子 | 视觉冲击最强；SSR/雾/粒子天然适配 | 环境资产与场景复杂度高；移动端压力大；容易盖过牌面 | 作为「夜间主题 / 赛季皮肤」或和牌终局特别演出，不作首发默认 |
| C. 番剧 / 漫画风 | 卡通渲染、描边、速度线、大字、切入特写、夸张特效 | 最接近二次元日麻的「燃」感；角色表现力强 | 需要角色/立绘/配音资产；Toon 材质与描边要统一美术；IP 与美术成本高 | 如果后续走角色养成/二次元路线，再切到 C；MVP 不做角色 |
| D. 写实录播风 | PBR 木桌、实体牌、电影级光影、浅景深 | 质感真实、耐看 | 资产与光照成本最高；手机性能差；缺乏「游戏感」 | 不作首发；可做高画质静态展示或回放模式 |

**推荐组合**：A 作为默认主题；B 的雨夜/霓虹元素作为终局或赛季主题；C 作为后续角色皮肤/主题包。默认镜头仍是**可读性优先的高位 2.5D 视角**（约 55–60° 俯角），在发牌、立直、杠、和牌时切到电影镜头。

**具体画面设想（A）**

- **场景**：深夜的高级雀庄，黑漆/深胡桃木牌桌，桌面有细微金线纹样与柔和反射；四周暖色纸灯笼 + 青色霓虹边光；背景是虚化的街景/室内陈设，不抢主体。
- **牌**：当前实现为银色金属牌体（金属 PBR 材质 + PMREM 环境反射），透明背景 SVG 牌面叠加；牌背金属绿；赤五由 SVG 红色字形呈现；牌山码放整齐，手牌略放大、正向。（早期方案为象牙白牌体，可在后续主题中保留。）
- **中央**：局况/分数/宝牌/立直棒集中在中央控制台或桌角，像实体麻将机仪表；用发光材质但不过曝。
- **HUD**：半透明和纸/玻璃质感，细金线或霓虹描边；操作按钮（吃/碰/杠/立直/荣和/自摸/跳过）有轻微呼吸光；可用键盘快捷键。
- **镜头**：默认高位斜俯视；和牌时推近到和牌者手牌，役满时环绕/低角度仰拍；切牌时轻微跟随，不频繁晃动以免眩晕。

## 3. 渲染管线：从「能看」到「炫酷」

### 3.1 基础管线

```text
WebGPURenderer（WebGPU 优先 / WebGL2 回退）
  └─ RenderPipeline（TSL 节点图，替代 EffectComposer）
       ├─ scene pass（MRT：output / normal / velocity / emissive …）
       ├─ 选择性 Bloom（只对 emissive/亮部）
       ├─ SSR（漆面/桌面反射，可选降噪）
       ├─ GTAO / AO（接触阴影，可选）
       ├─ DoF（仅和牌/演出镜头）
       ├─ Motion Blur / 径向模糊 / 色差（仅冲击瞬间）
       ├─ 调色 / 3D LUT / 暗角 / 颗粒（统一氛围）
       └─ 抗锯齿（TRAA / SMAA / FXAA，按档位）
```

- 官方手册明确：`RenderPipeline` 替换旧 `EffectComposer`；效果链是节点组合，支持 MRT；Tone Mapping 与色彩空间转换在链尾自动处理，也可用 `renderOutput()` 自行控制。
- 参考官方示例：`webgpu_postprocessing_bloom`、`webgpu_postprocessing_bloom_selective`、`webgpu_postprocessing_bloom_emissive`、`webgpu_postprocessing_ssr`、`webgpu_postprocessing_ssr_denoise`、`webgpu_postprocessing_ao`、`webgpu_postprocessing_dof`、`webgpu_postprocessing_motion_blur`、`webgpu_postprocessing_godrays`、`webgpu_postprocessing_anamorphic`、`webgpu_postprocessing_outline`、`webgpu_postprocessing_ca`、`webgpu_postprocessing_traa`。
- **不要把后处理当作默认常开**：普通对局只保留 Bloom + 调色 + 抗锯齿；SSR/GTAO/DoF/运动模糊按档位与演出开关。

### 3.2 选择性 Bloom（优先级 P0）

- 让立直棒、赤宝牌、宝牌指示牌、和牌大字、霓虹灯牌、UI 高亮进入 Bloom，而不是整屏发光。
- 官方提供 `bloom_emissive` 与 `bloom_selective` 示例；通过 MRT 的 `emissive` 附件或材质 `emissiveNode` 控制参与泛光的对象。
- 在 TSL 中可用 `emissiveNode` 叠加 Fresnel/扫描线/脉动光；例如立直时让宣言牌和立直棒的自发光短暂增强，再回落到稳定值。
- 阈值、强度、半径做成可调参数；暗色牌桌环境下泛光才好看，避免把白色牌面也烧成一片。

### 3.3 材质：PBR-lite + 风格化点缀

- **牌体**：`MeshStandardNodeMaterial`（roughness 约 0.35–0.55）或 `MeshPhysicalNodeMaterial`（clearcoat 低强度，仅高光需要时使用）；避免全牌 transmission/清漆导致移动端过重。
- **牌面**：37 面图集（34 种 + 3 赤五）或 37 张小贴图；颜色空间正确；可用 normal/roughness 细节图增强雕刻感。
- **立直棒/本场棒**：白色亚克力 + 红色点/发光边；用 emissive 参与选择性 Bloom。
- **赤宝牌**：红色金属箔感（emissive 微光 + 高光），不改变牌面可读性。
- **Fresnel 边缘光**：用 TSL `normalView`、`positionViewDirection` 做细边缘光，勾出牌体轮廓与霓虹反射感。
- **Toon / Outline（仅方向 C）**：`MeshToonNodeMaterial` + gradientMap + 官方 outline 后处理；不要在 PBR 方向混用卡通描边，除非统一美术。
- **Dissolve / Hologram**：用于和牌特效消失、牌灵/全息提示、赛季主题；官方 TSL 示例提供了可直接改写的基础片段。

### 3.4 光照与环境

- 一个主方向光/聚光灯（带阴影）+ 半球/环境光 + 霓虹补光（青色/暖色）；桌面重点区域用聚光灯，四周压暗，形成舞台感。
- 环境贴图（PMREM + HDRI 或程序化环境）提供 PBR 反射；桌面/牌体高光才自然。官方示例：`webgpu_pmrem_scene`、`webgpu_hdr`、`webgpu_materials_envmaps`、`webgpu_lights_rectarealight`、`webgpu_lights_spotlight`。
- 阴影：单方向光阴影贴图 2048（桌面）/1024（移动端）或关闭；接触阴影/软阴影可选。避免多盏实时阴影灯。
- 氛围：轻雾、体积光锥（`webgpu_volume_lighting`、`webgpu_postprocessing_godrays`）、灯光光束；只在低角度电影镜头/和牌时增强。
- 反射：SSR 只给漆面桌布/金属装饰，不给所有牌；SSR 降噪按档位开启。

### 3.5 GPU 粒子与 TSL VFX

- 官方示例已经覆盖：`webgpu_compute_particles`、`webgpu_tsl_compute_attractors_particles`、`webgpu_tsl_vfx_flames`、`webgpu_tsl_vfx_tornado`、`webgpu_tsl_vfx_linkedparticles`、`webgpu_compute_particles_fluid`、`webgpu_compute_particles_rain`、`webgpu_compute_particles_snow`、`webgpu_tsl_galaxy`。
- TSL compute 模式：`Fn(...)().compute(count)` + `instancedArray` + `instanceIndex`；每帧 `renderer.compute(node)` 后绘制；材质从同一 storage buffer 读取。适合金粉、火花、墨尘、纸花、雨/雪、能量流。
- **WebGL2 回退限制**：简单 compute 可通过 transform feedback 运行；atomics、workgroup shared memory、storage textures 等 WebGPU 特性不可用。因此粒子上限与效果类型要分档；低档用 InstancedMesh/CPU 粒子或直接关闭。
- 对麻将场景的高性价比效果：
  - 切牌落桌：少量火花/墨尘 + 微震屏。
  - 立直：赤/金光柱 + 上升光粒 + 短暂慢动作。
  - 鸣牌：被鸣牌拖光飞行 + 副露底部光池 + 冲击波环。
  - 杠：宝牌翻开时的光柱 + 金粉/纸花。
  - 和牌：金色墨书大字（可用 canvas 纹理/TSL 描边）、聚光、光带扫过、金粉雨；役满时闪电/龙卷/星空等更强演出。
  - 流局：牌收拢、听牌亮起、粒子归拢。
- 自定义 VFX 可以用 TSL 写 Ribbon/Shockwave/Lightning；Saki 的开发文档列出了它参考的开源特效思路（ultra-elements、WebGL Water 等），可以作为实现清单，但**必须重写、不得复制代码/素材**。

## 4. 场景、镜头与动画

### 4.1 场景结构

- `TableScene`：桌面、桌框、四家座位组（按视角旋转 90°）、中央控制台、牌山/王牌、牌河、手牌、副露、立直棒/本场棒。
- `TileView`：136 张牌；每张牌有唯一 ID、牌种、可见性、位置/旋转/缩放目标；动画由表现队列驱动。
- `FxLayer`：粒子、光柱、冲击波、墨书大字、镜头震动等短生命周期对象；对象池复用，避免 GC。
- `CameraDirector`：标准视角/电影视角/和牌特写/自由调试视角；带缓动与防眩晕限制。
- `HudLayer`（React）：局况、分数、宝牌、操作按钮、结算弹窗；不参与 3D 渲染循环。

### 4.2 镜头语言

- **标准**：高位 2.5D（俯角约 55–60°），自己的手牌在下方，对手手牌牌背朝上；确保牌河、副露、宝牌都清晰。
- **低角度 3D**：用户可切换；适合截图/观战/沉浸，但默认不用，避免挡住牌河。
- **电影镜头**：发牌推近、立直轻微推近+慢动作、杠拉近宝牌、和牌推近和牌者并显示大字、役满环绕/仰拍。镜头运动必须可跳过，且不改变逻辑状态。
- **反馈**：切牌落桌的短促回弹、微震屏、音效对点；避免长时间镜头晃动，提供「镜头震动」开关。

### 4.3 动画时间线

| 事件 | 表现（MVP 先做基础版，Phase 3 加炫酷版） |
| --- | --- |
| 开局/配牌 | 骰子/牌山展开、逐张飞牌、手牌立起、镜头推近再回到标准 |
| 摸牌 | 牌从牌山飞入/滑入，手牌微移，摸牌单独抬起 |
| 切牌 | 选中抬起、飞出弧线、落入牌河、回弹/微尘/轻震 |
| 立直 | 宣言牌横置、立直棒飞入中央、竖向光柱、暗角/慢动作、音效 |
| 吃/碰 | 被鸣牌拖光飞向副露、组牌亮起、底部光池/冲击波 |
| 明杠/暗杠/加杠 | 四张牌展开/叠放、翻杠宝牌、光柱/金粉 |
| 和牌 | 倒牌、聚光灯、镜头推近、墨书「荣和/自摸」、役种卡片、点数滚动、金粉/纸花 |
| 役满 | 全屏专属演出（闪电/龙卷/星空/墨浪），镜头环绕，音效强化 |
| 流局 | 手牌收拢、听牌亮起、罚符结算 |

- 所有演出由语义事件驱动，引擎不等待动画；表现队列可快进/跳过；支持「动画速度 1x/2x/4x」与「关闭演出」。
- 动画细节参考 Saki 的节奏设计（倒牌延迟、聚光灯、牌被鸣走后的补横、里宝牌翻开顺序等），但代码与素材需完全自研。
- 物理：**不用于规则/牌位置**。可选轻量物理只用于骰子、立直棒抛出、牌墙倒塌等纯装饰；引入 Rapier/Havok 会增加包体与不确定性，MVP 不建议。

### 4.4 手/角色

- 零角色起步：用牌、镜头、光效、音效和大字撑起演出；这比做角色便宜得多，也避免美术/IP 风险。
- 进阶：风格化手模/袖口（仅出牌、摸牌、立直、和牌时出现）或 VRM 角色；Saki 的 VRM 模型与手部动作代码量很大，应作为 Phase 3/4 的独立主题包，而不是 MVP 前置。
- 如果走番剧风，角色立绘/切入/语音是核心成本，需单独评估预算与版权。

## 5. 质量档位与性能预算

### 5.1 四档质量

| 档位 | 后端 | 后处理 | 粒子/VFX | 阴影/环境 | 目标设备 |
| --- | --- | --- | --- | --- | --- |
| **Ultra** | WebGPU | Bloom + SSR + GTAO + DoF（演出）+ 调色 + TRAA/SMAA；可选运动模糊 | TSL Compute 粒子 5–20 万；体积光/光柱；雨/雪/金粉 | 阴影 2048；HDRI/PMREM；桌面反射 | 桌面独显（GTX 1660 Super / RTX 2060 级或更好） |
| **High** | WebGPU | Bloom + SSR（低采样）+ 调色 + 抗锯齿；DoF 仅和牌 | Compute 粒子 2–5 万；光柱/冲击波 | 阴影 2048；PMREM | 桌面核显/独显 1080p 60fps |
| **Standard** | WebGPU / WebGL2 | Bloom（TSL）+ 调色；无 SSR/DoF | CPU/Instanced 粒子 2–5 千；简单光效 | 阴影 1024 或关闭；简化环境 | 笔记本/中端设备 60fps |
| **Low** | WebGL2 / 移动 | 关闭或极简 Bloom；无调色/抗锯齿依赖 | 粒子 ≤ 1 千；仅关键光效 | 无实时阴影/低分辨率 | 移动端/老旧设备 30–60fps |

- 自动检测：`navigator.gpu` 存在 + 初始化成功 → WebGPU 档；否则 WebGL2。初始化失败自动重试 `forceWebGL`。
- 后端识别：源码确认 `WebGPURenderer.backend.isWebGPUBackend === true`（WebGL 回退为 `isWebGLBackend === true`）；UI 显示当前后端。
- 动态分辨率：`setPixelRatio` 在 0.65–1.0 的渲染比例间调整；连续超预算（如 10 秒）才降档，不在关键动作中途跳变；用户可在设置中锁定档位。
- 首帧/首次交互：预编译着色器（`compileAsync` / `compile`），加载界面掩盖首次编译卡顿。

### 5.2 初始预算（Phase 1 实测后调整）

| 项 | 预算 |
| --- | --- |
| 帧时间 | 16.6 ms（60fps）；移动端低档允许 33 ms |
| draw calls | 桌面 < 250–300；移动 < 150–200 |
| 可见三角形 | < 60 万（中档参考；麻将场景通常远低于此） |
| 贴图内存 | 桌面 < 350 MB；移动 < 150 MB；优先 KTX2 |
| 首屏资源 | 目标 < 20 MB；主题/角色/高清贴图按需加载 |
| 首屏 JS（gzip） | 目标 ≤ 400 KB；AI Worker、设置、回放按需加载 |
| 后处理 | 普通对局只开 Bloom + 调色；SSR/DoF 仅在高质量/演出时启用 |

> 当前基线：`three/webgpu` + `majiang-core` 单 chunk 约 857.86 KB（gzip 232.78 KB），还未包含 React、UI、游戏逻辑与后处理。需要代码分割与按需加载；3D 资源（模型、贴图、音效）才是首屏体积的主要部分。

## 6. 资产路线

| 资产 | 方案 | 许可/注意事项 |
| --- | --- | --- |
| 牌面 | **当前**：[lietxia/mahjong_graphic](https://github.com/lietxia/mahjong_graphic)（M+ FONT LICENSE，可商用）；备选 [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)（CC0） | 当前使用透明背景 SVG 叠加在金属牌体上；5z 由上游 5z 去底得到；记录来源与许可 |
| 牌体 | 程序化圆角牌体（Three.js）+ 可选 Blender 高模烘焙 | 自研资产，成本低；所有牌共享几何体 |
| 牌桌/场景 | Blender 建模 + PBR 贴图（自研或 CC0），导出 GLB；或先用程序化桌面 | 注意贴图压缩（KTX2/WebP）、面数、UV；场景不遮挡牌面 |
| 环境/HDRI | 自建或 CC0 HDRI（如 Poly Haven） | 记录来源与许可证；提供程序化环境兜底 |
| 字体 | OFL 字体（如霞鹜文楷/思源）用于 UI 与墨书 | 字体许可允许嵌入/分发；大字节子集化或运行时裁剪 |
| 音效/BGM | 自制、CC0 或明确许可的素材 | 不要使用商业游戏语音/音乐；保留授权记录 |
| 3D 牌模型 | 可参考 [Magory Mahjong Tiles 3D](https://magory.itch.io/mahjong-tiles-3d)、[mahjong.wtf 建模文章](https://mahjong.wtf/?p=843) 或 Unity PBR 包的造型思路 | 第三方模型/素材需确认许可后再使用；更建议程序化牌体 + 自研贴图 |
| 角色/VRM | 后续主题包；参考 Saki 的 VRM 路线 | 模型、动作、配音均需许可；不进 MVP |

**资产管线建议**

1. 牌面：SVG/矢量源 → 统一描边/配色 → 图集（2048² 或 1024² 移动档）→ WebP/PNG 或 KTX2。
2. 场景：Blender → GLB → `gltf-transform` 裁剪/压缩 → KTX2；首屏只加载必要场景，主题包懒加载。
3. 字体：子集化到牌面/大字所需字符；避免运行时下载大字体。
4. 音频：统一响度、压缩格式、首次手势后加载；音效与动画时间点对齐。

## 7. 分阶段落地路线

### Phase 1 · 视觉 Spike（与规则适配 Spike 并行）

- [x] 程序化 3D 自动麻将桌：牌桌 + 136 张牌槽位 + 37 面程序化 CanvasTexture + WebGPU/WebGL2 回退 + 2D 切换（代码、布局测试与模拟渲染器测试完成，见 [tech-stack.md](tech-stack.md) 6.6）。
- [ ] 在真实 Chrome/Edge 中验证双后端画面与交互，记录 FPS、draw calls、贴图内存、首屏包体；确认 WebGL2 回退可接受。
- [ ] 选择性 Bloom：立直棒/赤宝牌/宝牌指示牌发光，其他牌不泛光；对比开关效果。
- [ ] 一个 TSL 粒子或光柱效果（例如立直光柱/切牌火花）+ 一个镜头推近/回位。
- [ ] Go/No-Go：如果选择性 Bloom + 基础 VFX 在 WebGPU 可用、WebGL2 可接受，则进入 Phase 2；否则缩小后处理范围或更换方案。

### Phase 2 · MVP 演出

- [ ] 完整对局动画：配牌、摸牌、切牌、立直、吃碰杠、和牌、流局；可跳过/加速。
- [ ] 标准/低档质量；Bloom + 简单粒子 + 墨书大字（和牌）。
- [ ] 镜头预设（标准/沉浸/俯视）；设置面板可开关震动、后处理、动画速度。
- [ ] 移动端低档验证（真实设备）。

### Phase 3 · Wow 层

- [ ] SSR 漆面反射、GTAO、DoF、运动模糊、色差、径向模糊（按档位/演出）。
- [ ] TSL Compute 粒子：金粉、纸花、墨尘、雨/雪；对象池与性能上限。
- [ ] 役满专属演出、和牌镜头环绕、立直慢动作/光柱、杠宝牌光效。
- [ ] 夜间/月下主题（B 方向）与主题切换；环境音/BGM 分层。
- [ ] 手模/VRM 角色主题包（如走二次元路线）。

### Phase 4 · 联机与赛季主题

- 房间/观战/回放与主题皮肤；GPU 粒子/后处理按档位继续优化。

## 8. 「炫酷性价比」排序

| 优先级 | 技术/演出 | 成本 | Wow 值 | 说明 |
| --- | --- | --- | --- | --- |
| P0 | 镜头运动 + 缓动 + 微震屏 + 落桌反馈 + 音效对点 | 低 | 高 | 不需要后处理就能显著提升手感 |
| P0 | 选择性 Bloom + 自发光立直棒/赤宝牌/大字 | 中 | 高 | 暗色环境 + 局部发光是「高级感」核心 |
| P0 | 墨书大字（荣/自摸/立直/杠） + 和牌倒牌/聚光 | 中 | 高 | 参考 Saki 的笔刷/聚光灯思路，自研实现 |
| P1 | 光柱/冲击波/拖光/金粉粒子（CPU/Instanced 起步） | 中 | 高 | 先做少量高质量、可复用的效果 |
| P1 | SSR 漆面桌面反射 + HDRI/环境光 | 中高 | 高（桌面） | 低档关闭；只在漆面/金属上启用 |
| P2 | TSL Compute 粒子（金粉雨/纸花/墨尘） | 高 | 中高 | WebGPU 档卖点；WebGL2 降级 |
| P2 | DoF/运动模糊/色差/径向模糊（仅演出） | 中 | 高（演出） | 普通对局关闭，避免糊与眩晕 |
| P2 | GTAO/SSGI | 高 | 中 | 对麻将场景提升有限，后置 |
| P3 | 手模/VRM 角色/剧情主题 | 很高 | 高 | 需要美术与许可，独立主题包 |
| P3 | 物理骰子/牌墙倒塌 | 中高 | 中 | 纯装饰；可选，注意包体与确定性 |

## 9. 风险与取舍

- **WebGPURenderer 仍属实验性**：锁定 `three@0.187.0`；后处理/材质只用官方示例验证过的路径；升级前跑双后端回归。
- **WebGL2 回退能力有限**：compute 粒子、SSR/SSGI、部分后处理可能不可用或性能差；低档必须优雅降级，不能出现黑屏/卡死。
- **后处理成本**：全屏 pass 在移动端昂贵；Bloom/SSR/DoF 按档位开启；避免同时开一堆效果。
- **透明度/过绘制**：粒子与光柱用加色混合时容易过绘制；控制粒子数量与覆盖面积，移动端减半。
- **可读性**：暗色场景 + Bloom 容易让牌面发灰/过曝；牌面亮度/对比度单独校准；提供「关闭特效」与「高对比牌面」选项。
- **眩晕**：镜头推拉/震动可关闭；尊重 `prefers-reduced-motion`；避免频繁大幅晃动。
- **美术成本**：不要一开始做角色/VRM；用程序化牌体 + CC0 牌面 + 场景/灯光/后处理做出第一版「高级感」，再逐步加资产。
- **许可证**：当前牌面为 `lietxia/mahjong_graphic`（M+ FONT LICENSE，允许商用/修改/再分发）；其他牌面/字体/模型/音效/HDRI 逐项记录；不复制 Saki、Autotable 牌图、商业游戏素材。
- **自动化测试**：WebGPU 在 headless CI 中支持不稳定；WebGL2 自动化 + 手工/GPU runner 矩阵；布局与时间线逻辑用纯函数单测覆盖。

## 10. 需要拍板的视觉决策

1. 默认主题是否采用 **A. 和风霓虹电影感**？还是直接走 **C. 番剧风**（需要角色/美术投入）？
2. 是否接受「零角色起步」——先用牌桌、镜头、光效、墨书、音效做炫酷感，角色/VRM 后置？
3. 默认镜头用高位 2.5D（可读性优先）还是低角度 3D（沉浸优先）？建议默认 2.5D + 演出切镜头。
4. 首屏资源预算是否按 < 20 MB 设计？是否允许按主题懒加载高清贴图/场景？
5. 是否需要移动端 60fps，还是移动端 30fps + 关闭重效果即可？

## 11. 参考链接

**Three.js 官方**

- [Three.js Manual · WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer)
- [Three.js Manual · Post-Processing with WebGPURenderer](https://threejs.org/manual/pages/webgpu-postprocessing.html)
- [Three.js Docs · WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html)
- [Three.js r187 示例清单（files.json）](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/files.json)
- [WebGPU 选择性 Bloom 示例](https://threejs.org/examples/webgpu_postprocessing_bloom_selective.html)
- [WebGPU Bloom 示例](https://threejs.org/examples/webgpu_postprocessing_bloom.html)
- [WebGPU SSR 示例](https://threejs.org/examples/webgpu_postprocessing_ssr.html)
- [WebGPU SSR + 降噪示例](https://threejs.org/examples/webgpu_postprocessing_ssr_denoise.html)
- [WebGPU AO 示例](https://threejs.org/examples/webgpu_postprocessing_ao.html)
- [WebGPU DoF 示例](https://threejs.org/examples/webgpu_postprocessing_dof.html)
- [WebGPU 运动模糊示例](https://threejs.org/examples/webgpu_postprocessing_motion_blur.html)
- [WebGPU God Rays 示例](https://threejs.org/examples/webgpu_postprocessing_godrays.html)
- [WebGPU Outline 示例](https://threejs.org/examples/webgpu_postprocessing_outline.html)
- [WebGPU 色差示例](https://threejs.org/examples/webgpu_postprocessing_ca.html)
- [WebGPU Toon 材质示例](https://threejs.org/examples/webgpu_materials_toon.html)
- [WebGPU Clearcoat 示例](https://threejs.org/examples/webgpu_clearcoat.html)
- [WebGPU Compute 粒子示例](https://threejs.org/examples/webgpu_compute_particles.html)
- [WebGPU TSL Compute 粒子示例](https://threejs.org/examples/webgpu_tsl_compute_attractors_particles.html)
- [WebGPU TSL VFX Flames 示例](https://threejs.org/examples/webgpu_tsl_vfx_flames.html)
- [WebGPU TSL VFX Tornado 示例](https://threejs.org/examples/webgpu_tsl_vfx_tornado.html)
- [WebGPU BatchedMesh 示例](https://threejs.org/examples/webgpu_mesh_batch.html)
- [WebGPU 体积光示例](https://threejs.org/examples/webgpu_volume_lighting.html)
- [WebGPU PMREM 场景示例](https://threejs.org/examples/webgpu_pmrem_scene.html)

**技术文章 / 社区资料**

- [Three.js Resources · TSL Examples: Fresnel, Toon, Dissolve, Hologram & More](https://threejsresources.com/webgpu/tsl-examples)
- [Three.js Resources · Compute Shaders in Three.js with WebGPU and TSL](https://threejsresources.com/webgpu/compute-shaders)
- [Three.js Resources · Performance Optimization Checklist](https://threejsresources.com/guides/performance-optimization)
- [AppScale · Web Games with Three.js, Babylon.js and WebGPU: A Practical Guide for Small Teams (2026)](https://appscale.blog/en/blog/web-games-threejs-babylonjs-webgpu-indie-guide-2026)
- [Codrops · Interactive 3D with Three.js BatchedMesh and WebGPURenderer](https://tympanus.net/codrops/2024/10/30/interactive-3d-with-three-js-batchedmesh-and-webgpurenderer/)

**同类项目 / 资产**

- [chaseyun-ai/saki-mahjong · 开发说明](https://github.com/chaseyun-ai/saki-mahjong/blob/main/docs/development.md)（仅参考思路；无许可证，不复制代码/素材）
- [cymheart/3DMahjong](https://github.com/cymheart/3DMahjong)（Unity，命令驱动的 3D 麻将机架构参考）
- [wangchaozhi/3DChinese-Mahjong](https://github.com/wangchaozhi/3DChinese-Mahjong)（Godot 4.7 程序化 3D 麻将）
- [Magory Mahjong Tiles 3D](https://magory.itch.io/mahjong-tiles-3d)（PBR 麻将牌模型，使用前核对许可）
- [mahjong.wtf · 3D Modeling Mahjong Tiles in Blender](https://mahjong.wtf/?p=843)
- [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)（CC0 牌面）
- [lietxia/mahjong_graphic](https://github.com/lietxia/mahjong_graphic)（当前牌面 SVG，M+ FONT LICENSE）
