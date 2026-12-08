import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/api/supabaseClient";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import GlassCard from "@/components/premium/GlassCard";
import EmptyState from "@/components/premium/EmptyState";
import FileSection from "@/components/autotrader/FileSection";
import CommentSection from "@/components/autotrader/CommentSection";
import {
  AUTOTRADER_MAX_BYTES,
  autotraderSignedUrls,
  downloadAutoTraderFiles,
  makeAutoTraderThumb,
  removeAutoTraderFiles,
  uploadAutoTraderFile,
  uploadAutoTraderThumb,
} from "@/lib/autotraderFiles";
import { Camera, Check, ClipboardList, Copy, FileText, Loader2, Pencil, Plus, Save, ScrollText, Search, Sparkles, Trash2, UploadCloud, X } from "lucide-react";

const SECTIONS = [
  { key: "photos", title: "Edited photos", hint: "The edited set you send to Auto Trader — JPG or PNG", icon: Camera, accept: "image/*", variant: "photos" },
  { key: "detailing", title: "Detailing photos", hint: "Before and after shots from the detailing bay — JPG or PNG", icon: Sparkles, accept: "image/*", variant: "photos" },
  { key: "invoices", title: "Invoices", hint: "Purchase or workshop invoice — image or PDF", icon: FileText, accept: "image/*,application/pdf", variant: "documents" },
  { key: "reports", title: "Reports", hint: "Inspection, history or roadworthy report — image or PDF", icon: ScrollText, accept: "image/*,application/pdf", variant: "documents" },
];

// Sections that decide whether a vehicle is ready to send to Auto Trader.
// Detailing photos are extra, so they never count towards that progress.
const REQUIRED_KEYS = ["photos", "invoices", "reports"];

const STATUS_OPTIONS = ["In progress", "Ready", "Uploaded"];
const statusOf = (row) => row?.status || STATUS_OPTIONS[0];
const statusClass = (status) => status.toLowerCase().replace(/\s+/g, "-");

const BLANK = { photos: [], detailing: [], invoices: [], reports: [], specs: "" };

