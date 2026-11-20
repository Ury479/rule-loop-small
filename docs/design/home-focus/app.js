"use strict";
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const origin = Date.now(),
  base = new Date("2026-11-19T10:00:00").getTime(),
  now = () => base + Date.now() - origin,
  day = 86400000;
const initial = {
  theme: "light",
  scenario: "normal",
  ddls: [
    {
      id: 1,
      name: "交付 RuleLoop 首页原型",
      date: "2026-11-28",
      task: 1,
      done: false,
    },
    {
      id: 2,
      name: "软件工程课程报告",
      date: "2026-12-02",
      task: 2,
      done: false,
    },
    {
      id: 3,
      name: "产品阶段回看",
      date: "2026-12-06",
      task: null,
      done: false,
    },
    { id: 4, name: "整理访谈笔记", date: "2026-11-18", task: 3, done: false },
  ],
  tasks: [
    { id: 1, name: "交付 RuleLoop 首页原型", group: "RuleLoop 产品开发" },
    { id: 2, name: "软件工程课程报告", group: "课程与学习" },
    { id: 3, name: "整理访谈笔记", group: "RuleLoop 产品开发" },
  ],
  habits: [
    {
      name: "每天推进一点产品",
      next: "下一步：完成首页核心交互",
      log: "昨日 · 完成 DDL 信息结构",
      checked: false,
    },
    {
      name: "阅读 20 分钟",
      next: "下一步：阅读《深度工作》第 3 章",
      log: "昨日 · 阅读 24 分钟",
      checked: false,
    },
  ],
  timers: [
    { name: "RuleLoop 产品开发", mode: "down", minutes: 25 },
    { name: "课程学习", mode: "up", minutes: 25 },
  ],
  active: null,
  history: [
    {
      id: 100,
      name: "RuleLoop 产品开发",
      seconds: 1500,
      boundary: 1104,
      date: "2026-11-19 09:10",
      review: [
        "完成首页信息层级草图",
        "18:24 时开始反复切换页面",
        "先完成 DDL 创建表单",
      ],
    },
  ],
  birthday: "",
  authorized: false,
};
let state;
try {
  state = JSON.parse(localStorage.getItem("ruleloop-demo-v1")) || initial;
} catch {
  state = initial;
}
let page = "home",
  tab = "ddl",
  focusDetail = false,
  taskHighlight = null,
  subpage = "",
  soundCategory = "雨声",
  selectedSound = "细雨",
  volume = 35,
  muted = false,
  audio = null,
  soundNode = null,
  gain = null,
  playing = false;
function persist() {
  try {
    localStorage.setItem("ruleloop-demo-v1", JSON.stringify(state));
  } catch {}
}
function toast(t) {
  $("#toast").textContent = t;
  $("#toast").hidden = false;
  clearTimeout(toast.id);
  toast.id = setTimeout(() => ($("#toast").hidden = true), 2600);
}
function icon(name) {
  const paths = {
    home: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
    tasks: "M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1",
    focus: "M12 8v5l3 2M9 2h6M12 2v3M20 6l-2 2",
    more: "M4 4h5v5H4ZM15 4h5v5h-5ZM4 15h5v5H4ZM15 15h5v5h-5Z",
  };
  return `<svg class="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${name === "focus" ? '<circle cx="12" cy="14" r="8"/>' : ""}<path d="${paths[name]}"/></svg>`;
}
const btn = (label, action, cls = "", extra = "") =>
  `<button class="${cls}" data-action="${action}" ${extra}>${label}</button>`;
