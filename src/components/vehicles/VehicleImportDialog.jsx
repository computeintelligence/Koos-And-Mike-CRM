import { useEffect, useState } from "react";
import { api } from "@/api/supabaseClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Upload, AlertTriangle, CheckCircle2 } from "lucide-react";
import { parseVehicleWorkbook, buildVehicleTitle } from "@/lib/vehicleWorkbook";

export default function VehicleImportDialog({ open, onOpenChange, onImported }) {
  const [records, setRecords] = useState([]);
  const [errors, setErrors] = useState([]);
  const [fileName, setFileName] = useState("");
  const [existing, setExisting] = useState([]);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!open) return;
    setRecords([]);
    setErrors([]);
    setFileName("");
    setResult(null);
    setLoadingExisting(true);
    api.entities.Vehicle.listAll("-created_date")
      .then((data) => setExisting(data))
      .catch(() => setExisting([]))
      .finally(() => setLoadingExisting(false));
  }, [open]);

  const existingByStock = new Map(
    existing.filter((vehicle) => vehicle.stock_no).map((vehicle) => [String(vehicle.stock_no).trim().toLowerCase(), vehicle]),
  );
  const creates = records.filter((record) => !existingByStock.has(record.stock_no.toLowerCase()));
  const updates = records.filter((record) => existingByStock.has(record.stock_no.toLowerCase()));

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setReading(true);
    setResult(null);
    try {
      const parsed = await parseVehicleWorkbook(file);
      setRecords(parsed.records);
      setErrors(parsed.errors);
      setFileName(file.name);
    } catch (error) {
      setRecords([]);
      setErrors([error.message || "Could not read this file."]);
      setFileName(file.name);
    } finally {
      setReading(false);
      event.target.value = "";
    }
  };

  const handleImport = async () => {
    setImporting(true);
    setResult(null);
    try {
      const all = await api.entities.Vehicle.listAll("-created_date");
      const byStock = new Map(
        all.filter((vehicle) => vehicle.stock_no).map((vehicle) => [String(vehicle.stock_no).trim().toLowerCase(), vehicle]),
      );
      const toCreate = records.filter((record) => !byStock.has(record.stock_no.toLowerCase()));
      const toUpdate = records.filter((record) => byStock.has(record.stock_no.toLowerCase()));
      let created = 0;
      let updated = 0;

      if (toCreate.length) {
        const payloads = toCreate.map((record) => ({
          ...record,
          status: record.status || "Available",
          title: buildVehicleTitle(record),
          images: [],
        }));
        for (let i = 0; i < payloads.length; i += 100) {
          const chunk = payloads.slice(i, i + 100);
          await api.entities.Vehicle.bulkCreate(chunk);
          created += chunk.length;
        }
      }

      for (let i = 0; i < toUpdate.length; i += 10) {
        const batch = toUpdate.slice(i, i + 10);
        await Promise.all(batch.map((record) => {
          const target = byStock.get(record.stock_no.toLowerCase());
          const patch = Object.fromEntries(
            Object.entries(record).filter(([, value]) => value !== null && value !== undefined && value !== ""),
          );
          patch.stock_no = record.stock_no;
          return api.entities.Vehicle.update(target.id, patch);
        }));
        updated += batch.length;
      }

      setResult({ created, updated, skipped: errors.length });
      onImported?.();
    } catch (error) {
      setResult({ error: error.message || "Import failed." });
    } finally {
      setImporting(false);
    }
  };

  const close = (next) => {
    if (!next) {
      setRecords([]);
      setErrors([]);
      setFileName("");
      setResult(null);
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Import Stock Register</DialogTitle></DialogHeader>

        {result ? (
          <div className="space-y-4">
            {result.error ? (
              <div style={{ display: "flex", gap: 8, padding: 12, borderRadius: 12, background: "rgba(239,68,68,.12)", border: "1px solid rgba(239,68,68,.35)", color: "#fca5a5", fontSize: 13 }}>
                <AlertTriangle style={{ width: 16, height: 16, flexShrink: 0, marginTop: 2 }} /> {result.error}
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8, padding: 12, borderRadius: 12, background: "rgba(34,197,94,.12)", border: "1px solid rgba(34,197,94,.35)", color: "#86efac", fontSize: 13 }}>
                <CheckCircle2 style={{ width: 16, height: 16, flexShrink: 0, marginTop: 2 }} />
                <span>
                  Imported {result.created} new {result.created === 1 ? "vehicle" : "vehicles"} and updated {result.updated}.
                  {result.skipped > 0 ? ` ${result.skipped} ${result.skipped === 1 ? "row was" : "rows were"} skipped.` : ""}
                </span>
              </div>
            )}
            <Button className="w-full bg-amber-600 hover:bg-amber-700 text-black font-semibold" onClick={() => close(false)}>Done</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <p style={{ fontSize: 13, color: "var(--mut)", lineHeight: 1.55, margin: 0 }}>
              Upload the <b>Vehicle Register</b> sheet from the stock workbook. Vehicles are matched by Stock No.:
              new stock is added, existing stock is updated. Cost, VIN and registration stay admin-only.
            </p>

            <label className="w-full border-2 border-dashed border-amber-600/40 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:border-amber-500 transition-colors" style={{ padding: "26px 16px", opacity: loadingExisting ? 0.6 : 1 }}>
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFile} disabled={reading || loadingExisting} />
              {reading ? (
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-amber-500" />
              ) : (
                <>
                  <Upload className="w-6 h-6 text-amber-500/60" />
                  <span style={{ fontSize: 13, color: "var(--ink)", marginTop: 8, fontWeight: 600 }}>{fileName || "Choose a workbook (.xlsx)"}</span>
                  <span style={{ fontSize: 11, color: "var(--mut)", marginTop: 3 }}>{loadingExisting ? "Loading current stock…" : "Vehicle Register sheet, or any sheet with the same headers"}</span>
                </>
              )}
            </label>

            {fileName && !reading && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
                <span className="km-chip">{creates.length} new</span>
                <span className="km-chip">{updates.length} updates</span>
                {errors.length > 0 && <span className="km-chip" style={{ color: "#fca5a5" }}>{errors.length} skipped</span>}
              </div>
            )}

            {errors.length > 0 && (
              <div style={{ maxHeight: 120, overflowY: "auto", padding: 10, borderRadius: 10, background: "rgba(239,68,68,.08)", border: "1px solid rgba(239,68,68,.25)" }}>
                {errors.slice(0, 6).map((message) => (
                  <div key={message} style={{ fontSize: 11.5, color: "#fca5a5", lineHeight: 1.5 }}>· {message}</div>
                ))}
                {errors.length > 6 && <div style={{ fontSize: 11.5, color: "var(--mut)", marginTop: 4 }}>and {errors.length - 6} more…</div>}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => close(false)}>Cancel</Button>
              <Button
                type="button"
                className="flex-1 bg-amber-600 hover:bg-amber-700 text-black font-semibold"
                disabled={!records.length || importing || loadingExisting}
                onClick={handleImport}
              >
                {importing ? "Importing…" : `Import ${records.length || ""} ${records.length === 1 ? "vehicle" : "vehicles"}`.trim()}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
