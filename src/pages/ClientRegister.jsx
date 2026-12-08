import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "@/api/supabaseClient";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle2, UserPlus, Loader2 } from "lucide-react";
import ClientLayout from "@/components/client/ClientLayout";

const EMPTY = {
  lead_name: "", phone: "", email: "",
  car_interested: "", source: "Website", notes: "",
  contact_preference: "WhatsApp",
};

export default function ClientRegister() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({ ...EMPTY, car_interested: params.get("car") || "" });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const set = (field, val) => setForm(f => ({ ...f, [field]: val }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    await api.entities.Lead.create({
      ...form,
      status: "New",
      dealer_assigned: "Unassigned",
      date_sent: new Date().toISOString().split("T")[0],
    });
    setLoading(false);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <ClientLayout>
        <div className="kc-success">
          <div className="kc-success-orb"><CheckCircle2 /></div>
          <h2>You're registered</h2>
          <p>Thank you, <b>{form.lead_name}</b>.</p>
          <p>One of our consultants will contact you within 5–10 minutes via {form.contact_preference}.</p>
          <button
            className="km-btn-primary"
            onClick={() => { setSubmitted(false); setForm(EMPTY); }}
          >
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
            <div className="kc-eyebrow"><UserPlus /> Register</div>
            <h1>Register my interest</h1>
            <p>Tell us what you are looking for and we will match you with the right vehicle.</p>
          </div>
        </section>

        <div className="kc-panel">
          <form onSubmit={handleSubmit} className="kc-form">
            <div className="kc-grid-2">
              <div className="kc-field">
                <label>Full name *</label>
                <Input required value={form.lead_name} onChange={e => set("lead_name", e.target.value)} placeholder="Your full name" />
              </div>
              <div className="kc-field">
                <label>Phone number *</label>
                <Input required value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="e.g. 082 000 0000" />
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

            <div className="kc-field">
              <label>Car you're interested in</label>
              <Input value={form.car_interested} onChange={e => set("car_interested", e.target.value)} placeholder="e.g. 2020 Toyota Hilux, any SUV under R300k…" />
            </div>

            <div className="kc-field">
              <label>How did you hear about us?</label>
              <Select value={form.source} onValueChange={v => set("source", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Website", "Facebook", "Instagram", "TikTok", "WhatsApp", "Email", "Other"].map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="kc-field">
              <label>Additional notes</label>
              <Textarea value={form.notes} onChange={e => set("notes", e.target.value)} rows={3}
                placeholder="Any specific requirements, budget, finance needed…" />
            </div>

            <button type="submit" disabled={loading} className="km-btn-primary" style={{ height: 46, justifyContent: "center", fontSize: 14 }}>
              {loading ? <><Loader2 style={{ width: 16, height: 16 }} className="animate-spin" /> Submitting…</> : <><UserPlus style={{ width: 16, height: 16 }} /> Register my interest</>}
            </button>
          </form>
        </div>
      </div>
    </ClientLayout>
  );
}
