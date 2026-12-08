import { useState } from "react";
import { api } from "@/api/supabaseClient";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle2, RefreshCw, Loader2, X, ImagePlus } from "lucide-react";
import ClientLayout from "@/components/client/ClientLayout";

const EMPTY = {
  owner_name: "", phone: "", email: "", contact_preference: "WhatsApp",
  car_make: "", car_model: "", car_year: "", mileage: "",
  color: "", condition: "Good", asking_price: "", description: "",
};

export default function ClientTradeIn() {
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const set = (field, val) => setForm(f => ({ ...f, [field]: val }));

  const handlePhotoChange = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    setUploadingPhotos(true);
    const urls = [];
    for (const file of files) {
      const { file_url } = await api.integrations.Core.UploadFile({ file });
      urls.push(file_url);
    }
    setPhotos(prev => [...prev, ...urls]);
    setUploadingPhotos(false);
  };

  const removePhoto = (idx) => setPhotos(prev => prev.filter((_, i) => i !== idx));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    await api.entities.TradeIn.create({
      ...form,
      car_year: form.car_year ? parseInt(form.car_year) : undefined,
      mileage: form.mileage ? parseInt(form.mileage) : undefined,
      asking_price: form.asking_price ? parseFloat(form.asking_price) : undefined,
      photos,
      status: "Pending Review",
    });
    setLoading(false);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <ClientLayout>
        <div className="kc-success">
          <div className="kc-success-orb"><CheckCircle2 /></div>
          <h2>Trade-in submitted</h2>
          <p>Thank you, <b>{form.owner_name}</b>.</p>
          <p>Our team will review your vehicle and contact you via {form.contact_preference} shortly.</p>
          <button className="km-btn-primary" onClick={() => { setSubmitted(false); setForm(EMPTY); setPhotos([]); }}>
            Submit another
          </button>
        </div>
      </ClientLayout>
    );
  }

  return (
    <ClientLayout>
      <div className="kc-form-wrap">
        <section className="kc-hero" style={{ marginTop: 0 }}>
          <div>
            <div className="kc-eyebrow"><RefreshCw /> Trade-in</div>
            <h1>Trade in your car</h1>
            <p>Send us your vehicle details and we will come back with a fair offer.</p>
          </div>
        </section>

        <div className="kc-panel">
          <form onSubmit={handleSubmit} className="kc-form">
            <div className="kc-form-section">
              <h3>Your contact details</h3>
              <div className="kc-grid-2">
                <div className="kc-field">
                  <label>Full name *</label>
                  <Input required value={form.owner_name} onChange={e => set("owner_name", e.target.value)} placeholder="Your full name" />
                </div>
                <div className="kc-field">
                  <label>Phone number *</label>
                  <Input required value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="082 000 0000" />
                </div>
                <div className="kc-field">
                  <label>Email address</label>
                  <Input type="email" value={form.email} onChange={e => set("email", e.target.value)} placeholder="your@email.com" />
                </div>
                <div className="kc-field">
                  <label>Preferred contact method</label>
                  <Select value={form.contact_preference} onValueChange={v => set("contact_preference", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WhatsApp">WhatsApp</SelectItem>
                      <SelectItem value="Call">Phone Call</SelectItem>
                      <SelectItem value="Email">Email</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="kc-form-section">
              <h3>Vehicle details</h3>
              <div className="kc-grid-2">
                <div className="kc-field">
                  <label>Make *</label>
                  <Input required value={form.car_make} onChange={e => set("car_make", e.target.value)} placeholder="e.g. Toyota" />
                </div>
                <div className="kc-field">
                  <label>Model *</label>
                  <Input required value={form.car_model} onChange={e => set("car_model", e.target.value)} placeholder="e.g. Hilux" />
                </div>
                <div className="kc-field">
                  <label>Year *</label>
                  <Input required type="number" value={form.car_year} onChange={e => set("car_year", e.target.value)} placeholder="e.g. 2019" min="1990" max="2026" />
                </div>
                <div className="kc-field">
                  <label>Mileage (km)</label>
                  <Input type="number" value={form.mileage} onChange={e => set("mileage", e.target.value)} placeholder="e.g. 120000" />
                </div>
                <div className="kc-field">
                  <label>Colour</label>
                  <Input value={form.color} onChange={e => set("color", e.target.value)} placeholder="e.g. White" />
                </div>
                <div className="kc-field">
                  <label>Condition</label>
                  <Select value={form.condition} onValueChange={v => set("condition", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["Excellent", "Good", "Fair", "Needs Work"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="kc-field">
                  <label>Asking price (R)</label>
                  <Input type="number" value={form.asking_price} onChange={e => set("asking_price", e.target.value)} placeholder="e.g. 250000" />
                </div>
              </div>
            </div>

            <div className="kc-form-section">
              <h3>Photos of your car</h3>
              <label
                style={{
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  padding: "18px 12px", borderRadius: 14, cursor: "pointer",
                  border: "1px dashed rgba(255,157,0,.35)", background: "rgba(255,157,0,.05)",
                  fontSize: 12.5, color: "var(--mut)",
                }}
              >
                <input type="file" accept="image/*" multiple onChange={handlePhotoChange} className="hidden" />
                {uploadingPhotos ? (
                  <><Loader2 style={{ width: 16, height: 16 }} className="animate-spin" /> Uploading…</>
                ) : (
                  <><ImagePlus style={{ width: 16, height: 16, color: "var(--gold)" }} /> Tap to upload photos</>
                )}
              </label>

              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((url, idx) => (
                    <div key={idx} className="relative rounded-lg overflow-hidden aspect-square">
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full flex items-center justify-center"
                        style={{ background: "rgba(15,15,15,.6)", color: "#fff" }}
                        aria-label="Remove photo"
                      >
                        <X style={{ width: 13, height: 13 }} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="kc-field">
              <label>Additional notes</label>
              <Textarea value={form.description} onChange={e => set("description", e.target.value)}
                placeholder="Service history, modifications, reason for selling…" rows={3} />
            </div>

            <button type="submit" disabled={loading} className="km-btn-primary" style={{ height: 46, justifyContent: "center", fontSize: 14 }}>
              {loading ? <><Loader2 style={{ width: 16, height: 16 }} className="animate-spin" /> Submitting…</> : <><RefreshCw style={{ width: 16, height: 16 }} /> Submit trade-in</>}
            </button>
          </form>
        </div>
      </div>
    </ClientLayout>
  );
}
