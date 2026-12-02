# audits/README.md — 量化审计脚本工具箱（playwright-cli run-code --filename）

**日常改页面不在本表里跑**：`src/views/` 或 `.vue` 样式改动先跑 `pnpm run verify:ui`（dev 5173 上的快检：
渲染锚点 / 图片 alt / 横向溢出 / 控制台错误 / axe，3 个断点，实测约 11 秒，**不需要构建**）。
本表的 23 个脚本是**发版/月度门槛**（`pnpm run audit:all`，前置 `pnpm run build:ci && pnpm run preview`）；
合并前快速兜底只跑核心 7 项：`pnpm run audit:core`（内容/溢出/axe/键盘旅程/传输预算/CSP/重排）。
判据与基线不变。

每个脚本对应一项品质基线检查（基线数值见 QUALITY.md）。
运行前提：`pnpm run build:ci` && `pnpm run preview`——**本仓库的 `preview` 已固定 `--port 4175`**，下面的 23 个脚本全部指向 `http://localhost:4175`，端口必须一致，否则全套跑不起来。

**一条命令跑全套**：`pnpm run audit:all`（scripts/audit-all.mjs）——按下面的表格逐个执行、
汇总通过/失败/需人工判读，失败即非零退出。`pnpm run audit:core` 同一条链路，只跑核心 7 项。
每个脚本的**通过判据显式声明**在该文件的 RULES 表里（不靠猜返回结构）；**新增审计脚本必须
同时补判据**，否则会被标「？需人工判读」而不会默认通过。`pnpm run audit` 仍只列清单。

