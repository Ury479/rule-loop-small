import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getNavOrder } from "@/app/actions/preferences";
import styles from "@/components/home-focus.module.css";

export const metadata: Metadata = { title: "更多" };

const groups = [
  {
    name: "事件与回顾",
    items: [
      ["/event-library", "事件库"],
      ["/reviews/new", "事件复盘"],
      ["/rules", "规则库"],
      ["/archive", "成长档案"],
      ["/dashboard", "工作台"],
    ],
  },
  {
    name: "消费与资源",
    items: [
      ["/convert", "消费换算"],
      ["/spending-review", "支出复盘"],
      ["/relationships", "人际关系"],
    ],
  },
  {
    name: "行动与节律",
    items: [
      ["/habits", "继续上次"],
      ["/morning-routine", "晨间启动"],
      ["/night-ritual", "夜间仪式"],
      ["/lifespan", "寿命记录"],
    ],
  },
  {
    name: "偏好与工具",
    items: [
      ["/settings", "设置"],
    ],
  },
];

export default async function MorePage() {
  const order = await getNavOrder();
  const rank = (href: string) => {
    const index = order?.indexOf(href) ?? -1;
    return index < 0 ? 1000 : index;
  };
  return (
    <main className={styles.workspace}>
      <header className={styles.header}>
        <h1>更多</h1>
      </header>
      <nav className={styles.moreGrid} aria-label="全部功能">
        {groups.map((group) => (
          <section key={group.name} className={styles.panel}>
            <h2>{group.name}</h2>
            {[...group.items]
              .sort((a, b) => rank(a[0]) - rank(b[0]))
              .map(([href, label]) => (
                <Link href={href} key={href} className={styles.moreLink}>
                  {label}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              ))}
          </section>
        ))}
      </nav>
    </main>
  );
}
