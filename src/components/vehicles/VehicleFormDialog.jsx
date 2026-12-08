import { useState, useEffect } from "react";
import { api } from "@/api/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Upload } from "lucide-react";
import { STANDS, STATUSES } from "@/lib/vehicleOptions";
import { emptyVehicleForm, toVehicleForm, toVehiclePayload } from "@/lib/vehicleForm";
import VehicleStockFields from "@/components/vehicles/VehicleStockFields";
import { mapConcurrent, optimizeImageFile } from "@/lib/imageOptimize";

export default function VehicleFormDialog({ open, onOpenChange, vehicle = null, onSaved }) {
  const [form, setForm] = useState(emptyVehicleForm);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm(vehicle ? toVehicleForm(vehicle) : emptyVehicleForm);
  }, [open, vehicle]);

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    setUploading(true);
    try {
      // Shrink each photo on the device and send three at a time, so a batch
      // finishes in a fraction of the old one-at-a-time, full-size upload.
      const newImages = await mapConcurrent(files, 3, async (file) => {
        const optimized = await optimizeImageFile(file);
        const { file_url } = await api.integrations.Core.UploadFile({ file: optimized });
        return file_url;
      });
      setForm((current) => ({ ...current, images: [...current.images, ...newImages] }));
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
      if (vehicle) await api.entities.Vehicle.update(vehicle.id, payload);
      else await api.entities.Vehicle.create(payload);
      onOpenChange(false);
      onSaved?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{vehicle ? "Edit Vehicle" : "Add New Vehicle"}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Photos (8-15 recommended)</Label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {form.images.map((img, idx) => (
                <div key={idx} className="relative aspect-square bg-slate-100 rounded-lg overflow-hidden">
                  <img src={img} alt="" className="w-full h-full object-cover" />
                  <button type="button" onClick={() => removeImage(idx)} className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600">×</button>
                </div>
              ))}
              <label className="aspect-square border-2 border-dashed border-amber-600/40 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-amber-500 transition-colors">
                <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageUpload} disabled={uploading} />
                {uploading ? <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-amber-500" /> : <><Upload className="w-6 h-6 text-amber-500/60" /><span className="text-xs text-gray-400 mt-1">Upload</span></>}
              </label>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><Label>Title (Year | Make | Model | Mileage) *</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="2020 | Toyota | Hilux | 45000km" /></div>
            <div><Label>Make *</Label><Input required value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} placeholder="Toyota" /></div>
            <div><Label>Model *</Label><Input required value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Hilux" /></div>
            <div><Label>Year</Label><Input type="number" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} placeholder="2020" /></div>
            <div><Label>Mileage (km)</Label><Input type="number" value={form.mileage} onChange={(e) => setForm({ ...form, mileage: e.target.value })} placeholder="45000" /></div>
            <div><Label>Price (R)</Label><Input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="350000" /></div>
            <div><Label>Stand *</Label><Select value={form.stand} onValueChange={(v) => setForm({ ...form, stand: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{STANDS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Status</Label><Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
            <div className="flex items-center gap-2"><Switch checked={form.uploaded_to_website} onCheckedChange={(v) => setForm({ ...form, uploaded_to_website: v })} /><Label>Uploaded to Website</Label></div>
            <div className="flex items-center gap-2"><Switch checked={form.finance_available} onCheckedChange={(v) => setForm({ ...form, finance_available: v })} /><Label>Finance Available</Label></div>
            <div className="col-span-2"><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Write a unique description for this vehicle..." rows={4} /></div>
          </div>
          <VehicleStockFields form={form} setForm={setForm} />
          <div className="flex gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="flex-1">Cancel</Button>
            <Button type="submit" disabled={saving} className="flex-1 bg-amber-600 hover:bg-amber-700 text-black font-semibold">{vehicle ? "Save Changes" : "Add Vehicle"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
