import { useState } from "react";
import { api } from "@/api/supabaseClient";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { CheckCircle2, Car, Loader2, Search } from "lucide-react";
import ClientLayout from "@/components/client/ClientLayout";

const EMPTY = {
  requester_name: "", phone: "", email: "", contact_preference: "WhatsApp",
  make: "", model: "", year_from: "", year_to: "", max_price: "",
  colour_preference: "", finance_required: false, additional_requirements: "",
};

export default function ClientCarRequest() {
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const set = (field, val) => setForm(f => ({ ...f, [field]: val }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    await api.entities.CarRequest.create({
      ...form,
      year_from: form.year_from ? parseInt(form.year_from) : undefined,
      year_to: form.year_to ? parseInt(form.year_to) : undefined,
      max_price: form.max_price ? parseFloat(form.max_price) : undefined,
      status: "New",
    });
    setLoading(false);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <ClientLayout>
        <div className="kc-success">
          <div className="kc-success-orb"><CheckCircle2 /></div>
          <h2>Request submitted</h2>
          <p>Thank you, <b>{form.requester_name}</b>.</p>
          <p>We'll search our dealer network and contact you via {form.contact_preference} as soon as we find a match.</p>
          <button className="km-btn-primary" onClick={() => { setSubmitted(false); setForm(EMPTY); }}>
            Submit another request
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
            <div className="kc-eyebrow"><Search /> Sourcing</div>
            <h1>Request a car</h1>
            <p>Can't find what you're looking for? Tell us and we'll track it down.</p>
          </div>
        </section>

        <div className="kc-panel">
          <form onSubmit={handleSubmit} className="kc-form">
            <div className="kc-form-section">
              <h3>Your contact details</h3>
              <div className="kc-grid-2">
                <div className="kc-field">
                  <label>Full name *</label>
                  <Input required value={form.requester_name} onChange={e => set("requester_name", e.target.value)} placeholder="Your full name" />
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
              <h3>What are you looking for?</h3>
              <div className="kc-grid-2">
                <div className="kc-field">
                  <label>Preferred make</label>
                  <Input value={form.make} onChange={e => set("make", e.target.value)} placeholder="e.g. Toyota, VW, Ford…" />
                </div>
                <div className="kc-field">
                  <label>Preferred model</label>
                  <Input value={form.model} onChange={e => set("model", e.target.value)} placeholder="e.g. Hilux, Polo…" />
                </div>
                <div className="kc-field">
                  <label>Year from</label>
                  <Input type="number" value={form.year_from} onChange={e => set("year_from", e.target.value)} placeholder="e.g. 2018" min="1990" max="2026" />
                </div>
                <div className="kc-field">
                  <label>Year to</label>
                  <Input type="number" value={form.year_to} onChange={e => set("year_to", e.target.value)} placeholder="e.g. 2023" min="1990" max="2026" />
                </div>
                <div className="kc-field">
                  <label>Maximum budget (R)</label>
                  <Input type="number" value={form.max_price} onChange={e => set("max_price", e.target.value)} placeholder="e.g. 350000" />
                </div>
                <div className="kc-field">
                  <label>Colour preference</label>
                  <Input value={form.colour_preference} onChange={e => set("colour_preference", e.target.value)} placeholder="e.g. White, any colour…" />
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Checkbox id="finance" checked={form.finance_required} onCheckedChange={v => set("finance_required", v)} />
              <label htmlFor="finance" style={{ fontSize: 12.5, color: "var(--ink)", cursor: "pointer" }}>
                I will need vehicle finance
              </label>
            </div>

            <div className="kc-field">
              <label>Additional requirements</label>
              <Textarea value={form.additional_requirements} onChange={e => set("additional_requirements", e.target.value)}
                placeholder="Automatic/manual, diesel/petrol, tow bar, any other requirements…" rows={3} />
            </div>

            <button type="submit" disabled={loading} className="km-btn-primary" style={{ height: 46, justifyContent: "center", fontSize: 14 }}>
              {loading ? <><Loader2 style={{ width: 16, height: 16 }} className="animate-spin" /> Submitting…</> : <><Car style={{ width: 16, height: 16 }} /> Submit my request</>}
            </button>
          </form>
        </div>
      </div>
    </ClientLayout>
  );
}
