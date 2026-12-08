import { Fragment, useEffect, useRef, useState } from "react";
import { History, Loader2, RefreshCw, Search, Trash2 } from "lucide-react";
import { api } from "@/api/supabaseClient";
import { isAdminUser } from "@/lib/admin";
import GlassCard from "@/components/premium/GlassCard";
import EmptyState from "@/components/premium/EmptyState";
import Pagination from "@/components/premium/Pagination";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Rows written by the audit_row_change trigger on every CRM table.
const PAGE_SIZE = 25;

const TABLE_LABELS = {
  leads: "Lead",
  vehicles: "Vehicle",
  consultants: "Consultant",
  adverts: "Advert",
  car_requests: "Car request",
  trade_ins: "Trade-in",
  daily_tasks: "Daily task",
  lead_follow_ups: "Lead follow-up",
  whatsapp_messages: "WhatsApp message",
  whatsapp_calls: "WhatsApp call",
  autotrader_uploads: "Auto Trader upload",
  autotrader_comments: "Auto Trader comment",
  social_posts: "Social post",
  social_integrations: "Social integration",
  social_analytics: "Social analytics",
  profiles: "User profile",
};

const ACTION_META = {
  INSERT: { label: "Created", color: "#4ade80", bg: "rgba(74,222,128,.14)" },
  UPDATE: { label: "Updated", color: "var(--gold-light)", bg: "rgba(246,198,53,.16)" },
  DELETE: { label: "Deleted", color: "#f87171", bg: "rgba(248,113,113,.14)" },
};

const tableLabel = (name) => TABLE_LABELS[name] || name;

const initialsOf = (value) => {
  const base = (value || "?").split("@")[0].replace(/[._-]+/g, " ").trim();
  return base.split(" ").filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "?";
};

