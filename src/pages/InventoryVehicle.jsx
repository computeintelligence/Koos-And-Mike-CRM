import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "@/api/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, Car, Pencil, Upload, X } from "lucide-react";
import GlassCard from "@/components/premium/GlassCard";
import VehicleImage from "@/components/VehicleImage";
import VehicleStatusPill from "@/components/vehicles/VehicleStatusPill";
import VehicleStockFields from "@/components/vehicles/VehicleStockFields";
import { STANDS, STATUSES, formatVehiclePrice } from "@/lib/vehicleOptions";
import { emptyVehicleForm, toVehicleForm, toVehiclePayload } from "@/lib/vehicleForm";
import { daysInStock, estimatedGross, formatRand } from "@/lib/vehicleStock";
import { mapConcurrent, optimizeImageFile } from "@/lib/imageOptimize";

const DetailRow = ({ label, value }) => (
  <div style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
    <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--mut)" }}>{label}</div>
    <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", marginTop: 3 }}>{value || "—"}</div>
  </div>
);

export default function InventoryVehicle() {
  const { id } = useParams();
  const [vehicle, setVehicle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyVehicleForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    api.entities.Vehicle.get(id)
      .then((data) => { setVehicle(data); setForm(toVehicleForm(data)); })
      .catch(() => setError("This vehicle could not be found."))
      .finally(() => setLoading(false));
  }, [id]);

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      // Shrink each photo on the device and send three at a time, so a batch
      // finishes in a fraction of the old one-at-a-time, full-size upload.
      const uploaded = await mapConcurrent(files, 3, async (file) => {
        const optimized = await optimizeImageFile(file);
        const { file_url } = await api.integrations.Core.UploadFile({ file: optimized });
        return file_url;
      });
      setForm((current) => ({ ...current, images: [...current.images, ...uploaded] }));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };
  const removeImage = (index) => setForm((current) => ({ ...current, images: current.images.filter((_, i) => i !== index) }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = toVehiclePayload(form);
      const updated = await api.entities.Vehicle.update(id, payload);
      setVehicle(updated);
      setForm(toVehicleForm(updated));
      setActiveImage(0);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const backLink = (
    <Link to="/Inventory" className="km-chip" style={{ textDecoration: "none" }}>
      <ArrowLeft style={{ width: 16, height: 16 }} /> Back to Inventory
    </Link>
  );

  if (loading) return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400 }}><div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" /></div>;

  if (error || !vehicle) {
    return (
      <div>
        <div style={{ marginBottom: 14 }}>{backLink}</div>
        <GlassCard><div style={{ padding: 24, textAlign: "center", color: "var(--mut)" }}>{error || "This vehicle could not be found."}</div></GlassCard>
      </div>
    );
  }

  const images = editing ? form.images : (vehicle.images || []);
  const currentImage = images[activeImage] || images[0];

  return (
    <div>
      <div style={{ marginBottom: 14 }}>{backLink}</div>

      <div className="km-hero" style={{ marginTop: 0 }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="km-h1" style={{ fontSize: "clamp(22px, 3vw, 30px)" }}>{vehicle.title || `${vehicle.year || ""} ${vehicle.make || ""} ${vehicle.model || ""}`.trim()}</h1>
          <div className="km-sub" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <VehicleStatusPill status={vehicle.status} />
            <span style={{ color: "var(--gold-deep)", fontWeight: 700, fontSize: 16 }}>{formatVehiclePrice(vehicle.price)}</span>
            {vehicle.stock_no && <span>· Stock {vehicle.stock_no}</span>}
            {vehicle.stand && <span>· {vehicle.stand}</span>}
          </div>
        </div>
        {!editing && (
          <button className="km-btn-primary" onClick={() => { setForm(toVehicleForm(vehicle)); setEditing(true); }}>
            <Pencil style={{ width: 16, height: 16 }} /> Edit Vehicle
          </button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Photos */}
        <GlassCard className="lg:col-span-2">
          <div style={{ aspectRatio: "16/10", borderRadius: 14, overflow: "hidden", background: "rgba(0,0,0,.05)" }}>
            {currentImage
              ? <VehicleImage src={currentImage} alt={vehicle.title} className="w-full h-full object-cover" />
              : <div className="w-full h-full flex items-center justify-center"><Car style={{ width: 56, height: 56, color: "var(--mut)", opacity: 0.3 }} /></div>}
          </div>
          {images.length > 1 && (
            <div style={{ display: "flex", gap: 8, marginTop: 10, overflowX: "auto", paddingBottom: 2 }}>
              {images.map((img, index) => (
                <button
                  key={`${img}-${index}`}
                  type="button"
                  onClick={() => setActiveImage(index)}
                  style={{ width: 72, height: 54, flexShrink: 0, borderRadius: 8, overflow: "hidden", border: index === activeImage ? "2px solid var(--gold)" : "2px solid transparent", padding: 0, background: "none", cursor: "pointer" }}
                >
                  <VehicleImage src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {editing && (
            <div style={{ marginTop: 16 }}>
              <Label>Photos</Label>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {form.images.map((img, index) => (
                  <div key={`${img}-${index}`} className="relative aspect-square bg-slate-100 rounded-lg overflow-hidden">
                    <img src={img} alt="" className="w-full h-full object-cover" />
                    <button type="button" onClick={() => removeImage(index)} className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600" aria-label="Remove photo">
                      <X style={{ width: 14, height: 14 }} />
                    </button>
                  </div>
                ))}
                <label className="aspect-square border-2 border-dashed border-amber-600/40 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-amber-500 transition-colors">
                  <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageUpload} disabled={uploading} />
                  {uploading ? <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-amber-500" /> : <><Upload className="w-6 h-6 text-amber-500/60" /><span className="text-xs text-gray-400 mt-1">Upload</span></>}
                </label>
              </div>
            </div>
          )}
        </GlassCard>

        {/* Details or edit form */}
        {editing ? (
          <GlassCard>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div><Label>Title *</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="2020 | Toyota | Hilux | 45000km" /></div>
              <div><Label>Barcode</Label><Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} placeholder="Scan or type barcode" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Make *</Label><Input required value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} /></div>
                <div><Label>Model *</Label><Input required value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></div>
                <div><Label>Year</Label><Input type="number" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} /></div>
                <div><Label>Mileage (km)</Label><Input type="number" value={form.mileage} onChange={(e) => setForm({ ...form, mileage: e.target.value })} /></div>
                <div><Label>Price (R)</Label><Input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
                <div><Label>Stand</Label><Select value={form.stand} onValueChange={(v) => setForm({ ...form, stand: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{STANDS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
                <div><Label>Status</Label><Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
              </div>
              <VehicleStockFields form={form} setForm={setForm} />
              <div className="flex items-center gap-2"><Switch checked={form.uploaded_to_website} onCheckedChange={(v) => setForm({ ...form, uploaded_to_website: v })} /><Label>Uploaded to Website</Label></div>
              <div className="flex items-center gap-2"><Switch checked={form.finance_available} onCheckedChange={(v) => setForm({ ...form, finance_available: v })} /><Label>Finance Available</Label></div>
              <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} /></div>
              <div className="flex gap-3 pt-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => { setForm(toVehicleForm(vehicle)); setEditing(false); }}>Cancel</Button>
                <Button type="submit" disabled={saving} className="flex-1 bg-amber-600 hover:bg-amber-700 text-black font-semibold">{saving ? "Saving…" : "Save Changes"}</Button>
              </div>
            </form>
          </GlassCard>
        ) : (
          <GlassCard>
            <DetailRow label="Barcode" value={vehicle.barcode ? <span style={{ fontFamily: "monospace", letterSpacing: ".5px" }}>{vehicle.barcode}</span> : ""} />
            <DetailRow label="Make" value={vehicle.make} />
            <DetailRow label="Model" value={vehicle.model} />
            <DetailRow label="Year" value={vehicle.year} />
            <DetailRow label="Mileage" value={vehicle.mileage ? `${vehicle.mileage.toLocaleString()} km` : ""} />
            <DetailRow label="Stand" value={vehicle.stand} />
            <DetailRow label="Status" value={vehicle.status} />
            <DetailRow label="On Website" value={vehicle.uploaded_to_website ? "Yes" : "No"} />
            <DetailRow label="Finance Available" value={vehicle.finance_available ? "Yes" : "No"} />
          </GlassCard>
        )}
      </div>

      {!editing && (
        <GlassCard style={{ marginTop: 14 }}>
          <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--mut)", marginBottom: 8 }}>Stock record</div>
          <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
            <DetailRow label="Stock No." value={vehicle.stock_no} />
            <DetailRow label="Date in stock" value={vehicle.date_in_stock} />
            <DetailRow label="Days in stock" value={daysInStock(vehicle) != null ? `${daysInStock(vehicle)} days` : ""} />
            <DetailRow label="Cost price" value={vehicle.cost_price != null ? formatRand(vehicle.cost_price) : ""} />
            <DetailRow label="Est. gross" value={estimatedGross(vehicle) != null ? formatRand(estimatedGross(vehicle)) : ""} />
            <DetailRow label="Colour" value={vehicle.colour} />
            <DetailRow label="Transmission" value={vehicle.transmission} />
            <DetailRow label="Fuel" value={vehicle.fuel} />
            <DetailRow label="Registration" value={vehicle.registration} />
            <DetailRow label="VIN" value={vehicle.vin} />
            <DetailRow label="Date sold" value={vehicle.date_sold} />
            <DetailRow label="Sold price" value={vehicle.sold_price != null ? formatRand(vehicle.sold_price) : ""} />
            <DetailRow label="Notes / location" value={vehicle.notes} />
          </div>
        </GlassCard>
      )}

      {!editing && vehicle.description && (
        <GlassCard style={{ marginTop: 14 }}>
          <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--mut)", marginBottom: 8 }}>Description</div>
          <p style={{ color: "var(--ink)", fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-wrap", margin: 0 }}>{vehicle.description}</p>
        </GlassCard>
      )}
    </div>
  );
}
