# 首页、DDL 与专注实现验收

2026-11-19。本地代码交付；未发布到线上实例。需求见 [PRD](PRD-HOME-FOCUS.md)，设计与截图见 [设计评审](design/home-focus/README.md)。

## 设计路径

先确认信息架构与产品方案，再使用 OpenDesign 的 Local Codex 模式生成可点击高保真。用户在 OpenDesign Cloud 余额不足后明确切换了模式。实际生成日志记录 GPT-6-Astra，Codex CLI 当前通过 ChatGPT 登录；本轮未使用用户 API Key 或切回 OpenDesign Cloud。

原型完成 1440×900 与 390×844 浏览器评审后进入正式开发。原型源文件完整归档，语法与深色主题修复已同步到设计工作台。正式界面复用现有主题、本地字体和固定版本依赖。

## 交付范围

| 功能 | 结果 |
| --- | --- |
| 四入口导航 | 桌面与手机统一首页、任务、专注、更多，保留旧地址和更多内的排序偏好。 |
| 首页 | 桌面 DDL 主区与右侧两项习惯，手机按 DDL、习惯、后续事项排列；13 周热力图和寿命折叠。 |
| DDL | 任务期限和独立重要日期；新建、关联、改期、完成、恢复、归档；日期和精确时刻的不同语义。 |
| 紧迫感 | 七天内橙色、二十四小时内时分秒、逾期红色；仅日期当天显示今天，次日到期。 |
| 番茄钟 | 正计时标记注意力边界；倒计时默认 25 分钟、1–180 分钟、本轮加减；服务端有效时间与全局底栏。 |
| 环境声 | 10 种雨声、海浪和白噪音；本地合成，分类选择、播放、静音及音量；默认静音。 |
| 复盘与样本 | 一至三分钟可选轻复盘，跳过和补填；每场一份可更新样本，已保存边界可带入下一轮训练。 |
| Hermes | 登录态 JSON 导出，30 天只读凭据、重新生成与立即撤销，范围限于当前账户的专注样本。 |
| 寿命保留 | 独立完整页；未设生日也可打分，移除生日保留历史分数和打卡；出生日期和夜间链接分别保存。 |

计时结束不会自动完成任务或补记习惯。用户仍明确确认这些行为。

## 数据与验证

`0006_home_focus`、`0007_focus_target_guard` 已先在独立 `_test` 数据库迁移并回归，再应用到本机开发库。四张新表均启用 FORCE RLS；会话、预设、来源和复盘具有同账户约束。来源删除保留会话名称快照与历史。

| 检查 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过。 |
| `pnpm lint` | 通过，零警告。 |
| `pnpm build` | 通过，正式构建可运行。 |
| `pnpm test` | 6 个文件、212 项通过，包含 154 项数据库检查和 8 项首页／专注领域测试。 |
| 浏览器 | 分轮合计 40 项独立场景通过：35 项主流程和页面检查，最后 5 项质量分与夜间页面检查。 |
| 原型与素材 | 原型 JavaScript 语法通过；12 个自托管 MP3 与原始合成素材哈希一致，且互不相同。 |

主流程检查包含四导航、仅日期与具体时刻、新建带期限任务的原子保存与深链、习惯直接记录、暂停后刷新、跨页底栏、多标签恢复、临时加减、真实音频播放、标记边界、跳过后补填、关闭页面后的倒计时归零、只读 HTTP 访问及撤销。数据库检查额外覆盖跨午夜、父子任务完成、重试和并发、来源删除与账户隔离。

页面检查使用 Chrome 的 390、768、1440px 视口，覆盖首页、任务、习惯、更多、专注、计时入口、寿命、设置与夜间页，检查横向溢出、主题和浏览器错误。旧消费换算、寿命、打卡、作息与设置流程均保留回归。语言验证覆盖中文和英文，包括用户原文不被翻译。

回归中修复的可见问题包括空表单传入无效任务引用、右侧习惯卡挤成多列、刻度拦截按钮、手机溢出、只读凭据名称混入帮助文字，以及未设生日时的质量分入口和夜间页展示。旧导航断言已更新为从更多进入工作台。浏览器自动请求缺失 favicon 的错误已通过引用现有本地图标消除。

## 复现

按 README 准备独立测试环境后，先迁移和单元测试，再准备浏览器种子与构建。生产构建和浏览器回归依次运行。

```sh
pnpm db:migrate:test
pnpm test
pnpm db:seed:test
pnpm typecheck
pnpm lint
pnpm build
pnpm test:e2e tests/e2e/home-focus.spec.ts
```

完整相关回归：

```sh
pnpm test:e2e tests/e2e/home-focus.spec.ts tests/e2e/appearance.spec.ts tests/e2e/workflows.spec.ts tests/e2e/pages.spec.ts --grep 'deadline precision|home deadlines|mobile dark focus|chosen appearance|manages two active habits|lifespan setup and score|localizes the lifespan homepage|records daily quality|dashboard and lifespan home resume|localizes the spending comparison|task settings keep Bangkok|settings exposes all modules|morning and night timestamps|authenticated pages /(?:more|pomodoro(?:/timer)?|lifespan|habits|tasks|settings|night-ritual)?$'
```

如未安装 Playwright 浏览器，可通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指向本机 Chrome。测试专用端口为 3102。截图归档于 `docs/design/home-focus/screenshots/`，原始测试报告由 Playwright 写入忽略的测试目录。

## 实际边界

本轮没有部署到线上，也没有替用户创建生产只读凭据或修改生产 Hermes 实例。已验证的是接口、授权与实际 HTTP 读取，接入步骤见 [Hermes 样本说明](HERMES-FOCUS-SAMPLES.md)。

移动检查使用桌面 Chrome 的手机尺寸视口，不代表实机 Safari 验收。环境音是现有的 24 秒本地合成素材；播放和选择已验证，音色与循环接缝仍需用户用耳机试听。
