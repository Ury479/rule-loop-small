# 颜色映射与切换接入

[palette.css](../assets/palette.css) 内含完整色值，取自 2026-11 配色评审选定的 A 炽橙方案。应用内的映射在 `src/app/globals.css`。

| 用途 | 配色变量 | 应用内变量或工具类 |
| --- | --- | --- |
| 页面底色 | `--rl-ui-page` | `--background` |
| 信息面板和浮层 | `--rl-ui-surface` | `--card`、`--popover` |
| 次级底色和悬停背景 | `--rl-ui-subtle` | `--secondary`、`--muted`、`--accent` |
| 正文和标题 | `--rl-ui-text` | `--foreground` |
| 次要文字 | `--rl-ui-text-muted` | `--muted-foreground` |
| 装饰分隔线 | `--rl-ui-divider` | `--border` |
| 输入和控件边界 | `--rl-ui-control-border` | `--input` |
| 主按钮底色、悬停和文字 | `--rl-ui-action`、`--rl-ui-action-hover`、`--rl-ui-on-action` | `--primary`、主按钮悬停、`--primary-foreground` |
| 选中短线和步骤标记 | `--rl-ui-accent`（中性墨色） | `bg-brand-accent`、`border-brand-accent` |
| 焦点轮廓 | `--rl-ui-focus` | `--ring` |
| 信号色大号读数 | `--rl-ui-signal-display` | `text-signal` |
| 信号色小字 | `--rl-ui-signal-ink` | `text-signal-ink` |
| 信号色图形和标志 | `--rl-ui-signal`、`--rl-ui-signal-soft`、`--rl-ui-on-signal` | `bg-signal-fill`、`text-signal-fill`、`bg-signal-soft`、`text-on-signal` |
| 状态文字 | `--rl-ui-info-text`、`--rl-ui-warning-text`、`--rl-ui-success-text`、`--rl-ui-danger-text`、`--rl-ui-spirit-text` | `text-info`、`text-warning`、`text-success`、`text-destructive`、`text-spirit` |
| 状态色块底色 | `--rl-ui-info-fill`、`--rl-ui-warning-fill`、`--rl-ui-success-fill`、`--rl-ui-danger-fill`、`--rl-ui-spirit-fill` | `bg-info-fill`、`bg-warning-fill`、`bg-success-fill`、`bg-destructive-fill`、`bg-spirit-fill` |
| 禁用控件 | `--rl-ui-disabled-surface`、`--rl-ui-disabled-text` | 禁用底色和文字 |
| 弹窗遮罩与卡片阴影 | `--rl-ui-backdrop`、`--rl-ui-shadow` | `bg-backdrop`、`shadow-card` |
| 原生控件明暗模式 | `--rl-ui-color-scheme` | `color-scheme` |

## 信号色

- 倒计时、剩余整周、冷静期计时等大号读数用 `text-signal`。浅色下它对面板的对比度约 4:1，只用于 24px 以上或加粗的大字。
- 截止时间、换算结果等小字用 `text-signal-ink`，对页面底和面板都在 4.5:1 以上。
- 已完成或已结束的事项去掉信号色，例如完成的任务期限和结束后的计时。
- 标志和热力图的当前格用 `text-signal-fill` 或 `bg-signal-fill`。主按钮、导航选中态和表单选中短线保持中性。
- 只改字色。不在数字后垫高亮底色。

## 状态色块

底色和文字色成对使用，例如 `bg-warning-fill text-warning`。`src/components/hud.tsx` 的 `StatusPill` 和 `IconTile` 通过语气名取色：`blue` 待确认或进行中、`amber` 风险或冷静期、`green` 完成或已验证、`red` 高影响或错误、`purple` 关联规则、`muted` 中性存档、`gold` 中性强调。`src/components/badges.tsx` 的风险和确认状态徽标使用同一组色块。状态始终带文字，需要更强提示时再加图标。

整块实底的危险按钮继续使用 `bg-destructive text-destructive-foreground`。

## 主题作用域

应用在 `<html>` 上设置 `data-ruleloop-palette`，值为 `system`、`light` 或 `dark`，空属性等同 `system`。`system` 在系统深色下通过 `prefers-color-scheme` 取深色值，深色块在 `palette.css` 中写了两份，修改时保持一致。Tailwind 的 `dark:` 变体在显式深色和系统深色下都生效。

局部覆盖时，把属性设置在目标容器，并检查挂载到容器外的弹窗是否读取到对应颜色。

## 默认与切换

`src/lib/ruleloop-palette.ts` 解析 `ruleloop-palette` cookie。缺失或无效时跟随系统；旧版保存的 `stone` 和 `indigo` 分别按浅色和深色处理。服务端据此输出 `<html>` 属性、`color-scheme` 和两条带 `media` 的 `theme-color`，首屏直接使用所选外观。

「设置 → 外观」提供跟随系统、浅色、深色三个带 `aria-pressed` 的按钮。切换只更新主题作用域、`theme-color` 与外观偏好。检查选中态、键盘焦点、浅深两套的弹窗与表单，以及刷新后的外观和业务状态。

`palette.css` 末尾保留 `stone`、`indigo`、`desk`、`control`、`focus`、`ledger` 这些历史值，只供仍显式写这些值的设计原型读取，不含信号色和状态色块变量。
