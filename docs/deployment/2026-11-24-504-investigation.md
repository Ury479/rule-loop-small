# RuleLoop 504 排查记录

检查日期：2026-11-24（Asia/Bangkok）。当前状态：已恢复线上页面；下方保留按阶段取得的证据。

## 已确认故障点与修复结果

用户随后提供服务商实例截图及当前登录凭据，确认实例 `673 / ser334497592473`、IP `103.108.67.49`、Ubuntu 24.04、4 核 4 GB。基于新增证据通过审批后成功认证，远端主机名确为 `ser334497592473`。原部署密钥未被接受；未改写原 known_hosts 文件。

实际运行仍为 `/opt/ruleloop/releases/20261120-b34328b`。web 与 db 容器均 healthy，内存约 1.5/3.8 GiB，磁盘约 24/29 GiB。实际 web 数据库 hostname 为 `db`，不是 Supabase。

**直接故障点是宿主 Docker 网桥缺失 IPv4 地址及对应直连路由。**

- Docker 声明 `ruleloop-app_default` 网关为 `172.18.0.1/16`，web 容器 IP 为 `172.18.0.4`，docker-proxy 将 `127.0.0.1:3100` 转发到 `172.18.0.4:3000`。
- 宿主 `br-9c9d17cd4861` 当时为 UP 但没有 IPv4；路由表也没有 `172.18.0.0/16`。容器内部请求 `/sign-in` 和 `/icon.svg` 均 200，宿主回环请求则 10 秒无响应。
- Nginx error log 明确记录从 `http://127.0.0.1:3100/` 和 favicon 上游读取响应头超时。
- 在 `/root/ruleloop-network-20261124/` 保存地址/路由快照后，恢复已由 Docker 定义的地址：`ip address add 172.18.0.1/16 dev br-9c9d17cd4861`。对应直连路由随之恢复。没有重启应用、数据库或主机。
- 修复后宿主登录页 200、首字节约 42 ms；用户电脑公网登录页 200、约 1.10 秒。匿名首页正确 307 到登录页。
- Chrome 原登录会话刷新后首页、已有 DDL 和习惯恢复；专注页正常显示原历史；人生热力图实际 DOM 子格数量 4,160。浏览器捕获的两条错误仍仅来自 Zotero 扩展，无捕获到的 RuleLoop 应用错误。
- 截图：`2026-11-24-online/home-restored.jpg`、`2026-11-24-online/life-weeks.jpg`。本机演示也已单独完成交互与重启验收，见 `2026-11-24-demo/README.md`。

这次运行时证据排除了 Supabase 冻结通知是当前应用数据库故障原因。后续已从 cloud-init 日志和脚本确认地址被清空及 SSH 密钥重新生成的触发链，详见文末；没有证据表明这是应用代码故障或攻击。

## 修复前的检查记录

- Chrome 当前 `https://ruleloop.xiaobulab.cn/` 显示 `504 Gateway Time-out`，响应页面标记 `nginx/1.24.0 (Ubuntu)`。请求未取得正常应用页面。
- 域名 DNS 查询仍返回 `103.108.67.49`。
- 首页 HTTP 探针在 30 秒内未收到响应字节。此探针自身超时不能代替 Nginx 日志，也不能判定具体后端故障。
- `/sign-in` 探针连接到 `103.108.67.49`，TCP 连接约 0.32 秒、TLS 握手约 1.73 秒完成，但 55 秒内没有首字节。这次请求已通过域名 TLS 校验，故障不在该请求的 DNS/TCP/TLS 建连阶段。
- 当前 IP 的 SSH ED25519 指纹为 `SHA256:p4g2VKr0WgviqwG9CUBhYN8GB8EayJXPC8J/Hta7/zE`。
- 既有 Atlas Gallery Tunnel 与 Hermes VPS Tunnel 的 known_hosts 均保存 `SHA256:G5AAxXMGOVcJnZj22APhDG7fXC/fUtfIGhLm4WOiW8Y`。图库隧道日志也报告 `REMOTE HOST IDENTIFICATION HAS CHANGED`，因此差异并非只存在于本次临时 SSH 配置。
- 直接访问 HTTPS IP 地址时，证书主机名检查失败。尚未读取证书详情，不据此推断证书过期或服务重装。
- 浏览器捕获的两条脚本错误来源是 Zotero 扩展，不能作为 RuleLoop 应用崩溃证据。

## 结论边界

目前定位到 Nginx 等待上游超时。尚未读取当前 Nginx、应用、数据库日志，不能确定是应用无响应、数据库阻塞、资源耗尽还是上游配置问题。SSH 指纹变化的原因也未确定，不能据此声称服务器被重装或入侵。

现有发布运维记录指向 `/opt/ruleloop/current`、Compose 项目 `ruleloop-app` 及回环端口 `3100`。这些是待核对基线，不是本次已验证的生产状态。本次未部署本地未提交改动，未重启生产服务，未修改数据库、SSH 信任文件或隧道配置。

