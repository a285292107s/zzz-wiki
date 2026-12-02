# 决策记录 0031：hero 画幅放开缩放，四件套全量进飞行目的地

Status: implemented
Class: feature

> 后续补了可选的横向变换原点 `originX`（[决策记录 0032](./0032-framing-origin-x.md)）；
> 本记录关于 `zoom / originY` 的结论不变。

## Problem

详情页桌面横幅是 2.8:1 的 hero 画幅，源图规格却横跨 1.58–3.0:1。此前 hero 只允许 `pos / posY`
两个平移量（见[决策记录 0013](./0013-multi-aspect-framing.md)），校准工具在 hero 模式不给缩放手柄。
实际校准时这不够用：上下透明边较宽的图在 2.8 带里会留出明显空白，宽构图角色的头又可能落得偏小；
其它五个画幅都能放大收窄取景窗，唯独 hero 只能左右/上下挪，构图约束被卡死在一个轴向上。

当初禁缩放的核心理由是共享元素飞行可比：起飞前的原地变形要精确等于降落端，若目的地带 `zoom`，
快照的内容尺度会跟着变，而当时的变形只复制了平移。这条理由可以用「把缩放一起复制」解决，
不是必须禁止缩放的几何约束。

## Decision

**`hero` 与其它画幅一样消费四件套 `{ pos, posY, zoom, originY }`；定死的只有画幅比 2.8:1。**

- **校准工具**：`/calibrate` 的 hero 模式恢复右下角缩放手柄，与其它画幅同一套拖拽逻辑；
  `zoom` 上下限仍为 1–3，取景窗不得大于源图。派生起点（`deriveHeroFraming`）仍是 `zoom` 恒 1 的
  cover 平移，放大由作者在工具里显式调整后落盘。
- **详情页桌面横幅**（`AgentHead`）：`object-position: {pos} {posY}`、`transform-origin: 50% {originY}%`、
  `transform: scale({zoom}) scaleX({flipH})`，与 `/calibrate` 成品预览逐项同源；transform 字符串由
  `cameraRect.framingTransform()` 生成，保证 `scale` 与 `scaleX` 同时在场。
- **首页飞行的目的地**（`src/utils/deckFraming.ts`）：`DeckDestination` 增加 `zoom / originY`，
  起飞前变形把四件套一起切过去；降落端与起飞端的尺度是同一个数，交接不再有「缩放倍」的跳变。
- **社交卡**（`scripts/build/og-cards.mjs`）：图带 1200×428 与 hero 同比例，按同一套四件套渲染，
  不再只吃平移。
- **数据形状不变**：`modes.hero` 仍是完整四件套，不需要迁移；`tests/featured-pool.test.ts` 的往返用例
  已覆盖 hero 的缩放分支（宽幅源图 `pos / zoom / originY`、窄幅源图 `posY / zoom`）。

## Alternatives considered

- **维持只平移**。这是 0013 的原决议：好处是飞行目的地只剩一次平移，推理最简单。但它把 hero 的构图
  永久锁死在一个轴向，透明边与「头太小」只能靠换素材解决；工具能力与其它五个画幅不一致，
  作者每次都要绕回 9:16 母版重派生。在飞行已能复制 `transform` 的前提下，这个代价没有对等收益。
- **hero 只加缩放、飞行目的地仍按 zoom=1 变形**。起飞前会先放大到校准取景，再以未缩放的取景进快照，
  交接处凭空多出 `zoom` 倍的尺度差——正是本仓库反复修过的「飞完啪地换了个大小」。否决。
- **给 hero 单列一个独立的缩放字段，不并进四件套**。数据形状与读取口（`getFraming` /
  `getHeroFraming`）已经按画幅存四件套，再开一个字段等于把「同一种取景参数」拆成两套语义；
  现有 `cameraRect` 的互逆公式与测试也直接可用，没有理由分叉。
- **hero 改用 16:9 等标准画幅**。版式盒比是 2.8:1，套标准比例要额外裁切或留白，0013 已否决，
  本次不变。

## Consequences

- 代价：飞行目的地多复制 `zoom / originY` 两项，`deckFraming` 与 `AgentHead` 的 CSS 必须保持一致；
  漏改任一处的表现是交接处按缩放倍数跳一下，只靠肉眼与 `hero-flight` 审计兜底。
  hero 放大后可见源图区域变小，校准者要重新目检透明边与头部裁切。
- 收益：hero 的构图能力与其它画幅对齐，透明边、头部大小、留白都能在工具里直接收拾；
  页面、预览、飞行目的地、社交卡四处用同一套公式与同一份数据。
- 遗留缺口：`hero-flight` 的变形断言只能证明「离场尺度 = 降落端 hero 尺度」，不能证明两层快照的
  内容逐像素一致；`AgentHead` 在 860–1199px 的盒比约为 2.2–2.8，该区间仍非严格所见即所得
  （文字不可裁的已知优先项）。本轮数据里 `1601 / 1631 / 1641` 的 hero 已用到 1.0575–1.104 的缩放，
  其余仍为 1；审计按牌堆上的 `data-vt-hero-zoom` 读取目的地尺度，不把 1 写死。

## 关联

- 被取代的部分：[决策记录 0013](./0013-multi-aspect-framing.md) 的「hero 只平移、不缩放」。
- 缩放后横向平移的补齐：[决策记录 0032](./0032-framing-origin-x.md)。
- 取景公式与消费点：[`IMG_GUIDE.md`](../../IMG_GUIDE.md) §3.2 / §3.6 / §6。
- 飞行链路：[`src/utils/viewTransition/README.md`](../../src/utils/viewTransition/README.md)「② 只在宽屏做」。
- 数据形状：`src/domain/featuredPool.ts`；画幅清单：`src/utils/cameraRect.ts` 的 `FRAMING_MODES`。
