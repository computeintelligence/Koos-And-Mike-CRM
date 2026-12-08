import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TRANSMISSIONS, FUELS } from "@/lib/vehicleOptions";

export default function VehicleStockFields({ form, setForm }) {
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <div className="grid grid-cols-2 gap-3">
      <div><Label>Stock No.</Label><Input value={form.stock_no} onChange={(e) => set("stock_no", e.target.value)} placeholder="e.g. KM1042" /></div>
      <div><Label>Date in stock</Label><Input type="date" value={form.date_in_stock} onChange={(e) => set("date_in_stock", e.target.value)} /></div>
      <div><Label>Colour</Label><Input value={form.colour} onChange={(e) => set("colour", e.target.value)} placeholder="White" /></div>
      <div><Label>Registration</Label><Input value={form.registration} onChange={(e) => set("registration", e.target.value)} placeholder="ABC 123 GP" /></div>
      <div>
        <Label>Transmission</Label>
        <Select value={form.transmission || ""} onValueChange={(value) => set("transmission", value)}>
          <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
          <SelectContent>{TRANSMISSIONS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div>
        <Label>Fuel</Label>
        <Select value={form.fuel || ""} onValueChange={(value) => set("fuel", value)}>
          <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
          <SelectContent>{FUELS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div><Label>VIN</Label><Input value={form.vin} onChange={(e) => set("vin", e.target.value)} placeholder="Vehicle identification number" /></div>
      <div><Label>Cost price (R)</Label><Input type="number" value={form.cost_price} onChange={(e) => set("cost_price", e.target.value)} placeholder="300000" /></div>
      <div className="col-span-2"><Label>Notes / location</Label><Input value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Yard, keys, condition notes…" /></div>
      {form.status === "Sold" && (
        <>
          <div><Label>Date sold</Label><Input type="date" value={form.date_sold} onChange={(e) => set("date_sold", e.target.value)} /></div>
          <div><Label>Sold price (R)</Label><Input type="number" value={form.sold_price} onChange={(e) => set("sold_price", e.target.value)} placeholder="350000" /></div>
        </>
      )}
    </div>
  );
}
