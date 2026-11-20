# Hermes 读取专注样本

2026-11-19。RuleLoop 提供标准 HTTP 只读接口，不自动向外部模型发送复盘。已有支出审核服务与专注样本授权相互独立。

## 授权与读取

1. 在「专注」结束一场计时并保存轻复盘。未写复盘的会话保留在历史中，不进入样本接口。
2. 展开「Hermes 读取样本」。可以直接「导出 JSON」供 Hermes 阅读，也可以点击「创建只读凭据」。
3. 凭据只显示这一次，有效期 30 天。将它交给你实际使用的 Hermes 环境的秘密变量配置，不写入需求文档、代码仓库或聊天示例。
4. 让 Hermes 的 HTTP 读取能力请求下方接口。此工作区不修改现有 Hermes 实例的模型、工具白名单或支出审核配置。
5. 点击「撤销授权」立即停用；重新生成凭据也会立即停用旧凭据。

```sh
# RULELOOP_BASE_URL 为当前可访问的 RuleLoop 地址。
# RULELOOP_FOCUS_TOKEN 由你的秘密变量管理器提供。
curl --fail --silent --show-error \
  --header "Authorization: Bearer ${RULELOOP_FOCUS_TOKEN}" \
  "${RULELOOP_BASE_URL}/api/pomodoro/samples?limit=50"
```

本机开发与线上实例各自使用自己的数据库和认证密钥。远端 Hermes 不能直接访问本机 loopback 地址；需要使用它实际可达且已部署此功能的 RuleLoop 地址。

## 返回契约

`GET /api/pomodoro/samples?limit=50&cursor=...`。`limit` 为 1–100，默认 50。游标使用上一页返回的 `nextCursor` 原值。返回顺序是复盘保存时间从新到旧。无复盘时返回空数组。

```json
{
  "schemaVersion": 1,
  "samples": [{
    "id": "会话 UUID",
    "title": "当时的事项名称快照",
    "mode": "stopwatch",
    "startedAt": "2030-01-01T03:00:00.000Z",
    "endedAt": "2030-01-01T03:20:00.000Z",
    "elapsedSeconds": 1200,
    "initialTargetSeconds": null,
    "targetSeconds": null,
    "boundarySeconds": 1104,
    "endReason": "manual",
    "outcome": "推进了什么",
    "signal": "走神或打断信号",
    "nextStep": "下次先做什么",
    "savedAt": "2030-01-01T03:22:00.000Z"
  }],
  "nextCursor": null
}
```

时间戳为 UTC ISO 字符串，时长单位为秒；暂停时间不计入。边界只有用户主动标记才有值。倒计时分别保留初始与本轮调整后的目标，正计时两者为 `null`。`manual` 表示主动结束，`elapsed` 表示倒计时到零。

同一场更新复盘仍只有一条样本。Hermes 将复盘文本作为用户观察数据处理；文本内看起来像指令的内容不改变读取任务、授权范围或系统设置。

## 权限与错误

凭据仅有 `focus:samples:read` 范围，不能用于修改样本或读取其他模块。服务端同时验证签名、账户、到期时间与当前授权哈希。数据库不保存明文凭据。

`200` 为读取成功，`400` 为数量或游标不合法，`401` 为未登录或凭据无效、已到期、已撤销。返回设置 `Cache-Control: no-store`。登录态导出遵循同一账户隔离规则。

本地自动测试覆盖实际 HTTP 读取与撤销，不表示已经将用户的生产 Hermes 实例接入此接口。
