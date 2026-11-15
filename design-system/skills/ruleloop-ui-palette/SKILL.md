---
name: ruleloop-ui-palette
description: Apply RuleLoop's 炽橙 palette (light and dark, following the system by default) to an existing RuleLoop UI. Use when asked to recolor a RuleLoop page or component, add the signal colour to a countdown, deadline or amount, or turn a status into a filled colour block.
---

# RuleLoop UI 配色覆盖

使用 [palette.css](assets/palette.css) 中的色值。默认跟随系统明暗，外观切换的顺序为跟随系统 → 浅色 → 深色。

| 外观 | 选择值 | 页面底色 | 主按钮底色 | 信号色 |
| --- | --- | --- | --- | --- |
| 跟随系统（默认） | `system` | 随系统取浅色或深色 | 同左 | 同左 |
| 浅色 | `light` | `#F3F4F6` | `#0D1014` | `#E04A00` |
| 深色 | `dark` | `#0A0B0E` | `#F1F2F4` | `#FF7A2B` |

三条用色规则来自 2026-11 的配色评审，[评审稿](../../../docs/design/palette-2026-11/index.html)保留了对比和依据。

- **信号色只给在流失的数字。** 倒计时、截止时间和金额读数使用橙色，只改字色，不在数字后垫色块。主按钮、导航和选中标记保持中性墨色。
- **状态用色块。** 待确认蓝、风险黄、完成绿、高影响红各有成对的底色和文字色，同时配文字或图标。
- **灰阶分三级。** 页面底、面板、次级底依次拉开，卡片靠底色差和细边界区分。

1. 确定用户指定的页面或组件，查看实际界面、已有主题入口和仓库设计流程。纯换色沿用目标的布局、文案、业务交互和数据。
2. 按 [颜色映射与切换接入](references/apply.md) 接入语义变量和工具类。
3. 复用现有外观设置。需要新入口时，提供可用键盘操作的「跟随系统 / 浅色 / 深色」选择器并记住选择。首次打开、清除选择或保存值无效时跟随系统。
4. 在目标页面检查浅色和深色的首屏、一个窄屏和有代表性的弹窗或表单。验证切换和刷新后的外观、焦点及业务状态，核对正文、主按钮、信号数字、状态色块和控件边界的对比度。

其他会话可输入 `使用 $ruleloop-ui-palette 覆盖 RuleLoop 的 [目标页面]，默认跟随系统，可固定浅色或深色。`