| 脚本 | 检查项 | 基线 |
|---|---|---|
| viewport-overflow.js  | 8 视口 × 9 路由横向溢出 | 0 |
| transfer-profile.js   | 首访传输预算（冷缓存总重 + 分类明细；总重 <3MB 竞奖档 / 字体 ≤1.2MB / 图片 ≤1MB） | 53 请求 / 751KB（js 61 + css 25 + 字体 189 + 图片 436 + json 40；**2026-10 实测，运行取当前值**） |
| quick-search.js       | ⌘K 检索链路端到端（中文高亮/罗马字命中/结果态预激活/空态键盘路径） | 4/4 |
| slider-keyboard.js    | 滑条键盘操作（8 实例） | 全部响应 |
| font-weight-calibration.js | CJK 衬线实际渲染字重标定 | 生产 = wght 500 实例 |
| axe-a11y.js          | axe-core 全量规则（**14 路由 × 桌面/移动 = 28 组合**，含详情 404 态） | 0 violations |
| axe-states.js        | 交互面板**展开态**的 axe（窄屏底部栏更多面板/下拉/检索/浮层/空态） | 6 状态 0 violations |
| print-mode.js        | 打印（纸墨模式）：白纸黑字/外壳隐藏/内容保留/站尾出处含版本号 | **30/30**（5 路由 × 6 断言） |
| forced-colors.js     | 高对比度模式：结构线/状态/滑条可见 | 8/8 |
| csp-check.js         | 生产安全响应头本地验证（拦截注入 CSP 后走关键路径） | 0 违规 |
| content-sweep.js     | 全站逐页内容完整性（**页数取自 `dist/sitemap.xml`，不写死**） | 0 异常 |
| focus-visible.js     | 焦点可见性（逐 Tab 位，WCAG 2.4.7） | 130 停靠点 0 缺失（6 路由） |
| typography-audit.js  | 排印合规（字号是否全在 --fs-* 尺度内、字体族、行宽） | 0 越轨 |
| motion-audit.js      | 动效克制性（reduced-motion 覆盖、过长过渡、transition: all） | reduced 0 残留 |
| color-audit.js       | 色彩系统（调色板合规 / 文本 AA / 非文本 3:1） | 0 越轨，最差文本 4.65:1 |
| reflow-spacing.js    | WCAG 1.4.10 重排(320px) + 1.4.12 文本间距 + 320px 命中区 + 触屏档 | 0 溢出/0 裁切/0 过小目标 |
| keyboard-journey.js  | 键盘完整旅程（**20 条任务**，含焦点不被抢 / 详情页返回入口分档（1440 归站头当前类目、768 页头链接可聚焦，见决策记录 0014）/ 窄屏底部栏更多面板 / 点当前页条目也收起 / 底栏与回顶一起下滑隐藏、上滑出现 / 检索面板不重复指路 / Esc 任意焦点位置都能关检索面板 / Ctrl+K 先收更多面板 / 纯空格查询空态判据一致 / 空态「检索范围」只在无最近访问时出现）。条数以脚本内 `add()` 调用为准 | 20/20 |
| ax-tree.js           | 无障碍树（可访问名/标题层级/控件状态/图片名冗余，含详情 404 态） | 0 未命名，0 冗余 |
| offline-check.js     | 离线阅读（SW 接管 → 断网重载 → 兜底页 → 缓存有界 → 回访零网络） | 7/7 |
| spacing-audit.js     | 版式节奏合规（严格门禁=版式级；容器级仅报告） | 版式级 0 越轨 |
| hero-flight.js       | 起飞前编排 + 共享元素飞行（逐帧读 ::view-transition-group 几何 / 退场错峰 / 取景变形是否落定 / 中途改主意）。「取景变形落定」一项会先切到四卡里「卡片 zoom 与目的地 hero zoom 差得最远」的一张——两者接近时变形量与「没变形」不可区分（详见脚本第 6 节）。另含「起飞端滚出屏则不飞」（I/J）、「窄屏不做取景变形」（K）、「装裱壳不给透明层凭空涂色」正反两向（L/M）、「落地那一刻的入场还看得见」正反两向（N/O，拿「幕布还在不在」当参照系读入场进度） | 35/35 |
| composition-audit.js | **构图（按元素关系测，逐元素属性审计看不出来）**：行内空洞 ≥240px（首页目录 7 行各 315px、详情技能头 626–876px）· nowrap 行被塞满时两个以上子项同时折行（手机页脚三列各 83px、标本签四名挤一行）· CJK 末行孤字（**仅报告不计失败**：正文已改默认断行，见决策记录 0023）· **叠线**（同一条边界画两条水平发丝线，叠成 2px：技能组接缝、内容胶囊底缘与表末行/栅格底边）· **区块边界**（常态只靠留白 + 编号 + 标题层级，头部内不得再有 `.leader` / `.section-mark` 装饰件；只有换册处 `.block.seam` 在区块头自己的上缘画一条 1px solid 齐版心细线，单页 ≤2，h2 ≥25px，见决策记录 0025；扫不到区块头、或整轮一个 `.seam` 都没扫到也判失败）。⚠ 泛化到全站的「空隔双线」会命中引导点线/夹持线/控件自身边框——那些是结构边框、不是装饰性重复，故只认 section-head 一族语法。10 路由 × **5 视口（320/390/1024/1440/1920）**，自持禁 SW 上下文、不滚动（直接把 `.reveal` 标为已显现） | 50 组合：stranded 0 / cramped 0 / stacked 0 / headRule 0（sectionHeads 140，seams 25，单页 0–2：代理人 2 / 音擎 1 / 关于 2 / 其余 0；负向对照：撤掉 seam 细线 → 25 处失败）· orphan 82 仅报告（正文改默认断行后的基线，见决策记录 0023） |
| section-nav.js        | **吸顶横条的出口提示契约**（.sn-list 轨道 + 出口按钮，含 /agents/1541 与 /formulas 两处消费者）：起点标 `.at-start`、终点标 `.at-end`、到底后按钮退出无障碍树、右端两段蒙版在到边时收到 0、按钮命中区 ≥24×24 且不出视口、**按钮底下必须已渐隐到全透明**（尾窗宽度 ≥ 按钮宽度，否则文字压在雪佛龙上）、页面滚动换段后当前项被带进横条视野、宽屏侧栏模式按钮不渲染。⚠ 判据由**几何反推**（`scrollWidth > clientWidth` 就必须被标为可横滑）：否则结构回归（位置类挂回外层 / ref 挂错元素）会让整段断言静默跳过、**旧构建也全绿**——该脚本首版即如此假绿过一次 | 2 路由 0 问题 |

⚠ **表里的"基线"是上次实测的快照，不是门禁，也别当真值读**：`audit-all.mjs` 里给每项写死的下限
  与这列数字并不总一致（例：`hero-flight.js` 的下限是 `r.total >= 33`，本表写 35/35）。
  两者不一致时以**重新跑出来的实际条数**为准；本表只记录"上次跑成什么样"。改动审计脚本后请复跑并更新本表。

⚠ **跑审计前必须 `pnpm run build:ci`**（不是 `pnpm run build`）：后者会清空 dist 且
  **不生成 sitemap / 逐路由 HTML**，`content-sweep` 这类读产物清单的脚本会静默地
  扫 0 页（曾据此误判）。产物清单以 sitemap 为单一来源。
  现已设防：取不到任何 `<loc>` 时 `content-sweep` **显式返回 `failed: true` 与原因**，
  不再「0 页 / 0 异常」地绿着通过（负向验证：移走 `dist/sitemap.xml` → 立刻报错）。