function navigate(p) {
  page = p;
  subpage = "";
  render();
  window.scrollTo(0, 0);
}
function title(t, desc = "", action = "") {
  return `<div class="page-heading"><div><h1>${t}</h1>${desc ? `<p>${desc}</p>` : ""}</div>${action}</div>`;
}
function dates(d) {
  return new Date(d.date).getTime();
}
function deadlineStatus(d) {
  const dateOnly = !d.date.includes("T");
  const diff = dates(d) - now();
  if (dateOnly) {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
    }).format(new Date(now()));
    const days = Math.round(
      (Date.parse(d.date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) /
        day,
    );
    if (days < 0) return { label: `已到期 ${-days} 天`, cls: "danger" };
    return {
      label: days === 0 ? "今天" : `${days} 天`,
      cls: days > 7 ? "neutral" : "accent",
    };
  }
  if (diff < 0) return { label: "已逾期", cls: "danger" };
  return {
    label: diff < day ? clock(diff / 1000) : `${Math.ceil(diff / day)} 天`,
    cls: diff > 7 * day ? "neutral" : "accent",
  };
}
function visibleD() {
  if (state.scenario === "empty") return [];
  let ds = state.ddls.filter((d) => !d.done).map((d) => ({ ...d }));
  if (state.scenario === "near" && ds[0]) ds[0].date = "2026-11-19T20:30";
  if (state.scenario === "overdue")
    ds = ds.map((d) => ({ ...d, date: "2026-11-18T18:00" }));
  return ds.sort((a, b) => dates(a) - dates(b));
}
function expired(d) {
  return d.date.includes("T")
    ? dates(d) < now()
    : d.date.slice(0, 10) < new Date(now()).toISOString().slice(0, 10);
}
function scenario() {
  return `<select class="demo-select" aria-label="演示状态" id="scenario">${[
    ["normal", "正常演示"],
    ["near", "临期演示"],
    ["overdue", "逾期演示"],
    ["empty", "空态演示"],
  ]
    .map(
      ([v, l]) =>
        `<option value="${v}" ${v === state.scenario ? "selected" : ""}>${l}</option>`,
    )
    .join("")}</select>`;
}
function ddlRow(d) {
  let s = deadlineStatus(d);
  return `<div class="row"><div class="grow"><button class="row-title" data-action="open-ddl" data-id="${d.id}">${esc(d.name)}</button><small>${d.task ? "任务截止" : "重要日期"} · ${esc(d.date.replace("T", " "))}</small></div><span class="date ${s.cls}">${s.label}</span>${btn("改期", "edit-ddl", "text-button", `data-id="${d.id}"`)}${btn("完成", "complete", "text-button", `data-id="${d.id}"`)}</div>`;
}
function heat() {
  return `<div class="heat" aria-label="近13周习惯记录，合成示例">${Array.from({ length: 91 }, (_, i) => `<i class="${i % 7 === 0 ? "" : i % 3 === 0 ? "mid" : "on"}" title="第${Math.floor(i / 7) + 1}周 · ${i % 3 === 0 ? "1" : "2"}项记录"></i>`).join("")}</div><div class="legend"><span>8月24日</span><span>近 13 周 · 少 ▫ ▪ 多</span><span>今天</span></div>`;
}
function home() {
  let ds = visibleD(),
    future = ds.filter((d) => !expired(d)),
    past = ds.filter(expired),
    d = future[0],
    s = d && deadlineStatus(d);
  return (
    title(
      "今天，专注重要的事。",
      "先推进一件事，再积累一点进展。",
      scenario(),
    ) +
    `<div class="home-grid"><div class="left-column"><section class="hero"><div class="hero-top"><span class="eyebrow">NEXT DEADLINE / 最近截止</span>${btn("＋ 新增DDL", "new-ddl", "text-button")}</div>${d ? `<div class="time ${s.cls === "accent" ? "" : s.cls}" data-ddl-clock="${d.id}">${s.label}</div><h2>${esc(d.name)}</h2><p class="muted">${esc(d.date.replace("T", " "))} · ${d.task ? "任务截止" : "重要日期"}</p><div class="actions">${btn("开始专注　↗", "start-name", "primary", `data-name="${esc(d.name)}"`)}${btn("查看事项", "open-ddl", "text-button", `data-id="${d.id}"`)}</div>` : `<div class="empty"><h2>${past.length ? "先处理已经逾期的事项" : "为下一件重要的事留出时间"}</h2><p>暂无未到期的 DDL</p>${btn("新增DDL", "new-ddl", "primary")}</div>`}</section><div class="upcoming">${past.length ? `<section class="list-section"><div class="section-head"><h3>逾期事项 <span class="danger">${past.length}</span></h3><small>重新安排，也是一种推进</small></div>${past.slice(0, 3).map(ddlRow).join("")}</section>` : ""}<section class="list-section"><div class="section-head"><h3>接下来</h3>${btn("全部事项 →", "go-tasks", "text-button")}</div>${future.slice(1, 4).map(ddlRow).join("") || '<p class="muted">暂无后续事项</p>'}</section></div></div><section class="habits"><div class="section-head"><h2>正在养成</h2><small>每天一点，长期有迹</small></div>${state.habits.map((h, i) => `<div class="habit"><h3>${h.name}</h3><p>${h.next}</p>${btn(h.checked ? "已打卡 ✓" : i === 0 ? "记录开发产出" : "今日打卡", i === 0 ? "output" : "check", "", `data-id="${i}" ${h.checked && i === 1 ? "disabled" : ""}`)}<small>${esc(h.log)}</small></div>`).join("")}<div class="list-section"><div class="section-head"><h3>行动留下痕迹</h3><small>13 周</small></div>${heat()}</div></section></div><details class="life"><summary>人生还有很多可能 <span class="mono">${state.birthday ? " · 查看剩余时间与质量" : " · 设置生日，开启寿命摘要"}</span></summary><div class="life-content">${lifeContent()}</div></details>`
  );
}
function lifeContent() {
  if (!state.birthday)
    return `<p>以 80 岁作为演示参考，不代表寿命预测。</p>${btn("设置生日", "birthday")}`;
  let age = Math.max(0, (now() - new Date(state.birthday).getTime()) / day),
    remain = Math.max(0, Math.floor(80 * 365.25 - age));
  return `<div class="stats"><div class="od-stat"><strong class="mono">${remain.toLocaleString()}</strong><span>参考剩余天数</span></div><div class="od-stat"><strong class="mono">76 / 100</strong><span>质量分 · 合成示例</span></div></div><p>人生热力图 · 每格一年 · 80 岁参考</p><div class="life-grid">${Array.from({ length: 80 }, (_, i) => `<i class="${i < age / 365.25 ? "used" : ""}"></i>`).join("")}</div>${btn("修改生日", "birthday", "text-button")}`;
}
function tasks() {
  let ds = visibleD();
  return (
    title(
      "任务",
      "把重要日期和具体行动放在一起。",
      btn("＋ 新增DDL", "new-ddl", "primary"),
    ) +
    `<div class="toolbar">${btn("DDL", "tab-ddl", tab === "ddl" ? "selected" : "")}${btn("任务树", "tab-tree", tab === "tree" ? "selected" : "")}${scenario()}</div>${
      tab === "ddl"
        ? `<section class="panel">${
            ds.length
              ? `<h3>未到期</h3>${
                  ds
                    .filter((d) => !expired(d))
                    .map(ddlRow)
                    .join("") || '<p class="muted">暂无未到期事项</p>'
                }<h3 class="list-section danger">逾期</h3>${ds.filter(expired).map(ddlRow).join("") || '<p class="muted">暂无逾期事项</p>'}`
              : `<div class="empty"><h2>给重要的事一个日期</h2><p>关联已有任务，或记录一个独立日期。</p>${btn("新增DDL", "new-ddl", "primary")}</div>`
          }</section>`
        : `<section class="panel">${["RuleLoop 产品开发", "课程与学习"]
            .map(
              (g) =>
                `<h3>${g}</h3><div class="tree">${state.tasks
                  .filter((t) => t.group === g)
                  .map(
                    (t) =>
                      `<div class="row ${taskHighlight === t.id ? "highlight" : ""}"><div class="grow"><h3>${esc(t.name)}</h3><small>${state.ddls.find((d) => d.task === t.id)?.done ? "已完成" : "进行中"} · 原任务</small></div>${btn("开始专注", "start-name", "", `data-name="${esc(t.name)}"`)}</div>`,
                  )
                  .join("")}</div>`,
            )
            .join("")}</section>`
    }`
  );
}
function clock(seconds) {
  let n = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(n / 3600)).padStart(2, "0")}:${String(Math.floor(n / 60) % 60).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
}
function elapsed() {
  let a = state.active;
  return a ? a.elapsed + (a.running ? (Date.now() - a.stamp) / 1000 : 0) : 0;
}
function displayTime() {
  return clock(
    state.active?.mode === "down" ? state.active.target - elapsed() : elapsed(),
  );
}
function soundPanel() {
  let sounds =
    soundCategory === "雨声"
      ? [
          "细雨",
          "窗上雨",
          "屋檐雨",
          "林间雨",
          "屋顶雨",
          "雨伞",
          "柏油路",
          "夜雨",
          "阵雨",
          "远雷雨",
        ]
      : soundCategory === "大海"
        ? ["海浪"]
        : ["白噪音"];
  return `<div class="section-head"><h2>环境声</h2><small>合成试听</small></div><div class="toolbar">${["雨声", "大海", "白噪音"].map((n) => btn(n, "sound-category", n === soundCategory ? "selected" : "", `data-name="${n}"`)).join("")}</div><div class="sound-grid">${sounds.map((n) => btn(`${n}${n === selectedSound ? " ✓" : ""}`, "sound-select", n === selectedSound ? "selected" : "", `data-name="${n}"`)).join("")}</div><hr class="divider"><p class="muted">已选：${selectedSound}</p><div class="actions">${btn(playing ? "停止试听" : "试听", "sound-play")}${btn(muted ? "取消静音" : "静音", "mute")}</div><label>音量 <span id="vol-label">${volume}%</span><input aria-label="环境声音量" id="volume" type="range" min="0" max="100" value="${volume}"></label>`;
}
function focus() {
  if (focusDetail && state.active) {
    let a = state.active;
    return (
      title(
        a.name,
        a.mode === "down"
          ? "倒计时 · 把注意力放回这一刻"
          : "正计时 · 找到自己的注意力边界",
        btn("返回列表", "focus-list", "text-button"),
      ) +
      `<div class="focus-grid"><section class="timer-zone"><span class="eyebrow">ONE THING AT A TIME</span><div class="ring"><div class="ring-inner"><small>${a.running ? "正在专注" : "已暂停"}</small><div class="time live-time">${displayTime()}</div><small>${a.mode === "down" ? `计划 ${Math.round(a.target / 60)} 分钟` : "按自己的节奏推进"}</small></div></div><div class="actions">${a.mode === "down" ? btn("− 1分钟", "minus") : ""}${btn(a.running ? "暂停" : "继续", "pause", "primary")}${btn("结束", "end")}${a.mode === "down" ? btn("＋ 1分钟", "plus") : ""}</div>${a.mode === "up" ? `<div class="list-section">${btn("标记注意力边界", "boundary")}<p class="section-note">记录当下时间，计时继续。</p></div>` : ""}<p class="section-note">${a.boundary ? `已标记边界 ${clock(a.boundary)}` : "不必坚持到疲惫，觉察就是进步。"}</p><div class="sound-mobile list-section">${btn("环境声 · " + selectedSound, "sound-modal")}</div></section><section class="sound-desktop panel">${soundPanel()}</section></div>`
    );
  }
  let total = state.history.reduce((s, h) => s + h.seconds, 0);
  return (
    title(
      "专注",
      "为一件事，留一段完整的时间。",
      btn("＋ 新建", "new-timer", "primary"),
    ) +
    `<section class="panel"><div class="section-head"><h2>我的计时器</h2><small>选择一个，开始进入状态</small></div>${state.timers.map((t, i) => `<div class="row"><div class="grow"><h3>${esc(t.name)}</h3><small>${t.mode === "down" ? `倒计时 · ${t.minutes} 分钟` : "正计时 · 不设上限"}</small></div>${btn("开始 →", "start-timer", "", `data-id="${i}"`)}</div>`).join("")}</section><div class="stats"><div class="od-stat"><strong class="mono">${Math.round(total / 60)}<small> 分钟</small></strong><span>今日累计 · 演示日</span></div><div class="od-stat"><strong class="mono">${state.history.length}</strong><span>已结束的专注</span></div><div class="od-stat"><strong class="mono">18:24</strong><span>最近注意力边界</span></div></div><section><div class="section-head"><h2>专注历史</h2>${btn("导出 JSON", "export", "text-button")}</div>${state.history.map((h) => `<div class="row"><div class="grow"><h3>${esc(h.name)}</h3><small>${h.date} · ${clock(h.seconds)}</small></div>${btn(h.review ? "查看复盘" : "补填复盘", "review", "", `data-id="${h.id}"`)}</div>`).join("")}</section>`
  );
}
function more() {
  if (subpage) return moreDetail();
  let groups = [
    ["行动与规则", ["事件", "规则", "晨间 / 夜间"]],
    ["投入与回看", ["消费换算", "支出复盘", "档案"]],
    ["偏好与连接", ["设置", "Hermes 只读授权"]],
  ];
  return (
    title("更多", "把辅助工具放在需要的时候。") +
    `<div class="more-grid">${groups.map(([g, items]) => `<section class="panel"><h2>${g}</h2>${items.map((n) => `<div class="row">${btn(n + "　↗", "more-detail", "", `data-name="${n}"`)}</div>`).join("")}</section>`).join("")}</div>`
  );
}
function moreDetail() {
  let t = subpage,
    body = "";
  if (t === "设置")
    body = `<div class="row"><div class="grow"><h3>外观</h3><small>明暗主题跟随本地选择</small></div>${btn("切换明暗", "theme")}</div><div class="row"><div class="grow"><h3>生日</h3><small>${state.birthday || "尚未配置"}</small></div>${btn("设置生日", "birthday")}</div><p class="section-note">数据保存在当前浏览器。演示时钟从 2026年11月19日 10:00 开始。</p>`;
  else if (t === "Hermes 只读授权")
    body = `<h2>${state.authorized ? "已授权 · 只读示意" : "尚未授权"}</h2><p class="muted">允许读取专注历史与复盘，不允许修改或删除。此原型没有连接真实 Hermes 服务。</p><div class="list-section">${btn(state.authorized ? "撤销授权" : "授权只读访问", "authorize", "primary")}</div>`;
  else if (t === "消费换算")
    body = `<h2>这笔消费，需要多少时间？</h2><label>金额（元）<input id="cost" type="number" min="0" value="299"></label><label>每小时收入（元）<input id="rate" type="number" min="1" value="50"></label>${btn("换算为时间", "convert", "primary")}<p id="converted" class="list-section mono">约 5.98 小时</p>`;
  else if (t === "事件")
    body = `<h2>最近事件</h2><div class="row"><div class="od-field"><span>提交首页结构草图</span><small>2026-11-18 · RuleLoop</small></div></div>${state.habits.map((h) => `<div class="row"><div class="od-field"><span>${h.name}</span><small>${esc(h.log)}</small></div></div>`).join("")}`;
  else if (t === "规则")
    body = `<h2>我的行动规则</h2><div class="row"><div class="grow">开始工作前，先确定下一步</div><input type="checkbox" checked aria-label="启用工作前规则" style="width:24px" data-rule="start"></div><div class="row"><div class="grow">注意力下降时，记录边界</div><input type="checkbox" checked aria-label="启用注意力规则" style="width:24px" data-rule="boundary"></div>`;
  else if (t === "晨间 / 夜间")
    body = `<h2>给一天一个清晰的开始与结束</h2>${["晨间：确认今天最重要的事", "晨间：整理桌面与环境", "夜间：写下今天的推进", "夜间：准备明天的第一步"].map((n, i) => `<label class="row"><input type="checkbox" style="width:24px" data-routine="${i}">${n}</label>`).join("")}`;
  else if (t === "支出复盘")
    body = `<h2>11 月支出 · 合成示例</h2><div class="stats"><div class="od-stat"><strong>¥ 428</strong><span>累计投入</span></div><div class="od-stat"><strong>3 笔</strong><span>待回看</span></div></div>${["开发工具订阅 · ¥129", "技术书籍 · ¥99", "课程学习 · ¥200"].map((n) => `<div class="row"><div class="grow">${n}</div>${btn("记录价值", "value-review", "", `data-name="${n}"`)}</div>`).join("")}`;
  else
    body = `<h2>成长档案</h2><p class="muted">习惯的进展与专注复盘，是可以回看的证据。</p>${state.history.map((h) => `<div class="row"><div class="grow">${esc(h.name)}</div>${btn("查看记录", "review", "", `data-id="${h.id}"`)}</div>`).join("")}`;
  return (
    title(t, "", btn("← 返回更多", "back-more", "text-button")) +
    `<section class="panel">${body}</section>`
  );
}
function render() {
  document.body.classList.toggle("dark", state.theme === "dark");
  $("#nav").innerHTML = [
    ["home", "首页"],
    ["tasks", "任务"],
    ["focus", "专注"],
    ["more", "更多"],
  ]
    .map(
      ([id, n]) =>
        `<button data-nav="${id}" class="${page === id ? "selected" : ""}" ${page === id ? 'aria-current="page"' : ""}>${icon(id)}<span>${n}</span></button>`,
    )
    .join("");
  $("#crumb").textContent =
    "个人工作台 / " +
    { home: "首页", tasks: "任务", focus: "专注", more: "更多" }[page];
  $("#app").innerHTML =
    page === "home"
      ? home()
      : page === "tasks"
        ? tasks()
        : page === "focus"
          ? focus()
          : more();
  activeBar();
  persist();
}
function activeBar() {
  let a = state.active;
  $("#active").innerHTML = a
    ? `<button class="readout" data-action="resume-view"><strong class="mono live-time">${displayTime()}</strong><span>${esc(a.name)} · ${a.running ? "专注中" : "已暂停"}</span></button>${btn(a.running ? "暂停" : "继续", "pause")}`
    : "";
}
let modalReturn;
function modal(t, content) {
  modalReturn = document.activeElement;
  $("#modal-body").innerHTML =
    `<div class="modal-head"><h2>${t}</h2>${btn("关闭", "close", "text-button")}</div>${content}`;
  if (!$("#modal").open) $("#modal").showModal();
  setTimeout(
    () => $("#modal input, #modal textarea, #modal button")?.focus(),
    0,
  );
}
function close() {
  $("#modal").close();
  if (modalReturn?.isConnected) modalReturn.focus();
  else $("#app button")?.focus();
}
$("#modal").addEventListener("cancel", (e) => {
  e.preventDefault();
  close();
});
function ddlForm(id) {
  let d = state.ddls.find((x) => x.id === id);
  modal(
    d ? "修改截止日期" : "新增 DDL",
    `<label>事项名称<input id="d-name" value="${esc(d?.name || "")}" maxlength="80"></label>${d ? "" : `<label>创建方式<select id="d-kind"><option value="existing">关联已有任务</option><option value="new">新建带期限任务</option><option value="date">独立重要日期</option></select></label><label id="task-choice">关联任务<select id="d-task">${state.tasks.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></label>`}<label>截止日期<input id="d-date" type="date" value="${d?.date.slice(0, 10) || "2026-11-28"}"></label><label>精确时间（选填）<input id="d-time" type="time" value="${d?.date.split("T")[1] || ""}"></label><p class="section-note">不选时间时，截止日当天显示“今天”，次日才算逾期。</p><p id="form-error" class="error" role="alert"></p><div class="actions">${btn("保存", "save-ddl", "primary", `data-id="${id || ""}"`)}${btn("取消", "close")}</div>`,
  );
}
function timerForm(name = "") {
  modal(
    "新建专注计时器",
    `<label>名称<input id="t-name" value="${esc(name)}" maxlength="80"></label><label>计时方式<select id="t-mode"><option value="down">倒计时</option><option value="up">正计时</option></select></label><label id="duration-label">时长（1–180 分钟）<input id="t-minutes" type="number" min="1" max="180" value="25"></label>${btn("使用最近边界 18:24 → 19分钟", "use-boundary", "text-button")}<p id="form-error" class="error" role="alert"></p><div class="actions">${btn("保存并开始", "save-timer", "primary")}${btn("取消", "close")}</div>`,
  );
}
function start(t) {
  if (state.active) {
    toast("已有一场专注，结束后可开始新的一场");
    page = "focus";
    focusDetail = true;
    close();
    render();
    return;
  }
  state.active = {
    name: t.name,
    mode: t.mode,
    target: t.minutes * 60,
    elapsed: 0,
    stamp: Date.now(),
    running: true,
    boundary: null,
  };
  page = "focus";
  focusDetail = true;
  if ($("#modal").open) close();
  render();
}
function review(id) {
  let h = state.history.find((x) => x.id === id);
  modal(
    h.review ? "专注复盘" : "花 1–3 分钟，留下一点线索",
    `<div class="review-summary"><h3>${esc(h.name)}</h3><p>实际时长 <span class="mono">${clock(h.seconds)}</span> · 边界 ${h.boundary ? clock(h.boundary) : "未标记"}</p></div>${["推进了什么", "走神或打断信号", "下次先做什么"].map((n, i) => `<label>${n}<textarea id="review-${i}" maxlength="500">${esc(h.review?.[i] || "")}</textarea></label>`).join("")}<div class="actions">${btn("保存复盘", "save-review", "primary", `data-id="${id}"`)}${btn("跳过", "close")}</div>`,
  );
}
function endFocus() {
  const timer = state.active;
  if (!timer) return;
  const entry = {
    id: Date.now(),
    name: timer.name,
    seconds: Math.floor(elapsed()),
    boundary: timer.boundary,
    date: new Date(now()).toLocaleString("zh-CN", { hour12: false }),
    review: null,
  };
  state.history.unshift(entry);
  state.active = null;
  focusDetail = false;
  stopSound();
  render();
  review(entry.id);
}
function stopSound() {
  try {
    soundNode?.stop();
  } catch {}
  soundNode = null;
  playing = false;
}
function playSound() {
  stopSound();
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    let buffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate),
      data = buffer.getChannelData(0),
      last = 0;
    let smoothing =
      selectedSound === "白噪音"
        ? 0
        : selectedSound === "海浪"
          ? 0.98
          : 0.8 + (selectedSound.length % 4) * 0.04;
    for (let i = 0; i < data.length; i++) {
      last = last * smoothing + (Math.random() * 2 - 1) * (1 - smoothing);
      data[i] =
        last *
        (selectedSound === "海浪"
          ? 0.5 + 0.5 * Math.sin(((i / audio.sampleRate) * Math.PI) / 2)
          : 1);
    }
    soundNode = audio.createBufferSource();
    soundNode.buffer = buffer;
    soundNode.loop = true;
    gain = audio.createGain();
    gain.gain.value = muted ? 0 : volume / 100;
    soundNode.connect(gain).connect(audio.destination);
    soundNode.start();
    playing = true;
  } catch {
    toast("当前浏览器无法播放合成音频");
  }
}
document.addEventListener("click", (e) => {
  let el = e.target.closest("button");
  if (!el) return;
  if (el.dataset.nav) {
    navigate(el.dataset.nav);
    return;
  }
  let a = el.dataset.action,
    id = Number(el.dataset.id),
    name = el.dataset.name;
  switch (a) {
    case "close":
      close();
      break;
    case "theme":
      state.theme = state.theme === "dark" ? "light" : "dark";
      render();
      break;
    case "go-tasks":
      navigate("tasks");
      break;
    case "new-ddl":
      ddlForm();
      break;
    case "edit-ddl":
      ddlForm(id);
      break;
    case "open-ddl": {
      let d = state.ddls.find((x) => x.id === id);
      modal(
        "事项详情",
        `<h3 class="list-section">${esc(d.name)}</h3><p>${d.date.replace("T", " ")} · ${d.task ? "任务截止" : "独立重要日期"}</p><div class="actions list-section">${d.task ? btn("定位原任务", "locate", "", `data-id="${d.task}"`) : ""}${btn("开始专注", "start-name", "primary", `data-name="${esc(d.name)}"`)}${btn("修改日期", "edit-ddl", "", `data-id="${id}"`)}</div>`,
      );
      break;
    }
    case "locate":
      close();
      page = "tasks";
      tab = "tree";
      taskHighlight = id;
      render();
      break;
    case "complete":
      state.ddls.find((d) => d.id === id).done = true;
      render();
      toast("事项已完成");
      break;
    case "save-ddl": {
      let n = $("#d-name").value.trim(),
        date = $("#d-date").value,
        time = $("#d-time").value,
        k = $("#d-kind")?.value,
        task = Number($("#d-task")?.value);
      if (!date || (!n && k !== "existing")) {
        $("#form-error").textContent = "请填写事项名称和有效日期。";
        break;
      }
      if (!n) n = state.tasks.find((t) => t.id === task)?.name;
      if (id) {
        Object.assign(
          state.ddls.find((d) => d.id === id),
          { name: n, date: date + (time ? "T" + time : "") },
        );
      } else {
        if (k === "new") {
          task = Date.now();
          state.tasks.push({ id: task, name: n, group: "RuleLoop 产品开发" });
        }
        if (k === "date") task = null;
        state.ddls.push({
          id: Date.now(),
          name: n,
          date: date + (time ? "T" + time : ""),
          task,
          done: false,
        });
        state.scenario = "normal";
      }
      close();
      render();
      toast("DDL 已保存");
      break;
    }
    case "tab-ddl":
      tab = "ddl";
      render();
      break;
    case "tab-tree":
      tab = "tree";
      render();
      break;
    case "check":
      state.habits[id].checked = true;
      state.habits[id].log = "今天 · 已完成阅读 20 分钟";
      render();
      toast("今天的积累已记下");
      break;
    case "output":
      modal(
        "记录开发产出",
        `<label>今天推进了什么<textarea id="output" placeholder="例如：完成首页 DDL 表单"></textarea></label><p id="form-error" class="error"></p>${btn("保存记录", "save-output", "primary")}`,
      );
      break;
    case "save-output":
      if (!$("#output").value.trim()) {
        $("#form-error").textContent = "写下一点具体进展再保存。";
        break;
      }
      state.habits[0].checked = true;
      state.habits[0].log = "今天 · " + $("#output").value.trim();
      close();
      render();
      toast("进展已记录");
      break;
    case "birthday":
      modal(
        "设置生日",
        `<label>出生日期<input id="birthday" type="date" max="2026-11-19" value="${state.birthday || "2004-06-15"}"></label><p class="section-note">仅用于 80 岁参考寿命摘要。</p><p id="form-error" class="error"></p>${btn("保存", "save-birthday", "primary")}`,
      );
      break;
    case "save-birthday": {
      let d = $("#birthday").value;
      if (!d || d > "2026-11-19") {
        $("#form-error").textContent = "请选择演示日之前的有效生日。";
        break;
      }
      state.birthday = d;
      close();
      render();
      break;
    }
    case "new-timer":
      timerForm();
      break;
    case "start-name":
      timerForm(name);
      break;
    case "use-boundary":
      $("#t-minutes").value = 19;
      $("#t-mode").value = "down";
      $("#duration-label").hidden = false;
      break;
    case "save-timer": {
      let n = $("#t-name").value.trim(),
        m = Number($("#t-minutes").value),
        mode = $("#t-mode").value;
      if (
        !n ||
        (mode === "down" && (!Number.isInteger(m) || m < 1 || m > 180))
      ) {
        $("#form-error").textContent = "请输入名称，以及 1–180 的整数分钟。";
        break;
      }
      let t = { name: n, mode, minutes: m };
      state.timers.push(t);
      start(t);
      break;
    }
    case "start-timer":
      start(state.timers[id]);
      break;
    case "focus-list":
      focusDetail = false;
      render();
      break;
    case "resume-view":
      page = "focus";
      focusDetail = true;
      render();
      break;
    case "pause":
      if (state.active) {
        state.active.elapsed = elapsed();
        state.active.stamp = Date.now();
        state.active.running = !state.active.running;
        render();
      }
      break;
    case "minus":
      if (state.active.target - elapsed() > 60) state.active.target -= 60;
      else toast("剩余时间不足一分钟，不能再减少");
      render();
      break;
    case "plus":
      state.active.target += 60;
      render();
      break;
    case "boundary":
      state.active.boundary = Math.floor(elapsed());
      render();
      toast("已记录边界，计时继续");
      break;
    case "end": {
      endFocus();
      break;
    }
    case "review":
      review(id);
      break;
    case "save-review": {
      let h = state.history.find((x) => x.id === id);
      h.review = [0, 1, 2].map((i) => $("#review-" + i).value.trim());
      if (!h.review.some(Boolean)) {
        h.review = null;
        toast("可以填写任意一项，或直接跳过");
        break;
      }
      close();
      render();
      toast("复盘已保存");
      break;
    }
    case "export": {
      let blob = new Blob(
          [JSON.stringify({ demo: true, history: state.history }, null, 2)],
          { type: "application/json" },
        ),
        url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = "ruleloop-focus-history.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("已发起 JSON 下载");
      break;
    }
    case "sound-category":
      soundCategory = name;
      refreshSound();
      break;
    case "sound-select":
      selectedSound = name;
      if (playing) playSound();
      refreshSound();
      break;
    case "sound-play":
      playing ? stopSound() : playSound();
      refreshSound();
      break;
    case "mute":
      muted = !muted;
      if (gain) gain.gain.value = muted ? 0 : volume / 100;
      refreshSound();
      break;
    case "sound-modal":
      modal(
        "专注环境",
        `<div id="sound-modal" class="list-section">${soundPanel()}</div>`,
      );
      break;
    case "more-detail":
      subpage = name;
      render();
      break;
    case "back-more":
      subpage = "";
      render();
      break;
    case "authorize":
      state.authorized = !state.authorized;
      render();
      toast(state.authorized ? "只读授权示意已开启" : "只读授权示意已撤销");
      break;
    case "convert": {
      let c = Number($("#cost").value),
        r = Number($("#rate").value);
      $("#converted").textContent =
        c >= 0 && r > 0
          ? `约 ${(c / r).toFixed(2)} 小时`
          : "请输入非负金额与大于零的时薪";
      break;
    }
    case "value-review":
      modal(
        "投入价值回看",
        `<p class="list-section">${esc(name)}</p><label>它带来了什么<textarea id="value-text">${esc(state.valueReviews?.[name] || "")}</textarea></label>${btn("保存", "save-value", "primary", `data-name="${esc(name)}"`)}`,
      );
      break;
    case "save-value":
      state.valueReviews = state.valueReviews || {};
      state.valueReviews[name] = $("#value-text").value;
      persist();
      close();
      toast("价值回看已保存");
      break;
  }
});
function refreshSound() {
  if ($("#sound-modal")) $("#sound-modal").innerHTML = soundPanel();
  else render();
}
document.addEventListener("change", (e) => {
  if (e.target.id === "scenario") {
    state.scenario = e.target.value;
    render();
  }
  if (e.target.id === "d-kind")
    $("#task-choice").hidden = e.target.value !== "existing";
  if (e.target.id === "t-mode")
    $("#duration-label").hidden = e.target.value === "up";
  if (e.target.dataset.rule) {
    state.rules = state.rules || {};
    state.rules[e.target.dataset.rule] = e.target.checked;
    persist();
  }
  if (e.target.dataset.routine !== undefined) {
    state.routine = state.routine || {};
    state.routine[e.target.dataset.routine] = e.target.checked;
    persist();
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "volume") {
    volume = Number(e.target.value);
    $("#vol-label").textContent = volume + "%";
    if (gain) gain.gain.value = muted ? 0 : volume / 100;
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && $("#modal").open && e.target.tagName === "INPUT") {
    e.preventDefault();
    $("#modal .primary")?.click();
  }
});
$("#theme").onclick = () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  render();
};
setInterval(() => {
  if (state.active) {
    if (
      state.active.running &&
      state.active.mode === "down" &&
      elapsed() >= state.active.target
    ) {
      state.active.elapsed = state.active.target;
      state.active.running = false;
      state.active.stamp = Date.now();
      endFocus();
    }
    document
      .querySelectorAll(".live-time")
      .forEach((n) => (n.textContent = displayTime()));
  }
  let node = $("[data-ddl-clock]");
  if (node) {
    let d = visibleD().find((x) => x.id === Number(node.dataset.ddlClock));
    if (d) node.textContent = deadlineStatus(d).label;
  }
}, 1000);
render();