const when = (value) => (value ? new Date(value).toLocaleString("en-ZA", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

const formatValue = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return text.length > 180 ? `${text.slice(0, 180)}…` : text;
};

const describe = (entry) => {
  if (entry.action === "INSERT") return "Record created";
  if (entry.action === "DELETE") return "Record deleted";
  const keys = Object.keys(entry.changes || {});
  if (!keys.length) return "Record updated";
  return `Changed ${keys.slice(0, 3).join(", ")}${keys.length > 3 ? ` +${keys.length - 3}` : ""}`;
};

const entryFields = (entry) => {
  if (entry.action === "UPDATE") {
    return Object.entries(entry.changes || {}).map(([field, change]) => ({ field, from: change?.old, to: change?.new }));
  }
  return Object.entries(entry.changes || {}).map(([field, value]) => ({ field, from: undefined, to: value }));
};

export default function AuditLog() {
  const [user, setUser] = useState(undefined);
  const [entries, setEntries] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [action, setAction] = useState("all");
  const [table, setTable] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const loadRef = useRef(null);

  useEffect(() => {
    api.auth.me().then(setUser).catch(() => setUser(null));
  }, []);

  // Typing settles before the query runs.
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [term, action, table]);

  const isAdmin = isAdminUser(user);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    let alive = true;
    const run = async () => {
      setLoading(true);
      setError("");
      try {
        const { rows, count } = await api.entities.AuditLog.search({
          term,
          match: { action: action === "all" ? undefined : action, table_name: table === "all" ? undefined : table },
          // Only actions taken by a signed-in person; rows written by the
          // database triggers and edge functions have no actor. Notifications
          // and device subscriptions are created by the app itself, so they are
          // bookkeeping rather than something a person did.
          notNull: ["actor_id"],
          exclude: { table_name: ["notifications", "push_subscriptions"] },
          sort: "-created_at",
          limit: PAGE_SIZE,
          skip: (page - 1) * PAGE_SIZE,
        });
        if (!alive) return;
        setEntries(rows);
        setTotal(count);
      } catch (err) {
        if (alive) setError(err.message || "Could not load the audit log");
      } finally {
        if (alive) setLoading(false);
      }
    };
    loadRef.current = run;
    run();
    return () => { alive = false; };
  }, [isAdmin, term, action, table, page]);

  // New entries land in the log live, without a reload.
  useEffect(() => {
    if (!isAdmin) return undefined;
    return api.entities.AuditLog.subscribe(() => loadRef.current?.());
  }, [isAdmin]);

  const removeEntry = async (id) => {
    if (!window.confirm("Delete this log entry?")) return;
    setDeletingId(id);
    setError("");
    try {
      await api.entities.AuditLog.delete(id);
      setEntries((prev) => prev.filter((entry) => entry.id !== id));
      setTotal((count) => Math.max(0, count - 1));
      if (entries.length === 1 && page > 1) setPage(page - 1);
    } catch (err) {
      setError(err.message || "Could not delete that entry");
    } finally {
      setDeletingId(null);
    }
  };

  const clearAll = async () => {
    setClearing(true);
    setError("");
    try {
      // Delete in pages; the loop also covers logs larger than one request.
      for (let batch = 0; batch < 200; batch += 1) {
        const rows = await api.entities.AuditLog.list("-created_at", 200);
        if (!rows.length) break;
        await api.entities.AuditLog.deleteMany(rows.map((row) => row.id));
        if (rows.length < 200) break;
      }
      setConfirmClear(false);
      setEntries([]);
      setTotal(0);
      if (page === 1) loadRef.current?.();
      else setPage(1);
    } catch (err) {
      setError(err.message || "Could not clear the audit log");
    } finally {
      setClearing(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  if (user === undefined) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
        <div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <GlassCard style={{ maxWidth: 520, margin: "40px auto", textAlign: "center" }}>
        <div className="km-icon-btn" style={{ margin: "0 auto 12px" }}>🔒</div>
        <div style={{ fontSize: 16, fontWeight: 600, color: "var(--ink)" }}>Admins only</div>
        <div className="km-sub" style={{ marginTop: 6 }}>The audit log is only available to administrators.</div>
      </GlassCard>
    );
  }

  return (
    <div>
      <div className="km-hero">
        <div>
          <h1 className="km-h1">Audit Log</h1>
          <div className="km-sub">{total.toLocaleString()} action{total === 1 ? "" : "s"} recorded across the CRM</div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button className="km-btn-secondary" onClick={() => loadRef.current?.()} disabled={loading}>
            <RefreshCw style={{ width: 15, height: 15 }} /> Refresh
          </button>
          <button className="km-btn-secondary" onClick={() => setConfirmClear(true)} disabled={!total || clearing}>
            <Trash2 style={{ width: 15, height: 15 }} /> Clear log
          </button>
        </div>
      </div>

      <GlassCard style={{ marginBottom: 14 }}>
        <div className="km-chip-scroll" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className={`km-chip ${action === "all" ? "active" : ""}`} onClick={() => setAction("all")}>All actions</span>
          {Object.entries(ACTION_META).map(([value, meta]) => (
            <span key={value} className={`km-chip ${action === value ? "active" : ""}`} onClick={() => setAction(value)}>{meta.label}</span>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
            <Search style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, color: "var(--mut)" }} />
            <Input
              placeholder="Search by person, record or table…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              style={{ paddingLeft: 36, background: "var(--glass)", border: "1px solid var(--glass-border)", borderRadius: 30, height: 40 }}
            />
          </div>
          <Select value={table} onValueChange={setTable}>
            <SelectTrigger style={{ width: 200, background: "var(--glass)", border: "1px solid var(--glass-border)", borderRadius: 30, height: 40 }}>
              <SelectValue placeholder="All records" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All records</SelectItem>
              {Object.entries(TABLE_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </GlassCard>

      <GlassCard>
        <div className="km-card-header">
          <div>
            Activity
            {total > 0 && (
              <div style={{ fontSize: 11, color: "var(--mut)", fontWeight: 400 }}>
                Showing {from}–{to} of {total.toLocaleString()}
              </div>
            )}
          </div>
        </div>

        {error && (
          <div style={{ fontSize: 12.5, color: "#f87171", padding: "8px 0" }}>{error}</div>
        )}

        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
            <div className="w-7 h-7 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" />
          </div>
        ) : entries.length === 0 ? (
          <EmptyState
            icon={<History style={{ width: 22, height: 22 }} />}
            message={term || action !== "all" || table !== "all" ? "No actions match these filters." : "No user actions logged yet."}
          />
        ) : (
          <div className="km-table-wrap">
            <table className="km-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>Record</th>
                  <th style={{ textAlign: "right" }}>Manage</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const meta = ACTION_META[entry.action] || { label: entry.action, color: "var(--mut)", bg: "var(--glass)" };
                  const expanded = expandedId === entry.id;
                  return (
                    <Fragment key={entry.id}>
                      <tr
                        onClick={() => setExpandedId(expanded ? null : entry.id)}
                        style={{ cursor: "pointer" }}
                        aria-expanded={expanded}
                      >
                        <td title={when(entry.created_at)} style={{ color: "var(--mut)" }}>{when(entry.created_at)}</td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span
                              style={{
                                width: 26, height: 26, borderRadius: "50%", flexShrink: 0,
                                display: "inline-flex", alignItems: "center", justifyContent: "center",
                                fontSize: 10.5, fontWeight: 700, color: "#1a1300",
                                background: "linear-gradient(135deg, var(--gold-light), var(--gold-deep))",
                              }}
                            >
                              {initialsOf(entry.actor_email)}
                            </span>
                            <span style={{ color: "var(--ink)", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{entry.actor_email || "System"}</span>
                          </div>
                        </td>
                          <td>
                            <span style={{ padding: "3px 9px", borderRadius: 20, fontSize: 11, fontWeight: 600, color: meta.color, background: meta.bg }}>
                              {meta.label}
                            </span>
                          </td>
                          <td style={{ whiteSpace: "normal" }}>
                            <b style={{ color: "var(--ink)" }}>{tableLabel(entry.table_name)}</b>
                            {entry.record_label && <span style={{ color: "var(--mut)" }}> · {entry.record_label}</span>}
                            <div style={{ fontSize: 11, color: "var(--mut)", marginTop: 2 }}>{describe(entry)}</div>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <button
                              className="km-icon-btn"
                              title="Delete this entry"
                              aria-label="Delete this entry"
                              onClick={(event) => { event.stopPropagation(); removeEntry(entry.id); }}
                              disabled={deletingId === entry.id}
                              style={{ cursor: "pointer" }}
                            >
                              <Trash2 style={{ width: 15, height: 15 }} />
                            </button>
                          </td>
                        </tr>
                        {expanded && (
                          <tr>
                            <td colSpan={5} style={{ whiteSpace: "normal", background: "var(--glass)" }}>
                              <div style={{ display: "grid", gap: 6, padding: "4px 0 10px" }}>
                                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                                  <div style={{ fontSize: 11.5, color: "var(--mut)" }}>{entry.record_id ? `Record id: ${entry.record_id}` : "No record id"}</div>
                                  <button
                                    className="km-btn-secondary"
                                    onClick={(event) => { event.stopPropagation(); removeEntry(entry.id); }}
                                    disabled={deletingId === entry.id}
                                  >
                                    <Trash2 style={{ width: 14, height: 14 }} /> Delete entry
                                  </button>
                                </div>
                                {entryFields(entry).length === 0 ? (
                                  <div style={{ fontSize: 12, color: "var(--mut)" }}>No field details recorded.</div>
                                ) : entryFields(entry).map(({ field, from: before, to: after }) => (
                                  <div key={field} style={{ display: "grid", gridTemplateColumns: "160px 1fr", gap: 10, fontSize: 12 }}>
                                    <span style={{ color: "var(--mut)", fontWeight: 500 }}>{field}</span>
                                    {before !== undefined ? (
                                      <span style={{ wordBreak: "break-word" }}>
                                        <span style={{ color: "#f87171", textDecoration: "line-through" }}>{formatValue(before)}</span>
                                        <span style={{ color: "var(--mut)" }}> → </span>
                                        <span style={{ color: "#4ade80" }}>{formatValue(after)}</span>
                                      </span>
                                    ) : (
                                      <span style={{ wordBreak: "break-word", color: "var(--ink)" }}>{formatValue(after)}</span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  </tbody>
                </table>
              </div>
            )}

        {entries.length > 0 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            from={from}
            to={to}
            total={total}
            itemLabel="actions"
          />
        )}
      </GlassCard>

      <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear the audit log?</DialogTitle>
          </DialogHeader>
          <p style={{ fontSize: 13, color: "var(--mut)" }}>
            This permanently deletes all {total.toLocaleString()} logged action{total === 1 ? "" : "s"}. New actions will keep being recorded.
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
            <Button variant="outline" className="flex-1" onClick={() => setConfirmClear(false)} disabled={clearing}>Cancel</Button>
            <Button className="flex-1 bg-red-600 hover:bg-red-700 text-white" onClick={clearAll} disabled={clearing}>
              {clearing ? <Loader2 className="w-4 h-4 animate-spin" /> : "Clear log"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