⚠ **审计默认跑在「没改过语言偏好」的干净档**（2026-10，多语言上线后）：playwright-cli 的 profile
  会跨 `open` 保留 localStorage，人工切过展示语言、之后忘了清，后续审计就都在那个语言下跑。
  `content-sweep` 的泄漏判据是 `/undefined|null|NaN|\[object Object\]|\{\{/`（**没有大小写忽略**），
  英文正文里的 **null**ify / **null**ified 会被判成泄漏——实测 `zzz-wiki:lang=en` 下拉出 2 条假阳性
  （`/agents/1191`、`/agents/1551`），清掉偏好后同一份产物 238 页 0 异常。
  跑审计前先清：`localStorage.removeItem('zzz-wiki:lang')`，并确认 `document.documentElement.lang`
  已回到 `zh-CN`。

⚠ **run-code 探针里不要在事件回调中抛异常**：`page.on` / `cdp.on` 的回调一旦抛错会
  直接让 playwright-cli 会话崩溃（"Session closed"，无堆栈）。需要计数请求时优先用
  `performance.getEntriesByType('resource')` 的 `transferSize` / `workerStart` 字段，
  而不是挂事件监听。

⚠ **量尺寸前等字体与渲染稳定**：命中区/行高这类测量依赖字体度量，固定 `waitForTimeout`
  在浏览器繁忙时会读到未就绪状态而误报（`reflow-spacing.js` 在全量审计时曾偶发报
  `smallTargetsAt320: 3`，单独复跑为 0）。改为等 `document.fonts.status === 'loaded'`
  + 两帧 rAF 后再量。**偶发失败要查竞态或改确定性等待，不能靠重跑蒙过去。**

⚠ **测「首次访问」性能必须三件套**（口径不严会读到回访值）：
  ① **新上下文**（`browser.newContext()`）——在共享 page 上测，测量导航本身会注册 SW
     并缓存资源，第二次读数就变成回访；
  ② `serviceWorkers: 'block'`——否则 SW 命中让资源以 `transferSize=0` 秒回；
  ③ `Network.setCacheDisabled(true)`——仅 `clearBrowserCache` 不够，本 profile 的缓存
     仍会让头图 0KB 秒回（实测踩过：读数 1.0s vs 真值 2.26s）。
  回访性能则相反：**保留 SW 缓存**才是要测的条件。

⚠ **结构性改动不要用脚本搬行**：本会话三次用正则/PowerShell 批量改文件，分别把
  `add()` 的多余参数、注释吞掉 `page.goto`、以及 `execFileSync` 的参数数组清空——
  每次都靠复读文件才发现。**改代码用编辑器工具逐处改；批量替换只用于等长、可验证的
  字面量替换，并在替换后立刻复读受影响行。**

⚠ **Service Worker 会遮蔽「失败模拟」**（2026-10 引入离线能力后）：SW 自己发起的 fetch
  不经过 `page.route`，SW 脚本的注册请求也不经过——`route('**/sw.js', abort)` 无效。
  需要在「无 SW」前提下测失败/断网的检查，应另开 `serviceWorker: 'block'` 的上下文
  （做法见 `composition-audit.js` 自持的那个上下文）。

⚠ **测离线必须用 `context.setOffline`**，不能用 CDP 的
  `Network.emulateNetworkConditions({offline:true})`：后者只作用于页面 target，
  **SW 自己发起的 fetch 不在其中**——SW 仍能联网取回真实页面，离线检查会因错误原因通过
  （`offline-check.js` 首版即如此，实测发现后改正）。
  同理，离线审计必须先**注销残留 SW + 清缓存**：浏览器配置跨审计复用，旧注册不重新拉取
  脚本就继续生效（负向验证时删掉 `dist/sw.js` 仍全绿，即因此）。
  另：等 SW 就绪要**轮询状态**（controller 存在 **且** `/offline.html` 已入缓存），
  不要用固定 `waitForTimeout` —— 刚跑完别的审计（浏览器忙）时安装会慢，曾出现
  「兜底页未缓存 → 离线落到浏览器错误页」的偶发失败（复跑三次均过，确认是竞态）。
  **偶发失败要么查出竞态、要么改成确定性等待，不能靠重跑蒙过去。**

新增审计：脚本导出 JSON（{ total, failed, failedItems } 风格），
失败项必须带定位信息（tag/cls/几何），让下一轮修复不用重新考古。

**准入判据（五条，答不全就不加）**——新增一项 ≈ 每次几十秒的执行成本 + 长期的判据维护成本；
先复跑已有脚本，再考虑新增：

