import { Checkbox } from "@/components/ui/checkbox";
import GlassCard from "@/components/premium/GlassCard";

export default function DailyPostChecklist({ group, items, tasks, onToggle }) {
  const rows = items.map((description) => ({
    description,
    task: tasks.find((task) => task.task_type === group && task.description === description),
  }));
  const done = rows.filter((row) => row.task?.completed).length;
  const complete = done === items.length;

  return (
    <GlassCard>
      <div className="km-card-header">
        <span>{group}</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: complete ? "#22c55e" : "var(--mut)" }}>
          {done}/{items.length} done
        </span>
      </div>

      <div className="km-checklist">
        {rows.map(({ description, task }) => {
          const completed = !!task?.completed;
          return (
            <div
              key={description}
              className={`km-check-row ${completed ? "done" : ""}`}
              onClick={() => task && onToggle(task)}
            >
              <span onClick={(event) => event.stopPropagation()}>
                <Checkbox checked={completed} disabled={!task} onCheckedChange={() => task && onToggle(task)} />
              </span>
              <span className="km-check-label">{description}</span>
              <span className={`km-check-status ${completed ? "done" : ""}`}>
                {completed ? "✅ Done" : "⌛ Pending"}
              </span>
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
}
