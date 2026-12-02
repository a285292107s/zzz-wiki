# 决策记录 0032：取景补 originX，窄源图横画幅缩放后可横向平移

Status: implemented
Class: bug-fix

## Problem

hero 画幅（2.8:1）放开缩放后，校准工具里把取景框放大就**再也拖不动左右**：箱子能缩、能上下挪，横向拖会弹回正中。

根因不是拖拽事件，而是取景模型少一路横向自由度。渲染公式是
`object-fit: cover` + `object-position: {pos} {posY}` + `transform-origin: 50% {originY}%`。
源图比画幅窄（S < A）时，cover 让图正好铺满宽度、上下溢出：横向的 `pos` 没有可偏移的余地，
纵向才有；而 `transform-origin` 的 X 被写死 50%，缩放只能绕正中放大。`cameraRect.framingFromRect`
在 S < A 分支里也确实把 `cx` 丢掉（固定 `pos: '50%'`），拖动算出的新中心根本存不下来。

hero 源图横跨 1.58–3.0:1，多数窄于 2.8，所以这是 hero 的常见路径；16:9 遇到窄源图时同理。

## Decision

**取景参数新增可选的 `originX`（transform-origin 的 X%，缺省 50），只由「源图比画幅窄」那一支使用。**

- **几何**：S < A 时窗口宽 `w = W / zoom`，缩放绕 `originX` 进行，
  `cx = W/2 + (originX/100 − 0.5) × (W − w)`；`zoom=1` 时 `W−w=0`，`originX` 自动回落 50（没有横向余量）。
  `framingFromRect` 反解 `originX = clamp(0.5 + (cx − W/2)/(W − w), 0, 1) × 100`，保留 0.1% 精度。
- **S ≥ A 不变**：横向仍由 `pos` 负责，`originX` 写 50；既有数据的 `pos / zoom / originY` 数值与含义不受影响。
- **数据形状**：`originX` 可选、只在非 50 时落盘（与 `flipH` 同一策略）；缺项按 50 解释，65 条既有校准无需迁移。
- **翻转换算**：`originX` 是源侧窗口中心；`flipH` 是成品镜像，CSS 的 X 原点经
  `framingOriginX(originX, zoom)` 换算（`50 + (originX−50)(zoom−1)/(zoom+1)`，zoom=1 时恒 50）。
  直接拿 `originX` 当翻转原点，平移过的画面会被翻到框外——本轮实拍撞到过整张图跑出横幅右侧。
- **消费方**：zod 契约与 `heroCalibration` 读取口；`/calibrate` 的成品预览与网格缩略图；
  `AgentHead` 桌面横幅（`--hero-wide-origin-x`）与移动端头图；`AgentCardGrid`；首页飞行目的地
  （`deckFraming` 的 `DeckDestination`，与 `AgentHead` 用同一条 `transform-origin`）；社交卡
  （`og-cards.mjs`）。`pool` 条目也带可选 `originX`，免得 9:16 与 `pool` 派生两处漂移。
- **工具行为**：窄源图进入 hero 时先拖手柄放大，再横向拖取景框；`zoom=1` 时横向拖不动是几何必然。

## Alternatives considered

- **复用 `pos` 当横向原点**。CSS 侧无法在运行时知道「源图比画幅窄」——`pos` 同时也是 S ≥ A 的
  object-position 横向值，若把它接到 `transform-origin`，所有已校准的竖卡与 hero 在 `zoom > 1`
  时都会整体平移，等于让旧数据换一套语义。否决。
- **用 `transform: translateX(calc((pos − 50%) × (1 − 1/zoom)))` 复用 `pos`**。同样绕不开
  「页面不知道走哪一支」：S ≥ A 时这个平移会与 object-position 叠加。且要依赖 `calc()` 里对
  `var(--zoom)` 做除法、以及百分比 × 数值的求值，兼容面与可读性都不如一个显式参数。
- **只在校准工具里让框动起来，页面不消费 `originX`**。那就破坏「校准所见即页面所见」，横向构图落不了地。否决。
- **顺手把 S ≥ A 的横向范围也扩到全幅**（`zoom > 1` 时 `pos` 只能覆盖未缩放的框，贴不到源图两侧）。
  当时留作缺口；随后在[决策记录 0033](./0033-pan-range-follows-zoom.md) 用「`pos` 允许超出 0–100%」
  解决——不需要在这个轴上再加第二个杠杆，也不影响翻转语义。

## Consequences

- 代价：取景参数多一个可选字段，模型解释多一句「哪一支用哪一路」；校准页、详情页、飞行、社交卡
  都得消费它，漏一处会在对应端横向偏掉（渲染不报错）。翻转时还要多一步原点换算，
  社交卡脚本内联了同一公式（`.mjs` 引不了 TS），改公式要同步两处。
- 收益：窄源图横画幅在缩放后能完整横向取景，hero 不再只能绕中心硬裁；既有数据零迁移，
  `originX` 缺省 50 与旧行为逐像素一致。
- 遗留缺口：`hero-flight` 审计只校验尺度，不校验横向原点是否跟着进飞行目的地，
  靠 `deckFraming` 单测与目检兜底。

## 关联

- 触发这次补齐的缩放能力：[决策记录 0031](./0031-hero-framing-zoom.md)。
- 纵向平移范围的同类补齐：[决策记录 0033](./0033-pan-range-follows-zoom.md)。
- 取景公式与分支：[`IMG_GUIDE.md`](../../IMG_GUIDE.md) §3.2 / §3.6。
- 数据形状：`src/domain/featuredPool.ts`；几何：`src/utils/cameraRect.ts`。
