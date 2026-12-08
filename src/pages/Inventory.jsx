import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/supabaseClient";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Car, ChevronRight, ChevronDown, Plus, Download, Upload, AlertTriangle, FileSpreadsheet, FileText } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/use-toast";
import GlassCard from "@/components/premium/GlassCard";
import EmptyState from "@/components/premium/EmptyState";
import VehicleImage from "@/components/VehicleImage";
import VehicleFormDialog from "@/components/vehicles/VehicleFormDialog";
import VehicleImportDialog from "@/components/vehicles/VehicleImportDialog";
import VehicleStatusPill from "@/components/vehicles/VehicleStatusPill";
import StockSummary from "@/components/vehicles/StockSummary";
import Pagination from "@/components/premium/Pagination";
import { STANDS, STATUSES, formatVehiclePrice } from "@/lib/vehicleOptions";
import { stockSummary } from "@/lib/vehicleStock";
import { downloadVehicleWorkbook } from "@/lib/vehicleWorkbook";
import { downloadVehicleReportPdf } from "@/lib/vehicleReportPdf";

const PAGE_SIZE = 100;

export default function Inventory() {
  const { toast } = useToast();
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterStand, setFilterStand] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [exporting, setExporting] = useState(null);
  const [page, setPage] = useState(1);

  const runExport = async (format) => {
    setExporting(format);
    try {
      if (format === "pdf") await downloadVehicleReportPdf(vehicles);
      else await downloadVehicleWorkbook(vehicles);
      toast({ title: format === "pdf" ? "PDF report downloaded" : "Excel register downloaded" });
    } catch (err) {
      toast({ title: "Export failed", description: err?.message || "Could not build the export file.", variant: "destructive" });
    } finally {
      setExporting(null);
    }
  };

  const loadVehicles = async () => {
    const data = await api.entities.Vehicle.listAll("-created_date");
    setVehicles(data);
  };

  useEffect(() => {
    loadVehicles().finally(() => setLoading(false));
  }, []);

  const summary = stockSummary(vehicles);

  const filteredVehicles = vehicles.filter(v => {
    const ms = v.title?.toLowerCase().includes(search.toLowerCase()) || v.make?.toLowerCase().includes(search.toLowerCase()) || v.model?.toLowerCase().includes(search.toLowerCase());
    const mst = filterStatus === "all" || v.status === filterStatus;
    const msp = filterStand === "all" || v.stand === filterStand;
    const msi = !onlyIssues || (summary.issuesById.get(v.id) || []).length > 0;
    return ms && mst && msp && msi;
  });

  const totalPages = Math.max(1, Math.ceil(filteredVehicles.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedVehicles = filteredVehicles.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [search, filterStatus, filterStand, onlyIssues]);

  if (loading) return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400 }}><div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" /></div>;

  return (
    <div>
      <div className="km-hero">
        <div>
          <h1 className="km-h1">Inventory</h1>
          <div className="km-sub">{vehicles.length} vehicles · {vehicles.filter(v => v.status === "Available").length} available</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="km-btn-secondary" disabled={!!exporting}>
                <Download style={{ width: 16, height: 16 }} /> {exporting ? "Exporting…" : "Export"}
                <ChevronDown style={{ width: 14, height: 14 }} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel style={{ fontSize: 11, color: "var(--mut)", fontWeight: 400 }}>Download inventory</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => runExport("excel")} style={{ cursor: "pointer", alignItems: "flex-start", gap: 10 }}>
                <FileSpreadsheet style={{ width: 16, height: 16, marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontWeight: 600 }}>Excel register (.xlsx)</div>
                  <div style={{ fontSize: 11, color: "var(--mut)" }}>Full stock register with every vehicle and column</div>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => runExport("pdf")} style={{ cursor: "pointer", alignItems: "flex-start", gap: 10 }}>
                <FileText style={{ width: 16, height: 16, marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontWeight: 600 }}>PDF report (.pdf)</div>
                  <div style={{ fontSize: 11, color: "var(--mut)" }}>Branded summary and full vehicle register</div>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button className="km-btn-secondary" onClick={() => setShowImport(true)}>
            <Upload style={{ width: 16, height: 16 }} /> Import
          </button>
          <button className="km-btn-primary" onClick={() => setShowForm(true)}>
            <Plus style={{ width: 16, height: 16 }} /> Add Vehicle
          </button>
        </div>
      </div>

      <StockSummary summary={summary} />

      {/* Filters */}
      <GlassCard style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className={`km-chip ${filterStatus === "all" ? "active" : ""}`} onClick={() => setFilterStatus("all")}>All · {vehicles.length}</span>
          {STATUSES.map(s => <span key={s} className={`km-chip ${filterStatus === s ? "active" : ""}`} onClick={() => setFilterStatus(s)}>{s}</span>)}
          <span className={`km-chip ${onlyIssues ? "active" : ""}`} onClick={() => setOnlyIssues((value) => !value)}>Needs attention · {summary.attention}</span>
          <div style={{ position: "relative", flex: 1, minWidth: 180, marginLeft: "auto" }}>
            <Search style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, color: "var(--mut)" }} />
            <Input placeholder="Search by make, model, or title…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ paddingLeft: 36, background: "var(--glass)", border: "1px solid var(--glass-border)", borderRadius: 30, height: 40 }} />
          </div>
          <Select value={filterStand} onValueChange={setFilterStand}>
            <SelectTrigger style={{ width: 140, background: "var(--glass)", border: "1px solid var(--glass-border)", borderRadius: 30, height: 40 }}><SelectValue placeholder="Stand" /></SelectTrigger>
            <SelectContent><SelectItem value="all">All Stands</SelectItem>{STANDS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </GlassCard>

      {/* Inventory grid — cards open the internal detail page, never the website */}
      <div className="km-vehicle-grid">
        {pagedVehicles.map(vehicle => {
          const issues = summary.issuesById.get(vehicle.id) || [];
          return (
          <Link
            key={vehicle.id}
            to={`/Inventory/${vehicle.id}`}
            style={{ textDecoration: "none", color: "inherit", display: "block" }}
            className="group"
            aria-label={`View details for ${vehicle.title}`}
          >
            <GlassCard tight>
              <div style={{ aspectRatio: "16/10", borderRadius: 16, overflow: "hidden", position: "relative", background: "rgba(0,0,0,.05)" }}>
                {vehicle.images?.length > 0
                  ? <VehicleImage src={vehicle.images[0]} alt={vehicle.title} className="w-full h-full object-cover group-hover:opacity-80 transition-opacity" />
                  : <div className="w-full h-full flex items-center justify-center"><Car style={{ width: 48, height: 48, color: "var(--mut)", opacity: 0.3 }} /></div>}
                <div style={{ position: "absolute", top: 8, left: 8 }}>
                  <VehicleStatusPill status={vehicle.status} />
                </div>
                {issues.length > 0 && (
                  <div
                    title={issues.join(" · ")}
                    style={{
                      position: "absolute",
                      top: 8,
                      right: 8,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "4px 8px",
                      borderRadius: 999,
                      color: "var(--gold-light)",
                      background: "rgba(15,15,15,.55)",
                      border: "1px solid rgba(255,157,0,.35)",
                      backdropFilter: "blur(6px)",
                      WebkitBackdropFilter: "blur(6px)",
                      fontSize: 10,
                      fontWeight: 600,
                    }}
                  >
                    <AlertTriangle style={{ width: 12, height: 12 }} /> Check
                  </div>
                )}
              </div>
              <div style={{ paddingTop: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600, color: "var(--ink)", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={vehicle.title}>{vehicle.title}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "var(--gold-deep)", whiteSpace: "nowrap" }}>{formatVehiclePrice(vehicle.price)}</div>
                  </div>
                  <ChevronRight style={{ width: 18, height: 18, color: "var(--mut)", flexShrink: 0 }} />
                </div>
                <div style={{ fontSize: 12, color: "var(--mut)", marginTop: 8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {[vehicle.stock_no && `Stock: ${vehicle.stock_no}`, vehicle.stand && `Stand: ${vehicle.stand}`, vehicle.mileage && `${vehicle.mileage.toLocaleString()} km`].filter(Boolean).join(" · ")}
                </div>
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 8, rowGap: 2, marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--line)" }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: vehicle.uploaded_to_website ? "var(--gold)" : "var(--mut)", opacity: vehicle.uploaded_to_website ? 1 : 0.3 }} />
                  <span style={{ fontSize: 11, color: "var(--mut)", whiteSpace: "nowrap" }}>{vehicle.uploaded_to_website ? "On Website" : "Not Uploaded"}</span>
                  {vehicle.finance_available && <span style={{ fontSize: 11, color: "var(--gold-deep)", whiteSpace: "nowrap" }}>· Finance Available</span>}
                </div>
              </div>
            </GlassCard>
          </Link>
          );
        })}
      </div>

      {filteredVehicles.length === 0 && (
        <EmptyState icon={<Car style={{ width: 20, height: 20, strokeWidth: 1.6 }} />} message="No vehicles found. Try adjusting your search or filters." />
      )}

      <Pagination
        page={safePage}
        totalPages={totalPages}
        onPageChange={setPage}
        from={(safePage - 1) * PAGE_SIZE + 1}
        to={Math.min(safePage * PAGE_SIZE, filteredVehicles.length)}
        total={filteredVehicles.length}
        itemLabel="vehicles"
      />

      <VehicleFormDialog
        open={showForm}
        onOpenChange={setShowForm}
        onSaved={loadVehicles}
      />

      <VehicleImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onImported={loadVehicles}
      />
    </div>
  );
}