> **这五条管新增，不追溯既往**：现有 23 项里多数还没完全达标（判据为空真、固定等待、基线写死等
> 存量问题，已逐项记录在 [`docs/audit/2026-10-e2e-first-principles.md`](../../docs/audit/2026-10-e2e-first-principles.md) §3）。
> 别把下面的话读成"全仓已经这样了"——它是给下一个脚本的门槛。
>
> **`计数 === 0` 型空真判据（仍在的 18 项）**：`ax-tree` `axe-a11y` `axe-states` `color-audit`
> `csp-check` `focus-visible` `forced-colors` `keyboard-journey` `motion-audit` `offline-check`
> `print-mode` `quick-search` `reflow-spacing` `section-nav` `spacing-audit` `transfer-profile`
> `typography-audit` `viewport-overflow`——RULES 只要求"越轨计数 = 0"，扫描范围塌缩成空集
> （路由清单读不到、上下文没起来）同样报绿。带正向锚的 5 项：`composition-audit`（`total > 0`）、
> `content-sweep`（`pagesChecked > 0`，且取不到 sitemap 时显式 `failed: true`）、
> `font-weight-calibration`（`verdict` 要求墨量 > 0）、`hero-flight`（`total >= 33`）、
> `slider-keyboard`（`length > 0`）。补锚不在本轮收敛范围内。

- **C1 唯一可观测性**：它看见的东西，类型检查 / 单测（vitest）/ 构建期校验确实看不见吗？
  更低层能抓的，去补那一层的测试，别加浏览器脚本。
- **C2 真实变更存在**：有具体回归或事故，或删掉它会有一个明确的错误能溜过去吗？"理论上可能"不算。
- **C3 判据可信（正向 + 下限）**：只有 `计数 === 0` 是**空真**判据——什么都没扫到也为真。
  必须同时有正向锚（≥N 个元素/路由被真正检查过，N 取运行时真值而非写死）与下限（关键项为 0 即失败），
  且取不到输入时**显式 `failed: true` 并给出原因**（参照 `content-sweep` 的 sitemap 守卫）。
  用固定 `waitForTimeout` 读几何同样会假绿——存量脚本里仍有这种写法（`viewport-overflow.js`、
  `axe-a11y.js`），属上面说的待清欠账，不是本条的免责声明。
- **C4 断言不变式而非快照**：测"不该变的性质"（数量、几何、命名规则），不测某个具体数值或 DOM 快照。
  下限可以写死（`r.total >= 33` 这类），但**别把它当成"实际条数"来读**：真值要跑出来再说，
  写死值只用来在关键项漏扫时报警。
- **C5 不与既有层重复**：已有 23 项覆盖到的，并入已有脚本或删掉旧项，不要两层各测一遍。
  ⚠ **"待合并"不等于"可以跳过"**：在真的并入/删除之前，被点名的脚本仍是必跑项——
  `pnpm run check:diff` 照旧把它们列出来，是对的，别把"报告说该合并"理解成"以后不用跑"。
  合并脚本要改代码与触发表，属于另一件事，两件事不要互相拖。

**触发表的唯一事实源是 [`scripts/check-diff.mjs`](../../scripts/check-diff.mjs)**（它按实际改动算出该跑哪几项，
由 `tests/check-diff.test.ts` 守着）；审计报告 §4 P4 那张表是当时的快照，会过时。
**新增 / 合并 / 删除审计脚本时，同一提交内同步改这张表与它的测试**——否则表会静默漏配
（`deckFraming.ts` 就差点这么漏过去：它是 `hero-flight` 第 6 项的真守护对象，却不在任何触发面上）。


**负向验证**：新脚本必须能在"守护对象被拿掉"时真的报错（例：移走 `dist/sitemap.xml` →
`content-sweep` 立刻报错）。**跑不出失败的检查等于不存在。**

新增页面/路由时，**同时把路径加进各审计的 `routes` 清单**（axe/ax-tree/排印/色彩/
节奏/构图/reflow/打印/焦点/动效/视口溢出）——否则新页面
等于没有任何门禁覆盖。`content-sweep` 读 sitemap，会自动覆盖。
⚠ **不进 sitemap 的路由**（如 `/settings`：它只从站头导航——桌面主排 / 窄屏「更多」面板——进，刻意为本机偏好页）
不受 `content-sweep` 覆盖，只能靠上面这 11 份清单——加路由时别只看 sitemap。

⚠ **`git checkout -- <目录>` 会连未提交的改动一起回退**：为恢复一个被正则改坏的审计
  脚本而 `git checkout -- scripts/audits/`，把同目录下**尚未提交**的其它审计改动一起退掉了
  （全量审计报期望值不符才发现）。**只恢复出问题的那个文件，
  并先 `git status` 看清哪些改动还没提交。**
