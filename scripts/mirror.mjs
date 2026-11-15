#!/usr/bin/env node
// 镜子 v0：把「本周说要做的」和「本周实际提交的」摆在一起，只看不填。
// 用法：npm run mirror                 查看
//       npm run mirror -- "这周只做……"   说一句本周方向（改向会留痕）
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const TIME_ZONE = process.env.NEXT_PUBLIC_APP_TIME_ZONE || "Asia/Bangkok";
const MAX_DIRECTION_LENGTH = 200;

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const weekdayFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  weekday: "short",
});

/** 应用时区里的日期，形如 2026-11-15。 */
function dayKey(date) {
  return dayFormat.format(date);
}

/** 本周一的日期（周一为一周开始）。 */
function mondayKey(now) {
  const offset = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(
    weekdayFormat.format(now),
  );
  const [year, month, day] = dayKey(now).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - offset))
    .toISOString()
    .slice(0, 10);
}

function readDirections(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        const entry = JSON.parse(line);
        return typeof entry.text === "string" && typeof entry.at === "string"
          ? [entry]
          : [];
      } catch {
        return [];
      }
    });
}

function readCommits() {
  try {
    const output = git(["log", "-n", "300", "--pretty=format:%cI%x09%s"]);
    return output
      ? output.split("\n").map((line) => {
          const [at, ...subject] = line.split("\t");
          return { at, subject: subject.join("\t") };
        })
      : [];
  } catch {
    return [];
  }
}

const directionFile = join(
  git(["rev-parse", "--git-dir"]),
  "ruleloop-direction.jsonl",
);
const said = process.argv.slice(2).join(" ").trim();

if (said) {
  if (said.length > MAX_DIRECTION_LENGTH) {
    console.error(`方向请控制在 ${MAX_DIRECTION_LENGTH} 字以内，一句话就够。`);
    process.exit(1);
  }
  appendFileSync(
    directionFile,
    `${JSON.stringify({ text: said, at: new Date().toISOString() })}\n`,
  );
}

const now = new Date();
const monday = mondayKey(now);
const directions = readDirections(directionFile);
const current = directions.at(-1);
const setThisWeek = directions.filter(
  (entry) => dayKey(new Date(entry.at)) >= monday,
);
const commits = readCommits().filter(
  (commit) => dayKey(new Date(commit.at)) >= monday,
);

const lines = ["", "── RuleLoop 镜子 ──"];
if (!current) {
  lines.push(
    "本周方向：还没说。",
    '说一句就行：npm run mirror -- "这周只做……"',
  );
} else {
  const changes = Math.max(setThisWeek.length - 1, 0);
  const when = dayKey(new Date(current.at)).slice(5);
  const note =
    setThisWeek.length === 0
      ? `${when} 说的，本周没有重新说`
      : changes === 0
        ? `${when} 说的`
        : `${when} 说的，本周已改向 ${changes} 次`;
  lines.push(`本周方向（${note}）`, `  ${current.text}`);
}

lines.push(
  "",
  `本周实际提交 ${commits.length} 条（周一 ${monday.slice(5)} 起）`,
);
for (const commit of commits) {
  lines.push(`  ${dayKey(new Date(commit.at)).slice(5)}  ${commit.subject}`);
}
if (commits.length === 0) lines.push("  （还没有提交）");
lines.push("", "这一版只把两边摆在一起，是否偏离由你自己看。", "");

console.log(lines.join("\n"));
