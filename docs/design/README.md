# RuleLoop 前端样式交付

## 首页与专注（2026-11-19）

[设计评审](home-focus/README.md)记录已确认的信息架构、Local Codex 高保真生成、桌面／手机截图及正式实现。[产品方案](../PRD-HOME-FOCUS.md) · [验收记录](../HOME-FOCUS-ACCEPTANCE.md)

## 专注计时与复盘（2026-11-14）

[番茄钟设计评审](pomodoro/README.md)记录滴答清单界面证据、RuleLoop 视觉方向和原型验收路径。[功能需求](../PRD-POMODORO.md)

## Claude 设计评审与产品方向（2026-11-11）

最新方向为**待验证**。产品目标和仍待回答的问题见 [CONTEXT.md](../../CONTEXT.md)，项目记忆、设计取舍和用户反馈见 [Claude 评审归档](CLAUDE-PRODUCT-REVIEW-2026-11-11.md)。

| 资产 | 评审状态 |
| --- | --- |
| AI 支出仪表盘 | **已否决手填方案。** 维护订阅、逐笔记录兑现比直接跟 GPT 说明情况费力。桌面仪表盘与手机「新需求」保留在 [Claude 原稿](https://claude.ai/chat/b574b3cd-f251-4546-a7ee-347e4ccb0a48?artifact=b7a42dd2-14bc-4da5-83b6-9312e629c1dd#page-dcb81aee8d83)。 |
| 开工卡 | **有负担，待调整方向。** 原稿要求每次开工建卡并到点回访。反馈明确了整体负担感，具体来自哪个环节仍待核对。「到点对照」已简化，后续方向待验证。[Claude 原稿](https://claude.ai/chat/b3e8ee64-334c-41a9-9e67-fd1f292f656d?artifact=e0ebc8f9-5efe-4b79-a6f5-d21b8a0ae9ad) |
| 配色评审 | **候选待定。** 保留石白／靛夜作为现状对照。荧绿方案和数字背后的荧光底块已从评审稿移除，其余五案仍可对照。[本地评审页](palette-2026-11/index.html) |

## 当前增量 · 继续上次（2026-11-10）

[原型与评审说明](continue-last/README.md)记录首页新增入口、顶部热力图和两项习惯的管理与打卡流程。此增量以当前账号版首页的业务顺序和导航为底。[功能需求](../PRD-CONTINUE-LAST.md)

## 历史视觉基线

> 版本：v0.2 · 2026-07-21  
> 方向：Decision Trace（决策轨迹）

以下记录 7 月的视觉探索、页面规范和浏览器渲染。当前应用主题为石白／靛夜，配色定义见 [palette.css](../../design-system/skills/ruleloop-ui-palette/assets/palette.css)。

## 设计结论

- 核心用户是产品所有者本人，移动端优先、桌面端补充上下文。
- 普通事件只存档；重复发生或高影响事件进入复盘和规则流程。
- 每页只强调一个下一步行动，不用功能卡片大厅或复杂 Dashboard。
- 标志性元素是 Loop Spine：事件圆形 → 决策菱形 → 规则方形 → 验证勾形。
- 冷纸色背景、深墨文字、行动钴蓝、证据青绿和信号琥珀共同表达冷静、诚实和可行动。

## 视觉探索

ImageGen 概念图：

- `concepts/home-mobile.png`：移动端首页与当前闭环
- `concepts/review-mobile.png`：移动端复盘工作台
- `concepts/rule-detail-desktop.png`：桌面端规则详情与证据栏

概念图用于确定视觉语言；最终 HTML 原型校正了其中的渐变按钮、导航差异、日期和统计口径。

## 高保真浏览器渲染

### 移动端 · 390px

1. `renders/01-home-mobile.png`
2. `renders/02-record-mobile.png`
3. `renders/03-event-detail-mobile.png`
4. `renders/04-reviews-mobile.png`
5. `renders/05-review-workbench-mobile.png`
6. `renders/06-rules-mobile.png`
7. `renders/07-rule-detail-mobile.png`
8. `renders/08-archive-mobile.png`

### 桌面端 · 1440px

1. `renders/09-home-desktop.png`
2. `renders/10-review-workbench-desktop.png`
3. `renders/11-rule-detail-desktop.png`

## 可交互原型

入口：`prototype/index.html`

本地预览：

```bash
python3 -m http.server 4173
```

打开 `http://127.0.0.1:4173/docs/design/prototype/index.html` 可浏览全部 11 个视图。单页使用 `?screen=` 参数，例如：

```text
?screen=home
?screen=review
?screen=desktop-rule
```

选择项和规则状态筛选可交互；原型不写入业务数据，不替代 M1 的正式 Next.js 实现。

## 消费价值换算高保真设计

入口：`consumption-converter/index.html`

交付内容：

- 输入、换算结果、冷静期、最终结果、历史详情 5 张移动端详情图；
- 1 张桌面端换算与冷静期详情图；
- 平铺清单、Value Spine、预算台账 3 种结果层级比较；
- `consumption-converter/DESIGN-NOTES.md` 设计说明与开发前验收项；
- `consumption-converter/renders/` 浏览器渲染图。

推荐方向为 **Value Spine**：沿用现有 Loop Spine，将计划金额、机会成本、冷静期、最终结果和验证证据连接成同一条产品轨迹。

单页预览参数：

```text
?view=input
?view=result
?view=cooldown
?view=resolve
?view=detail
?view=desktop
```

## 设计与验收依据

- 全局视觉令牌：`../../design-system/MASTER.md`
- 8 个页面规范：`../../design-system/pages/`
- 需求基线：`../FEATURE.md`
- 视觉一致性审查：`FIDELITY_REVIEW.md`