## 初始阶段的核验计划（现已完成）

在服务商实例控制台确认公网 IP，然后运行以下只读命令。不要提供私钥或环境配置文件内容。

```sh
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
hostnamectl
readlink -f /opt/ruleloop/current
docker ps --format '{{.Names}} {{.Image}} {{.Status}}'
df -h /
free -h
curl -sS -o /dev/null --max-time 10 -w 'HTTP %{http_code}\n' http://127.0.0.1:3100/sign-in
```

身份确认后，再比对 Nginx 的实际 upstream、近期 error log、web 容器健康检查与错误日志、数据库连接和锁等待，根据证据实施最小修复。复测须包括公网登录页、登录后的首页和导航，以及相关容器健康状态。

## 后续排查：Supabase 通知与 HTTPS

- 用户回忆的“Super Pass”在已连接邮箱中未找到同名通知，但找到 Supabase 项目 `bszmvffczvrspnuothnh` 的对应暂停通知：2026-08-27 因 7 天不活跃暂停；2026-11-21 通知暂停已满 85 天、5 天后永久冻结。该邮件并非 VPS 或 SSH 套餐到期通知。
- 邮件入口：[11 月 21 日 Supabase 通知](https://mail.google.com/mail/u/?authuser=java.uraasaay%40gmail.com#all/1a1fc7ea93e5c81f)。未执行恢复项目、续费或其他账户修改。
- 根工作区及 `life-management` 发布源码、部署配置和文档未检出 Supabase 或该项目 ID。Compose 定义了独立 PostgreSQL 容器；应用的实际连接取自 `DATABASE_URL`。生产环境变量尚未读取，因此尚不能绝对排除后来被改为外部数据库的可能。
- 2026-11-20 发布验收记录晚于该 Supabase 项目暂停时间，故现有时间线不支持将这封到期通知直接视为本次 504 根因。
- 另一个 Porkbun 到期通知涉及 `uryinsights.lol`，不是 `xiaobulab.cn`。
- 当前公网域名证书 CN/SAN 为 `ruleloop.xiaobulab.cn`，Let's Encrypt 签发，有效期 2026-11-09 至 2027-02-07，证书未过期。再次请求首页，TLS 约 0.49 秒完成，65 秒内仍无首字节。
- 尝试仅用既有部署密钥、临时独立 known_hosts 文件进行只读 SSH 认证，被自动审批以“主机身份尚未核验”拒绝，操作未执行。未向当前主机发送用户提供的密码。
- 随后向用户说明具体限制，用户选择“先完成本地演示，线上等待身份核验”。据此停止进一步 SSH 登录尝试；本地演示验收继续。

## 代码诊断：尚待生产日志验证的等待路径

本节基于 `.local/releases/life-management` 源码和其已安装依赖，不代表已读取生产运行状态。

- `/` 与 `/sign-in` 均在 proxy 中等待 `auth.api.getSession()`。登录页根布局还会再次调用它。
- Better Auth session endpoint 在无 Cookie 时不查询 session 表，但 endpoint wrapper 在 Cookie 判断前会等待默认开启的数据库 schema 校验。首次或失效后的 schema 检查由并发请求共享同一个 promise；因此匿名请求也可能被数据库元数据查询阻塞。
- `src/db/index.ts` 的 `connectionTimeoutMillis: 5000` 限制建连及从池中获取连接，不限制已建立连接上的 SQL 执行。应用没有显式设置查询或锁等待超时；数据库服务器是否另有默认限制尚未核验。业务事务也存在账户 advisory lock 等待路径。
- web healthcheck 使用匿名 `/sign-in` 和独立进程的新连接执行 `SELECT 1`；后者不能证明应用现有连接池和业务查询正常。Docker 的 `restart: unless-stopped` 不会仅因容器 unhealthy 自动重启。
- 身份核验后应先比较回环 `http://127.0.0.1:3100/sign-in`、静态 `/icon.svg` 与公网表现，再读取实际 Nginx upstream、容器状态/资源和日志。数据库可查询 `pg_stat_activity` 的状态、等待事件、事务年龄及 `pg_blocking_pids(pid)`，无需打印业务 SQL。
- 核验实际 `DATABASE_URL` 时仅输出 protocol、hostname、port、pathname，不打印完整连接串或密码。

参考：[node-postgres 连接参数](https://node-postgres.com/apis/client)、[Docker 重启策略](https://docs.docker.com/engine/containers/start-containers-automatically/)。

## 服务器只读追查：网桥地址为何丢失

后续已通过用户提供的实例信息核对主机身份，复用已认证 SSH 会话调查。以下为服务器实际文件与日志证据，取代把数据库等待路径当作本次根因的推测。时间先列 UTC；对应曼谷时间为同日加 7 小时。

1. `journalctl --list-boots` 显示本轮启动始于 2026-11-22 08:04:47 UTC。`/var/log/cloud-init.log:1925–1930` 显示 NoCloud 数据源 `/dev/sr0` 的实例 ID 从 `be39448f52facf88ac494282db59ae2ead79b28d` 变为 `ee17547c3dbf3d36e7d00d0c9effec62667462d3`，`new=True`。这触发了 once-per-instance 配置重新执行；尚未查明是谁或哪项平台操作更改了该实例元数据。
2. 08:05:17 UTC Docker 已启动完成。08:05:19 UTC `cloud-final.service` 开始执行 `/var/lib/cloud/instance/scripts/runcmd`，其第 12 行为 `/bin/sh /tmp/network_script`。
3. `/tmp/network_script:23–30` 遍历 `/sys/class/net` 的全部设备并执行 `ip addr flush $device`，未排除 Docker 网桥、`docker0` 或 veth。第 26 行 `[ "$device" == "lo" ]` 使用了不兼容 `/bin/sh` 的语法，日志报告 `unexpected operator`，原本对 lo 的排除也失效。
4. `journalctl -b --since '2026-11-22 08:05:19' --until '2026-11-22 08:05:24'` 记录该脚本依次处理 `br-9c9d17cd4861`、`br-be506300779b`、`docker0`、`ens17`、`lo` 与 veth 时的错误。脚本后半段仅按 MAC 匹配物理网卡并重写 `/etc/netplan/50-network.yaml`，该文件生成时间为 08:05:20，最终只含 ens17 与 lo。08:05:22–23 networkd 重新配置两者，Docker 桥地址未恢复。
5. 两个 Docker 网络的实际 IPAM 仍为：`ruleloop-app_default` → `172.18.0.1/16`、桥 `br-9c9d17cd4861`；`ruleloop-hermes-review-private` → `172.19.0.1/16`、桥 `br-be506300779b`。网络 driver 均为 bridge，Options 为空。已有网桥保留，地址丢失与上述无差别 flush 行为吻合。
6. SSH 指纹变化也有直接日志：`/var/log/cloud-init.log:2206–2216` 在 08:04:57 删除旧 host keys，随后重新运行 ssh-keygen；08:05:23 cloud-init 打印新的 ED25519 指纹 `SHA256:p4g2VKr0WgviqwG9CUBhYN8GB8EayJXPC8J/Hta7/zE`。因此本次指纹变化有 cloud-init 重初始化证据，并非仅靠密码相同推断身份。

复查期间没有修改网络配置、运行 netplan apply 或重启任何服务。该脚本解释了 Docker 启动后网桥地址被清空；Supabase 暂停通知不是该网络故障的触发来源。

### 防复发方案的排序与边界

当前 systemd 实际顺序为 `docker.service → multi-user.target → cloud-final.service → cloud-init.target`。不要给 Docker 直接添加 `After=cloud-final.service`，否则可能形成排序循环。

已安装并启用单独的条件恢复 oneshot：`After=docker.service cloud-final.service`、`WantedBy=cloud-init.target`，只按这两个明确网络名读取 Docker 当前 IPAM，在桥存在且完全没有 IPv4 地址时添加预期 gateway/prefix；已有不同 IPv4、多个候选网段或 driver 不匹配时退出并记录，不执行 replace/flush，不触碰 ens17、路由默认网关、防火墙或容器。

- 源码：[restore-docker-bridges.py](../../deploy/restore-docker-bridges.py)、[ruleloop-bridge-restore.service](../../deploy/ruleloop-bridge-restore.service)。安装目标为 `/usr/local/sbin/ruleloop-restore-docker-bridges` 与 `/etc/systemd/system/ruleloop-bridge-restore.service`。
- 7 项本地安全检查通过：缺地址修复计划、已有地址不变、地址冲突拒绝、物理接口拒绝、错误驱动拒绝、缺网络拒绝、自定义物理接口名称拒绝。
- 先执行 dry-run，确认只剩审核私有网桥缺失；`systemd-analyze verify` 通过。2026-11-24 10:52:51 曼谷时间单次启动成功，恢复 `172.19.0.1/16`，`Result=success`、`ExecMainStatus=0`、`UnitFileState=enabled`。
- 再次 dry-run 输出网关已符合 Docker IPAM、没有变更。通过文件锁避免并发执行，没有重试循环或定时任务。
- 没有重启主机、Docker、应用或数据库，也没有重跑供应商的网络初始化脚本。启动排序已验证，但完整重启演练未执行，避免影响下午 presentation。

长期修正应落在平台下发的 NoCloud user-data 网络脚本：只操作明确匹配的物理网卡，并修正 shell 兼容性。仅改 `/tmp/network_script` 不能保证下次实例元数据变化时不被重生成。重启演练与平台操作调查应避开当日下午演示。
