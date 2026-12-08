import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { ArrowUpRight } from "lucide-react";
import GlassCard from "@/components/premium/GlassCard";
import { DAILY_CHECKLIST, DAILY_CHECKLIST_TOTAL } from "@/lib/dailyChecklist";

// Today's social checklist at a glance — reads the same DailyTask rows the Tasks page ticks.
export default function DailyTasksWidget({ tasks = [] }) {
  const isDone = (group, description) =>
    tasks.some((task) => task.task_type === group && task.description === description && task.completed);

  const groups = DAILY_CHECKLIST.map(({ group, items }) => ({
    group,
    total: items.length,
    done: items.filter((description) => isDone(group, description)).length,
  }));
  const done = groups.reduce((count, group) => count + group.done, 0);
  const pct = Math.round((done / DAILY_CHECKLIST_TOTAL) * 100);
  const remaining = DAILY_CHECKLIST_TOTAL - done;

  return (
    <GlassCard>
      <div className="km-card-header">
        <div>
          Daily Tasks
          <div style={{ fontSize: 11, color: "var(--mut)", fontWeight: 400 }}>
            {remaining === 0 ? "All done for today" : `${remaining} still to tick off`}
          </div>
        </div>
        <Link to={createPageUrl("Tasks")} className="km-icon-btn" style={{ cursor: "pointer", textDecoration: "none" }}>
          <ArrowUpRight style={{ width: 16, height: 16, strokeWidth: 1.6 }} />
        </Link>
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-1px", color: "var(--ink)" }}>{done}</span>
        <span style={{ fontSize: 12.5, color: "var(--mut)" }}>/ {DAILY_CHECKLIST_TOTAL} done · {pct}%</span>
      </div>

      <div style={{ height: 6, background: "rgba(120,105,50,.14)", borderRadius: 6, overflow: "hidden", margin: "10px 0 12px" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: "linear-gradient(90deg, var(--gold-light), var(--gold-deep))", borderRadius: 6, transition: "width .5s" }} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {groups.map((group) => (
          <div key={group.group} style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <span style={{ color: "var(--mut)" }}>{group.group}</span>
            <span style={{ fontWeight: 500, color: group.done === group.total ? "var(--gold-light)" : "var(--ink)" }}>
              {group.done} / {group.total}
            </span>
          </div>
        ))}
      </div>
    </GlassCard>
  );
}