export default function AutoTrader() {
  const { toast } = useToast();
  const [records, setRecords] = useState([]);
  const [vehicles, setVehicles] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [nameDraft, setNameDraft] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(null);
  const [urls, setUrls] = useState({});
  const [specsDraft, setSpecsDraft] = useState("");
  const [savingSpecs, setSavingSpecs] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameEditDraft, setNameEditDraft] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removing, setRemoving] = useState(false);
  const detailRef = useRef(null);
  // Uploads finish out of order, so writes always start from the newest record.
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const backfilled = useRef(new Set());
  const latestRecord = (id) => recordsRef.current.find((row) => row.id === id) || null;

  // Uploads are keyed by the vehicle name the user types in.
  const nameOf = (row) => row?.vehicle_name?.trim() || vehicles[row?.vehicle_id]?.title || "Untitled vehicle";

  const metaOf = (row) => {
    const vehicle = vehicles[row?.vehicle_id];
    if (vehicle) {
      return [vehicle.stock_no && `Stock ${vehicle.stock_no}`, vehicle.stand, vehicle.colour, vehicle.registration].filter(Boolean).join(" · ") || "No stock details yet";
    }
    return `Added ${new Date(row?.created_date || Date.now()).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })}`;
  };

  // Reminders for uploads that are still missing paperwork land in the
  // notification bar; the database keeps them in sync with the saved files.
  const syncReminders = () => api.rpc("sync_autotrader_reminders").catch(() => {});

  // On phones the list sits above the panel, so bring the files into view.
  const selectRecord = (id) => {
    setSelectedId(id);
    setEditingName(false);
    setConfirmDelete(false);
    if (window.innerWidth <= 900) detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const startRename = () => {
    if (!selected) return;
    setNameEditDraft(nameOf(selected));
    setConfirmDelete(false);
    setEditingName(true);
  };

  const saveRename = async () => {
    const next = nameEditDraft.trim();
    if (!selected || !next || savingName) return;
    const clash = records.some((row) => row.id !== selected.id && nameOf(row).toLowerCase() === next.toLowerCase());
    if (clash) {
      toast({ title: "That name is already used", description: "Open the existing upload or type a different name.", variant: "destructive" });
      return;
    }
    setSavingName(true);
    try {
      const saved = await api.entities.AutoTraderUpload.update(selected.id, {
        vehicle_name: next,
        updated_date: new Date().toISOString(),
      });
      setRecords((prev) => prev.map((row) => (row.id === saved.id ? saved : row)));
      setEditingName(false);
      toast({ title: "Vehicle renamed", description: next });
      syncReminders();
    } catch (err) {
      toast({ title: "Could not rename vehicle", description: err.message, variant: "destructive" });
    } finally {
      setSavingName(false);
    }
  };

  // Removes the upload, its stored files and its reminders.
  const removeRecord = async () => {
    if (!selected || removing) return;
    setRemoving(true);
    try {
      const files = SECTIONS.flatMap((section) => (selected[section.key] || []).flatMap((file) => (file.thumb ? [file.path, file.thumb] : [file.path])));
      if (files.length) await removeAutoTraderFiles(files);
      await api.entities.AutoTraderUpload.delete(selected.id);
      const rest = records.filter((row) => row.id !== selected.id);
      setRecords(rest);
      setSelectedId(rest[0]?.id ?? null);
      setConfirmDelete(false);
      toast({ title: "Vehicle removed", description: nameOf(selected) });
      syncReminders();
    } catch (err) {
      toast({ title: "Could not remove vehicle", description: err.message, variant: "destructive" });
    } finally {
      setRemoving(false);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const [uploadRows, vehicleRows] = await Promise.all([
          api.entities.AutoTraderUpload.listAll("-updated_date"),
          api.entities.Vehicle.listAll(),
        ]);
        setVehicles(Object.fromEntries(vehicleRows.map((row) => [row.id, row])));
        setRecords(uploadRows);
        setSelectedId(uploadRows[0]?.id ?? null);
        syncReminders();
      } catch (err) {
        toast({ title: "Could not load Auto Trader uploads", description: err.message, variant: "destructive" });
      } finally {
        setLoading(false);
      }
    })();
  }, [toast]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return records;
    return records.filter((row) => {
      const vehicle = vehicles[row.vehicle_id];
      return [nameOf(row), row.vehicle_name, vehicle?.make, vehicle?.model, vehicle?.stock_no]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, vehicles, search]);

  const selected = records.find((row) => row.id === selectedId) || null;
  const data = selected ? { ...BLANK, ...selected } : BLANK;
  const done = REQUIRED_KEYS.filter((key) => (data[key] || []).length > 0).length + (data.specs?.trim() ? 1 : 0);

  const paths = useMemo(
    () => SECTIONS.flatMap((section) => (data[section.key] || []).flatMap((file) => (file.thumb ? [file.path, file.thumb] : [file.path]))),
    [data],
  );
  const pathKey = paths.join("|");

  // Signed URLs expire, so refresh them whenever the selected vehicle's files change.
  useEffect(() => {
    let alive = true;
    if (!paths.length) {
      setUrls({});
      return () => { alive = false; };
    }
    autotraderSignedUrls(paths)
      .then((map) => { if (alive) setUrls(map); })
      .catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathKey]);

  // Only a different vehicle resets the draft — a background save must never
  // wipe text that is being typed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setSpecsDraft(selected?.specs || ""); }, [selectedId]);

  // Photos saved before tile copies existed get one made in the background, so
  // the grid stops downloading full-size images for every tile.
  useEffect(() => {
    if (!selected) return;
    const missing = (selected.photos || []).filter((file) => !file.thumb && urls[file.path] && !backfilled.current.has(file.path));
    if (!missing.length) return;
    missing.forEach((file) => backfilled.current.add(file.path));
    (async () => {
      const made = new Map();
      for (const file of missing) {
        try {
          const response = await fetch(urls[file.path]);
          if (!response.ok) continue;
          const thumb = await makeAutoTraderThumb(await response.blob());
          if (thumb) made.set(file.path, await uploadAutoTraderThumb(selected.id, thumb));
        } catch {
          // No tile copy — the grid keeps showing the original.
        }
      }
      const current = latestRecord(selected.id);
      if (!made.size || !current) return;
      await saveRecord({
        photos: (current.photos || []).map((file) => (made.has(file.path) ? { ...file, thumb: made.get(file.path) } : file)),
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, urls]);

  // Typing a name opens that upload, or starts a new one for it.
  const openVehicle = async () => {
    const typed = nameDraft.trim();
    if (!typed || creating) return;
    const existing = records.find((row) => nameOf(row).toLowerCase() === typed.toLowerCase());
    if (existing) {
      setNameDraft("");
      selectRecord(existing.id);
      return;
    }
    setCreating(true);
    try {
      const created = await api.entities.AutoTraderUpload.create({
        vehicle_name: typed,
        photos: [],
        invoices: [],
        reports: [],
        specs: "",
      });
      setRecords((prev) => [created, ...prev]);
      setNameDraft("");
      selectRecord(created.id);
      toast({ title: "Vehicle added", description: `${typed} — now add its Auto Trader files` });
      syncReminders();
    } catch (err) {
      toast({ title: "Could not add vehicle", description: err.message, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  // Only the changed fields are written, so a slow upload can never overwrite
  // specs (or another section) saved while it was in flight.
  const saveRecord = async (patch) => {
    if (!selectedId) return null;
    const saved = await api.entities.AutoTraderUpload.update(selectedId, {
      ...patch,
      updated_date: new Date().toISOString(),
    });
    setRecords((prev) => prev.map((row) => (row.id === saved.id ? saved : row)));
    return saved;
  };

  // The status is saved straight away so the list pill follows along.
  const changeStatus = async (event) => {
    const next = event.target.value;
    if (!selected || savingStatus || next === statusOf(selected)) return;
    setSavingStatus(true);
    try {
      await saveRecord({ status: next });
      toast({ title: "Status updated", description: `${nameOf(selected)} — ${next}` });
    } catch (err) {
      toast({ title: "Could not update status", description: err.message, variant: "destructive" });
    } finally {
      setSavingStatus(false);
    }
  };

  const handleUpload = async (kind, files) => {
    if (!selected) return;
    setBusy(kind);
    try {
      const oversized = files.find((file) => file.size > AUTOTRADER_MAX_BYTES);
      if (oversized) throw new Error(`${oversized.name} is larger than 20 MB.`);
      // Three at a time keeps a batch of big photos moving without flooding the connection.
      const added = [];
      const queue = [...files];
      await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
        while (queue.length) added.push(await uploadAutoTraderFile(selected.id, kind, queue.shift()));
      }));
      const current = latestRecord(selected.id);
      await saveRecord({ [kind]: [...(current?.[kind] || []), ...added] });
      const fresh = await autotraderSignedUrls(added.flatMap((file) => (file.thumb ? [file.path, file.thumb] : [file.path])));
      setUrls((prev) => ({ ...prev, ...fresh }));
      toast({ title: `${added.length} ${added.length === 1 ? "file" : "files"} added`, description: nameOf(selected) });
      syncReminders();
    } catch (err) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const handleRemove = async (kind, file) => {
    if (!selected) return;
    setBusy(kind);
    try {
      await removeAutoTraderFiles([file.path, file.thumb].filter(Boolean));
      const current = latestRecord(selected.id);
      await saveRecord({ [kind]: (current?.[kind] || []).filter((item) => item.path !== file.path) });
      toast({ title: "File removed", description: file.name });
      syncReminders();
    } catch (err) {
      toast({ title: "Could not remove file", description: err.message, variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadAll = async (kind) => {
    const files = data[kind] || [];
    if (!selected || !files.length) return;
    setBusy(kind);
    try {
      const count = await downloadAutoTraderFiles(files);
      toast({ title: `${count} ${count === 1 ? "file" : "files"} downloaded`, description: nameOf(selected) });
    } catch (err) {
      toast({ title: "Download failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const copySpecs = async () => {
    if (!specsDraft.trim()) return;
    try {
      await navigator.clipboard.writeText(specsDraft);
      toast({ title: "Specs copied", description: nameOf(selected) });
    } catch {
      // Clipboard API is blocked in some embedded/preview frames.
      const area = document.createElement("textarea");
      area.value = specsDraft;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const copied = document.execCommand("copy");
      area.remove();
      toast(copied
        ? { title: "Specs copied", description: nameOf(selected) }
        : { title: "Could not copy specs", description: "Select the text and copy it manually.", variant: "destructive" });
    }
  };

  const saveSpecs = async () => {
    if (!selected) return;
    setSavingSpecs(true);
    try {
      await saveRecord({ specs: specsDraft });
      toast({ title: "Specs saved", description: nameOf(selected) });
      syncReminders();
    } catch (err) {
      toast({ title: "Could not save specs", description: err.message, variant: "destructive" });
    } finally {
      setSavingSpecs(false);
    }
  };

  if (loading) {
    return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400 }}><div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" /></div>;
  }

  return (
    <div>
      <div className="km-hero">
        <div>
          <h1 className="km-h1">Auto Trader Uploads</h1>
          <div className="km-sub">
            {records.length} vehicles · {records.filter((row) => {
              const filled = ["photos", "invoices", "reports"].filter((key) => (row[key] || []).length > 0).length;
              return filled + (row.specs?.trim() ? 1 : 0) === 4;
            }).length} ready to upload
          </div>
        </div>
      </div>

      <div className="at-layout">
        <GlassCard className="at-list">
          <div className="at-list-head">
            <div className="at-list-title">Auto Trader uploads <span>{filtered.length}</span></div>
            <div className="at-new">
              <Input
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") openVehicle(); }}
                placeholder="Type the vehicle name…"
                aria-label="Vehicle name"
              />
              <button type="button" className="km-btn-primary at-add" onClick={openVehicle} disabled={!nameDraft.trim() || creating}>
                {creating ? <Loader2 className="at-spin" /> : <Plus />} Add
              </button>
            </div>
            <div className="at-search">
              <Search />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search saved uploads…" />
            </div>
          </div>
          <div className="at-vehicles">
            {filtered.map((row) => {
              const filled = ["photos", "invoices", "reports"].filter((key) => (row[key] || []).length > 0).length + (row.specs?.trim() ? 1 : 0);
              return (
                <button
                  key={row.id}
                  type="button"
                  className={`at-vehicle ${row.id === selectedId ? "active" : ""}`}
                  onClick={() => selectRecord(row.id)}
                >
                  <div className="at-vehicle-main">
                    <span className="at-vehicle-title">{nameOf(row)}</span>
                    <span className="at-vehicle-meta">{metaOf(row)}</span>
                  </div>
                  <span className={`at-status ${statusClass(statusOf(row))}`}>{statusOf(row)}</span>
                  <span className={`at-progress ${filled === 4 ? "done" : ""}`}>{filled === 4 ? <Check /> : `${filled}/4`}</span>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="at-list-empty">
                {records.length === 0 ? "Type a vehicle name above to start its Auto Trader uploads." : "No uploads match that search."}
              </div>
            )}
          </div>
        </GlassCard>

        <div className="at-detail" ref={detailRef}>
          {!selected ? (
            <EmptyState icon={<UploadCloud style={{ width: 20, height: 20, strokeWidth: 1.6 }} />} message="Type a vehicle name to add its Auto Trader files." />
          ) : (
            <>
              <GlassCard className="at-head">
                <div className="at-head-main">
                  {editingName ? (
                    <div className="at-rename">
                      <Input
                        value={nameEditDraft}
                        onChange={(event) => setNameEditDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") saveRename();
                          if (event.key === "Escape") setEditingName(false);
                        }}
                        placeholder="Vehicle name"
                        aria-label="Vehicle name"
                        autoFocus
                      />
                      <button type="button" className="km-btn-primary at-add" onClick={saveRename} disabled={savingName || !nameEditDraft.trim()}>
                        {savingName ? <Loader2 className="at-spin" /> : <Save />} Save
                      </button>
                      <button type="button" className="km-icon-btn" onClick={() => setEditingName(false)} aria-label="Cancel rename">
                        <X />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="at-head-title">{nameOf(selected)}</div>
                      <div className="at-head-meta">{metaOf(selected)}</div>
                    </>
                  )}
                </div>
                {!editingName && (
                <div className="at-head-actions">
                  <select
                    className={`at-status-select ${statusClass(statusOf(selected))}`}
                    value={statusOf(selected)}
                    onChange={changeStatus}
                    disabled={savingStatus}
                    aria-label="Vehicle status"
                    title="Vehicle status"
                  >
                    {STATUS_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                  <span className={`at-ready ${done === 4 ? "on" : ""}`}>{done === 4 ? "Ready to upload" : `${done} of 4 complete`}</span>
                  {confirmDelete ? (
                    <div className="at-confirm">
                      <span>Remove vehicle and files?</span>
                      <button type="button" className="at-confirm-yes" onClick={removeRecord} disabled={removing}>
                        {removing ? <Loader2 className="at-spin" /> : <Trash2 />} Remove
                      </button>
                      <button type="button" className="at-confirm-no" onClick={() => setConfirmDelete(false)}>Keep</button>
                    </div>
                  ) : (
                    <>
                      <button type="button" className="km-icon-btn" onClick={startRename} title="Rename vehicle" aria-label="Rename vehicle">
                        <Pencil />
                      </button>
                      <button
                        type="button"
                        className="km-icon-btn at-icon-danger"
                        onClick={() => { setEditingName(false); setConfirmDelete(true); }}
                        title="Remove vehicle"
                        aria-label="Remove vehicle"
                      >
                        <Trash2 />
                      </button>
                    </>
                  )}
                </div>
                )}
              </GlassCard>

              {SECTIONS.map((section) => (
                <FileSection
                  key={section.key}
                  title={section.title}
                  hint={section.hint}
                  icon={section.icon}
                  accept={section.accept}
                  variant={section.variant}
                  files={data[section.key] || []}
                  urls={urls}
                  busy={busy === section.key}
                  onUpload={(files) => handleUpload(section.key, files)}
                  onRemove={(file) => handleRemove(section.key, file)}
                  onDownloadAll={() => handleDownloadAll(section.key)}
                />
              ))}

              <GlassCard>
                <div className="at-section-head">
                  <span className="at-section-icon"><ClipboardList /></span>
                  <div className="at-section-body">
                    <div className="at-section-title">Specs</div>
                    <div className="at-section-hint">Plain text — engine, gearbox, extras, anything Auto Trader asks for</div>
                  </div>
                  <button type="button" className="km-btn-secondary at-add" onClick={copySpecs} disabled={!specsDraft.trim()}>
                    <Copy /> Copy
                  </button>
                  <button
                    type="button"
                    className="km-btn-primary at-add"
                    onClick={saveSpecs}
                    disabled={savingSpecs || specsDraft === (data.specs || "")}
                  >
                    {savingSpecs ? <Loader2 className="at-spin" /> : <Save />} Save
                  </button>
                </div>
                <textarea
                  className="at-specs"
                  rows={6}
                  value={specsDraft}
                  onChange={(event) => setSpecsDraft(event.target.value)}
                  placeholder="e.g. 2.8 GD-6 4x4, 6-speed manual, 120 000 km, full service history…"
                />
              </GlassCard>

              <CommentSection uploadId={selected.id} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
