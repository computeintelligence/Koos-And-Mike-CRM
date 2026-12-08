import { useState, useEffect } from "react";
import { api } from "@/api/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Calendar, CheckCircle2, Clock, ChevronLeft, ChevronRight, CheckSquare as SquareCheck, BellRing } from "lucide-react";
import moment from "moment";
import GlassCard from "@/components/premium/GlassCard";
import StatCard from "@/components/premium/StatCard";
import DailyPostChecklist from "@/components/tasks/DailyPostChecklist";
import TaskReminder from "@/components/tasks/TaskReminder";
import { DAILY_CHECKLIST, DAILY_CHECKLIST_TOTAL } from "@/lib/dailyChecklist";

const TASK_TYPES = ["Inventory Check", "Lead Check", "Social Media Post", "Quality Control", "Other"];
const PLATFORMS = ["Facebook Page", "Facebook Groups", "Instagram", "TikTok", "WhatsApp Status", "N/A"];

const CHECKLIST_KEYS = new Set(
  DAILY_CHECKLIST.flatMap(({ group, items }) => items.map((description) => `${group}|${description}`))
);
const isChecklistTask = (task) => CHECKLIST_KEYS.has(`${task.task_type}|${task.description}`);

export default function Tasks() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [selectedDate, setSelectedDate] = useState(moment().format("YYYY-MM-DD"));
  const [form, setForm] = useState({ task_date: moment().format("YYYY-MM-DD"), task_type: "Lead Check", description: "", platform: "N/A", notes: "" });

  useEffect(() => { loadTasks(); }, [selectedDate]);

  const loadTasks = async () => {
    setLoading(true);
    let data = await api.entities.DailyTask.filter({ task_date: selectedDate }, "created_date", 200);
    // The fixed daily checklist is the main list — create any rows missing for the day.
    const missing = DAILY_CHECKLIST.flatMap(({ group, items }) =>
      items
        .filter((description) => !data.some((task) => task.task_type === group && task.description === description))
        .map((description) => ({ task_date: selectedDate, task_type: group, description, platform: "N/A", completed: false }))
    );
    if (missing.length) {
      try {
        await api.entities.DailyTask.bulkCreate(missing);
        data = await api.entities.DailyTask.filter({ task_date: selectedDate }, "created_date", 200);
      } catch (error) {
        console.error("Could not seed the daily checklist", error);
      }
    }
    setTasks(data);
    setLoading(false);
  };

  const handleSubmit = async (e) => { e.preventDefault(); await api.entities.DailyTask.create({ ...form, task_date: selectedDate }); setShowForm(false); resetForm(); loadTasks(); };
  const resetForm = () => setForm({ task_date: selectedDate, task_type: "Lead Check", description: "", platform: "N/A", notes: "" });
  const toggleComplete = async (task) => {
    const completed = !task.completed;
    setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, completed } : item)));
    await api.entities.DailyTask.update(task.id, { completed });
  };
  const deleteTask = async (id) => {
    if (!window.confirm("Delete this task?")) return;
    await api.entities.DailyTask.delete(id);
    loadTasks();
  };
  const navigateDate = (d) => setSelectedDate(moment(selectedDate).add(d, "days").format("YYYY-MM-DD"));

  const checklistDone = DAILY_CHECKLIST.reduce((count, { group, items }) =>
    count + items.filter((description) => tasks.some((task) => task.task_type === group && task.description === description && task.completed)).length, 0);
  const extraTasks = tasks.filter((task) => !isChecklistTask(task));
  const isToday = selectedDate === moment().format("YYYY-MM-DD");
  const taskProgress = Math.round((checklistDone / DAILY_CHECKLIST_TOTAL) * 100);

  if (loading) return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400 }}><div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" /></div>;

  return (
    <div>
      <TaskReminder pending={DAILY_CHECKLIST_TOTAL - checklistDone} />

      <div className="km-hero">
        <div>
          <h1 className="km-h1">Daily Tasks</h1>
          <div className="km-sub">{moment(selectedDate).format("dddd, D MMMM YYYY")}{isToday && " · Today"}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="km-chip" style={{ cursor: "default" }}>
            <BellRing style={{ width: 14, height: 14 }} /> Reminder every 2h
          </span>
          <button className="km-btn-primary" onClick={() => { resetForm(); setShowForm(true); }}>
            <Plus style={{ width: 16, height: 16 }} /> Add Task
          </button>
        </div>
      </div>

      {/* Summary stat cards */}
      <div className="km-3cards">
        <StatCard label="Today" icon={<SquareCheck style={{ width: 18, height: 18, strokeWidth: 1.6 }} />} value={`${checklistDone} / ${DAILY_CHECKLIST_TOTAL} done`} footer="Daily posts" />
        <StatCard label="Completion" icon={<CheckCircle2 style={{ width: 18, height: 18, strokeWidth: 1.6 }} />} value={`${taskProgress}%`} footer="Done" />
        <StatCard label="Target Leads" icon={<Clock style={{ width: 18, height: 18, strokeWidth: 1.6 }} />} value="3 – 5" footer="Daily goal" />
      </div>

      {/* Date navigator + progress */}
      <GlassCard style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 16 }}>
          <button className="km-icon-btn" style={{ cursor: "pointer" }} onClick={() => navigateDate(-1)}><ChevronLeft style={{ width: 18, height: 18 }} /></button>
          <div style={{ textAlign: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center", fontWeight: 500, color: "var(--ink)", fontSize: 16 }}>
              <Calendar style={{ width: 18, height: 18, color: "var(--gold-deep)" }} />
              {moment(selectedDate).format("dddd, MMMM D, YYYY")}
            </div>
            {isToday && <span style={{ display: "inline-block", marginTop: 4, padding: "2px 8px", background: "rgba(246,198,53,.2)", color: "var(--gold-deep)", borderRadius: 10, fontSize: 11, fontWeight: 500 }}>Today</span>}
          </div>
          <button className="km-icon-btn" style={{ cursor: "pointer" }} onClick={() => navigateDate(1)} disabled={selectedDate >= moment().format("YYYY-MM-DD")}><ChevronRight style={{ width: 18, height: 18 }} /></button>
        </div>
        <div style={{ marginTop: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
            <span style={{ color: "var(--mut)" }}>Progress</span>
            <span style={{ fontWeight: 500, color: "var(--ink)" }}>{checklistDone} / {DAILY_CHECKLIST_TOTAL} completed</span>
          </div>
          <div style={{ height: 6, background: "rgba(120,105,50,.14)", borderRadius: 6, overflow: "hidden" }}>
            <div style={{ height: "100%", background: "linear-gradient(90deg, var(--gold-light), var(--gold-deep))", borderRadius: 6, transition: "width .5s", width: `${taskProgress}%` }} />
          </div>
          <div style={{ marginTop: 8, fontSize: 11.5, color: "var(--mut)" }}>
            All {DAILY_CHECKLIST_TOTAL} posts must be ticked off by the end of the day.
          </div>
        </div>
      </GlassCard>

      <div className="km-checklist-grid">
        {DAILY_CHECKLIST.map(({ group, items }) => (
          <DailyPostChecklist key={group} group={group} items={items} tasks={tasks} onToggle={toggleComplete} />
        ))}
      </div>

      {extraTasks.length > 0 && (
        <GlassCard style={{ marginTop: 14 }}>
          <div className="km-card-header">Other tasks</div>
          <div className="km-checklist">
            {extraTasks.map((task) => (
              <div key={task.id} className={`km-check-row ${task.completed ? "done" : ""}`} onClick={() => toggleComplete(task)}>
                <span onClick={(event) => event.stopPropagation()}>
                  <Checkbox checked={task.completed} onCheckedChange={() => toggleComplete(task)} />
                </span>
                <span className="km-check-label">{task.description}</span>
                <span style={{ fontSize: 11, color: "var(--mut)" }}>{task.task_type}</span>
                <button onClick={(event) => { event.stopPropagation(); deleteTask(task.id); }} style={{ background: "none", border: 0, cursor: "pointer", color: "var(--mut)", fontSize: 16, padding: 4 }}>×</button>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Add New Task</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div><Label>Task Type</Label><Select value={form.task_type} onValueChange={(v) => setForm({...form, task_type: v})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{TASK_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Description *</Label><Input required value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} placeholder="What needs to be done?" /></div>
            <div><Label>Platform (for social media)</Label><Select value={form.platform} onValueChange={(v) => setForm({...form, platform: v})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{PLATFORMS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Notes</Label><Textarea value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} placeholder="Additional notes..." rows={3} /></div>
            <div className="flex gap-3 pt-4"><Button type="button" variant="outline" onClick={() => setShowForm(false)} className="flex-1">Cancel</Button><Button type="submit" className="flex-1 bg-amber-600 hover:bg-amber-700 text-black font-semibold">Add Task</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
