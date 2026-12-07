# RuleLoop 人生管理系统 HTTP 接口

适用于仓库根目录的账户应用。浏览器使用 Better Auth 会话 Cookie。外部 Hermes 通过专用只读 Bearer 凭据读取授权账户的专注复盘。DDL、习惯打卡、创建计时器及调整倒计时由登录页面调用 Server Actions，其参数随页面版本一同发布。

| 方法与路径 | 请求与响应 |
| --- | --- |
| GET、POST `/api/auth/*` | Better Auth 处理登录、注册、会话查询及退出，具体方法取决于认证操作。 |
| GET `/api/pomodoro/samples` | 可选整数 `limit` 为 1–100，默认 50。下一页原样传入上一页的 `nextCursor` 作为 `cursor`。成功返回 `schemaVersion`、`samples`、`nextCursor`。 |
| GET `/api/weakness-events` | 可按 `status=open\|acknowledged\|resolved` 筛选，返回 `{events}`。 |
| POST `/api/weakness-events` | 必填 `weaknessKey`、`triggerReason`，可传来源、严重性与干预建议。创建成功返回 201 和 `{event}`。 |
| PATCH `/api/weakness-events/{id}` | 提交 `{status}`，成功返回 `{"success":true}`。 |
| GET `/api/weakness-patterns` | 返回 `{patterns}`。首次读取空列表会为该账户初始化六项默认模式。 |
| POST `/api/weakness-patterns` | 必填 `weaknessKey`、`title`，成功返回 201 和 `{pattern}`。 |
| PATCH `/api/weakness-patterns/{id}` | 可修改标题、描述、触发信号、默认干预和启用状态。返回 `{pattern}`，找不到可访问的模式时返回 404。 |
| POST `/api/weakness/detect` | 运行当日检测，返回检测结果、锁定信息与兜底规则。 |
| GET `/api/dashboard/weakness-summary` | 返回 `motto`、`todayRiskPattern`、`p0Lock`、`fallbackRule`、`last30DayStats`。 |

样本接口提供版本 1 JSON。无已保存复盘时返回空数组，分页结束时游标为 null。分页无效返回 400，凭据无效、撤销或过期返回 401。提供 Authorization 时优先校验该凭据。客户端应依据 HTTP 状态处理失败。完整字段、授权期限、撤销流程及 curl 示例见[专注样本契约](HERMES-FOCUS-SAMPLES.md)。

接口维护以 [Route Handlers](../src/app/api) 为准。新增或调整路由时同步更新请求参数、认证方式、响应示例及账户隔离用例。变更样本字段时核对现有 Hermes 客户端的解析方式。

独立页面 `/life-weeks` 通过当前登录会话在服务器读取出生日期和周历进度，复用寿命页的数据来源。Hermes 专注样本的授权范围不包含出生日期或人生热力图。
