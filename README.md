# RuleLoop 人生管理系统

RuleLoop 帮助个人把长期目标落实到每天的行动。首页查看期限、打卡习惯，从待办直接开始专注，再把复盘保存为可回看的样本。任务、事件、规则、消费决策和寿命记录共用同一个账户。

[产品需求](docs/PRD-HOME-FOCUS.md) · [HTTP 接口](docs/API.md) · [架构](docs/ARCHITECTURE.md) · [部署与维护](deploy/RUNBOOK.md)

技术栈：Next.js 16.2.10、React 19.2.4、TypeScript、Tailwind CSS 4、PostgreSQL 17、Drizzle、Better Auth。使用 npm 和 `src/` 目录，直接依赖与 lockfile 均固定版本。

## 线上访问

打开 [RuleLoop 人生管理系统](https://ruleloop.xiaobulab.cn)，自行注册后使用。该实例使用独立生产数据库，未导入本地或其他线上实例的账户与业务数据，也没有初始化本地演示账户。

已配置 HTTPS、证书自动续期、容器自动重启和每日数据库备份。操作说明见 [部署运维手册](deploy/RUNBOOK.md)。`website/` 独立官网不在这台服务器的部署范围内。

## 首页与导航

2026-11-20 已上线五个入口：**首页、任务、专注、更多、人生热力图**。已先通过 OpenDesign 的 Local Codex 模式生成高保真原型，完成桌面和手机评审，再接入真实账户数据。[产品方案](docs/PRD-HOME-FOCUS.md) · [设计评审](docs/design/home-focus/README.md)

首页主区展示 DDL 与临期倒计时，右侧可直接打卡并查看 13 周热力图。任务期限与任务树共用数据，独立重要日期支持仅日期或精确时刻。寿命记录在首页底部默认折叠，完整内容位于 `/lifespan`。「更多」收纳常用的回顾、日常节律与设置，旧地址仍可直接访问。生产版本为 `20261120-b34328b`。[上线验收记录](deploy/RUNBOOK.md#2026-11-20-生产发布)

## 继续上次 · 习惯打卡

首页直接显示最多两项正在养成的习惯。通用与阅读习惯可直接记录，项目习惯填写一句实际产出；从「继续上次」进入 `/habits` 查看完整工作区。两处共用同一份账户记录、习惯管理与热力图。可添加、改名、删除和暂存习惯，满两项时新习惯进入暂存区。已存在的本地环境需要先运行下方的迁移命令。[功能需求](docs/PRD-CONTINUE-LAST.md) · [原型与评审说明](docs/design/continue-last/README.md) · [路线图](docs/ROADMAP.md)

## 决策拦截台 · Hermes 支出审核

从 `/spending-review` 填写支出计划。符合规则的记录会进入后台审核。需要冷静期时，结束后由用户重新确认需求再启动 Hermes。审核失败可在原记录重试，成功后由用户保存最终决定。新代码依赖 `0005_spending_review_hermes` 迁移和独立审核 worker。VPS 部署使用已有 Ollama `qwen3.5:2b-vps`，模型推理无按次 API 费用。[功能需求](docs/PRD-SPENDING-REVIEW.md) · [部署与运行配置](deploy/RUNBOOK.md#spending-review-worker-and-hermes)

## 番茄钟迭代

「专注」打开 `/pomodoro`，顶部 `+` 可新建正计时或倒计时。正计时可标记注意力边界，保存复盘后用于下一轮训练；倒计时支持本轮临时加减一分钟。首页 DDL、习惯与晨间入口可带入来源，底栏随时返回同一场计时。暂停、跨页与刷新保留服务端有效时间。

计时页提供 10 种雨声、海浪和白噪音，均为本地合成素材，默认静音。结束后可写 1–3 分钟轻复盘，也可稍后补填。样本支持 JSON 导出与有效期 30 天、可撤销的只读凭据。已有环境需应用 `0006_home_focus`、`0007_focus_target_guard` 迁移。[功能需求](docs/PRD-POMODORO.md) · [设计评审](docs/design/home-focus/README.md) · [Hermes 读取说明](docs/HERMES-FOCUS-SAMPLES.md)

## 界面外观

账号版使用炽橙配色，默认跟随系统明暗。在「设置 → 外观」可固定为浅色或深色，选择保存在当前浏览器，刷新后首屏直接使用所选外观。橙色信号色只用于倒计时、截止时间和金额读数，状态用带底色的色块加文字表示。[配色定义](design-system/skills/ruleloop-ui-palette/assets/palette.css) · [评审稿](docs/design/palette-2026-11/index.html)

## 本地启动

需要 Node.js 22.13+、npm，以及已加入 PATH 的 PostgreSQL 17 工具（`initdb`、`pg_ctl`、`psql`、`createdb`）。macOS Homebrew 用户可将 `$(brew --prefix postgresql@17)/bin` 加入 PATH。

```sh
npm ci
npm run env:local
npm run db:local
npm run db:migrate
npm run db:seed
npm run dev
```

打开 http://localhost:3100。可自行注册，也可使用本地演示账号：`demo@ruleloop.test` / `RuleLoop-local-demo-2026!`。演示数据脚本仅允许本机 `ruleloop_dev` 或 `ruleloop_test`，可重复执行，不会覆盖已有环境文件或重复插入演示数据。

- `env:local`：按 `.env.example` 生成开发、测试环境文件和独立随机认证密钥，已存在的文件原样保留。
- `db:local`：初始化 `.local/postgres`，监听 `127.0.0.1:55432`，建立开发／测试库。此本机集群使用 trust 认证，仅用于本地开发。
- `db:migrate`：执行版本化迁移并授予运行账号必要权限。应用连接角色 `ruleloop_app` 无 superuser 或 BYPASSRLS 权限；迁移使用独立角色。
- 生产模式验证：`npm run build`，然后 `npm start`（3100 端口）。
- 停止数据库：`pg_ctl -D .local/postgres stop`。数据文件仍保留，下次 `db:local` 会重新启动。

## 测试与复现

```sh
npm run db:migrate:test
npm run typecheck
npm run lint
npm test
npm run db:seed:test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm test` 只允许使用独立 `_test` 数据库，会清空该库的测试账户和业务数据；迁移测试会创建并删除一个临时测试数据库。运行浏览器测试前重新执行 `db:seed:test`。Playwright 自动启动 3102 端口的生产服务并在结束后关闭，勿同时占用该端口。

如果本机已有 Chromium，可通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定可执行文件，省略下载。测试结果在 `test-results/` 和 `playwright-report/`。首次测试需建立 `.env.test`，执行 `env:local` 即可。

## 环境配置

`.env.example` 提供全部变量。新环境需配置 PostgreSQL 17+、运行角色、迁移角色、强随机 `BETTER_AUTH_SECRET` 与 `BETTER_AUTH_URL=https://你的域名`；认证 Cookie 会按 HTTPS 启用 secure。本次服务器部署已独立生成生产密钥，应用运行进程不持有数据库迁移凭据。

支出审核 worker 单独读取 `REVIEW_WORKER_DATABASE_URL`、`HERMES_REVIEW_URL`、`HERMES_REVIEW_TOKEN`。接入专用 Hermes 后可用 `node --env-file=.env.local scripts/spending-review-worker.mjs` 运行本地 worker。未启动 worker 时任务保留在等待队列。

AI 翻译保留 Vercel AI Gateway 接口，配置 `AI_GATEWAY_API_KEY` 后可用，模型由 `AI_GATEWAY_MODEL` 指定。缺配置和服务异常会保留原文并提示原因。**真实 Gateway 调用未验证**；自动测试使用受控响应。界面中英切换使用本地词典，独立于模型服务。字体全部本地托管；Analytics 默认关闭，可用 `ENABLE_ANALYTICS=true` 显式启用。

`NEXT_PUBLIC_APP_TIME_ZONE` 默认为 `Asia/Bangkok`，浏览器与服务端共用此日期边界；修改后重新构建。

## 路由与资料

- 首页、任务、专注、更多、人生热力图：`/`、`/tasks`、`/pomodoro`、`/more`
- 专注计时与只读样本：`/pomodoro/timer?session=<id>`、`/api/pomodoro/samples`
- 事件与复盘：`/event-library`、`/event-library/new`、`/reviews/new`
- 关键确认、规则、档案：`/critical-confirmations/new`、`/rules`、`/archive`
- 消费：`/convert`、`/spending-review`
- 任务、边界、需求、弱点：`/tasks`、`/boundaries`、`/demands`、`/weakness`
- 关系与资源：`/relationships`、`/resources`、`/resources/people`
- 状态、娱乐、作息、寿命：`/mind-regulation`、`/entertainment`、`/morning-routine`、`/night-ritual`、`/lifespan`
- 翻译与设置：`/translate`、`/settings`

旧 `/record` 转到新记录页，`/review` 转到新复盘页，`/review/[id]` 引导至事件库。Mock ID 不会作为真实记录继续使用。

[架构与迁移对比](docs/ARCHITECTURE.md) · [验收报告](docs/upgrade/REPORT.md) · [页面清单](docs/upgrade/PAGES.md)。此前验证卡、官网规划和原型文档保留作历史参考；本轮范围以已确认的 64 页面升级为准。`website/` 是独立官网工程，不属于本次账号应用的构建与测试目标。

完整原项目备份位于 `.upgrade/original-project.tar.gz`，原始 v0 资产未修改。恢复步骤见验收报告。

人生热力图位于桌面侧栏底部，手机底栏最右侧可进入同一个独立页面 `/life-weeks`。首页保留期限、习惯与折叠的寿命记录。「更多」隐藏低频工具入口，历史数据和旧链接继续可用。
